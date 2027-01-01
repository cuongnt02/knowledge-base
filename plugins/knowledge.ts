import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';
import type {LoadContext, Plugin} from '@docusaurus/types';
import type {LoadedContent} from '@docusaurus/plugin-content-docs';
import type {BlogContent} from '@docusaurus/plugin-content-blog';
import {BOOK_SIZE} from '../src/shell/types';
import type {Book, Knowledge, Note, Post, Status, Topic} from '../src/shell/types';

// Reads the notes, the blog and their Git history, and hands the result to the
// site. Nothing here needs upkeep: dates come from commits, links from the text.

const COLORS = ['#8fb0e8', '#f0905a', '#5cc8e8', '#8fd86a', '#ee8fc0', '#5fb89a', '#ecd070'];
const DAY = 86_400_000;

interface Version {
  at: number;
  content: string;
}

interface Snapshot {
  at: number;
  status: Status;
  questions: string[];
  links: string[];
}

const slug = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const unix = (s: string) => s.replace(/\r\n/g, '\n');

function git(cwd: string, args: string[], input?: string): Buffer {
  return execFileSync('git', ['-c', 'core.quotePath=false', ...args], {
    cwd,
    input,
    maxBuffer: 1 << 28,
    stdio: ['pipe', 'pipe', 'ignore'],
  });
}

let cache: {head: string; versions: Map<string, Version[]>} | null = null;

function currentHead(siteDir: string): string {
  try {
    const head = git(siteDir, ['rev-parse', 'HEAD']).toString().trim();
    if (git(siteDir, ['rev-parse', '--is-shallow-repository']).toString().trim() === 'true') {
      console.warn(
        '[knowledge] This is a shallow clone, so note dates will be wrong. Fetch the full history.',
      );
    }
    return head;
  } catch {
    return ''; // not a repository, or no commits yet
  }
}

/** Every committed version of a file, oldest first, following renames. */
function committed(siteDir: string, head: string, file: string): Version[] {
  if (cache?.head !== head) {
    cache = {head, versions: new Map()};
  }
  const known = cache.versions.get(file);
  if (known || !head) {
    return known ?? [];
  }
  const log = git(siteDir, ['log', '--follow', '--format=%x01%H %at', '--name-only', '--', file]);
  const commits = log
    .toString()
    .split('\x01')
    .slice(1)
    .flatMap((entry) => {
      const [first, ...rest] = entry.split('\n');
      const [hash, at] = first!.split(' ');
      const name = rest.find(Boolean);
      return name ? [{ref: `${hash}:${name}`, at: Number(at) * 1000}] : [];
    })
    .reverse();
  const versions: Version[] = [];
  if (commits.length) {
    const out = git(siteDir, ['cat-file', '--batch'], commits.map((c) => `${c.ref}\n`).join(''));
    let pos = 0;
    for (const {at} of commits) {
      const end = out.indexOf(10, pos);
      const header = out.toString('utf8', pos, end).split(' ');
      pos = end + 1;
      if (header[1] !== 'blob') {
        continue; // deleted in this commit
      }
      const size = Number(header[2]);
      versions.push({at, content: unix(out.toString('utf8', pos, pos + size))});
      pos += size + 1;
    }
  }
  cache.versions.set(file, versions);
  return versions;
}

function versionsOf(siteDir: string, head: string, file: string): Version[] {
  const versions = committed(siteDir, head, file);
  const content = unix(fs.readFileSync(file, 'utf8'));
  // Edits that aren't committed yet count as a change too, so drafts show up locally.
  return versions.at(-1)?.content === content
    ? versions
    : [...versions, {at: fs.statSync(file).mtimeMs, content}];
}

const asList = (value: unknown): string[] =>
  Array.isArray(value) ? value.map(String) : value ? [String(value)] : [];

function linksIn(body: string, key: string): string[] {
  const text = body.replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '');
  const found = new Set<string>();
  for (const [, target] of text.matchAll(/\]\(<?([^)\s#>]+)(?:#[^)\s>]*)?>?(?:\s+"[^"]*")?\)/g)) {
    if (/^[a-z]+:/i.test(target!)) {
      continue;
    }
    const clean = decodeURI(target!).replace(/\.mdx?$/, '').replace(/\/$/, '');
    const site = clean.match(/^(?:\/[^/]+)?\/notes\/(.+)$/);
    found.add(site ? site[1]! : path.posix.join(path.posix.dirname(key), clean));
  }
  found.delete(key);
  return [...found];
}

function snapshot({at, content}: Version, key: string): Snapshot | null {
  try {
    const {data: frontMatter, content: body} = matter(content);
    return {
      at,
      status: frontMatter.status === 'done' ? 'done' : 'new',
      questions: asList(frontMatter.questions),
      links: linksIn(body, key),
    };
  } catch {
    return null; // an old commit with broken front matter
  }
}

/** When the latest unbroken run of versions matching `test` began, or 0. */
function since(history: Snapshot[], test: (s: Snapshot) => boolean): number {
  let at = 0;
  for (const s of history) {
    at = test(s) ? at || s.at : 0;
  }
  return at;
}

function questionHistory(history: Snapshot[]): Note['questions'] {
  const all = new Set(history.flatMap((s) => s.questions));
  return [...all].map((text) => {
    const last = history.findLastIndex((s) => s.questions.includes(text));
    return {
      text,
      asked: history.find((s) => s.questions.includes(text))!.at,
      answered: history[last + 1]?.at ?? 0,
    };
  });
}

function build(siteDir: string, baseUrl: string, docs: LoadedContent, blog?: BlogContent): Knowledge {
  const head = currentHead(siteDir);
  const pages = docs.loadedVersions[0]!.docs.filter((d) => !d.unlisted);
  const histories = new Map<string, Snapshot[]>();

  const notes: Note[] = pages.map((doc) => {
    const where = doc.source.replace('@site/', '');
    const [topic, ...rest] = doc.id.split('/');
    if (!rest.length) {
      throw new Error(`${where}: put notes in a topic folder, for example docs/databases/.`);
    }
    const fm = doc.frontMatter as Record<string, unknown>;
    const status = fm.status ?? 'new';
    if (status !== 'new' && status !== 'done') {
      throw new Error(`${where}: status must be "new" or "done", not "${String(status)}".`);
    }
    const file = path.join(siteDir, where);
    const history = versionsOf(siteDir, head, file)
      .map((v) => snapshot(v, doc.id))
      .filter((s): s is Snapshot => s !== null);
    histories.set(doc.id, history);
    const days = new Map(history.map((s) => [Math.floor(s.at / DAY), s.at]));
    return {
      key: doc.id,
      id: rest.at(-1)!,
      title: doc.title,
      topic: topic!,
      url: doc.permalink,
      status,
      keywords: asList(fm.keywords),
      touches: [...days.values()].sort((a, b) => a - b),
      done: since(history, (s) => s.status === 'done'),
      joined: 0,
      links: [],
      cluster: 0,
      questions: questionHistory(history),
    };
  });

  // Links work in both directions. Inside a topic they also pull notes together.
  const byKey = new Map(notes.map((n) => [n.key, n]));
  const parent = new Map(notes.map((n) => [n.key, n.key]));
  const root = (k: string): string => (parent.get(k) === k ? k : root(parent.get(k)!));
  for (const a of notes) {
    for (const key of histories.get(a.key)!.at(-1)!.links) {
      const b = byKey.get(key);
      if (!b) {
        continue; // Docusaurus reports broken links itself
      }
      if (!a.links.includes(b.key)) a.links.push(b.key);
      if (!b.links.includes(a.key)) b.links.push(a.key);
      if (a.topic === b.topic) {
        const at = Math.max(
          since(histories.get(a.key)!, (s) => s.links.includes(key)),
          b.touches[0]!,
        );
        for (const n of [a, b]) {
          n.joined = n.joined ? Math.min(n.joined, at) : at;
        }
        parent.set(root(a.key), root(b.key));
      }
    }
  }
  const roots = [...new Set(notes.map((n) => root(n.key)))];
  const books: Book[] = [];
  const frontMatter = new Map(pages.map((d) => [d.id, d.frontMatter as Record<string, unknown>]));
  roots.forEach((r, cluster) => {
    const members = notes.filter((n) => root(n.key) === r);
    members.forEach((n) => (n.cluster = cluster));
    if (members.length < BOOK_SIZE) {
      return;
    }
    members.sort((a, b) => a.touches[0]! - b.touches[0]!);
    const named = members.map((n) => frontMatter.get(n.key)?.book).find(Boolean);
    const hub = [...members].sort((a, b) => b.links.length - a.links.length)[0]!;
    const title = named ? String(named) : `${hub.title} and friends`;
    const id = slug(title);
    books.push({
      id,
      title,
      topic: hub.topic,
      url: `${baseUrl}books/${id}`,
      cluster,
      notes: members.map((n) => n.key),
    });
  });

  const posts: Post[] = (blog?.blogPosts ?? [])
    .filter((p) => !p.metadata.unlisted)
    .map(({metadata}) => {
      const about = asList((metadata.frontMatter as Record<string, unknown>).notes);
      const missing = about.find((key) => !byKey.has(key));
      if (missing) {
        throw new Error(
          `${metadata.source.replace('@site/', '')}: there is no note called "${missing}". Use topic/note, for example databases/b-trees.`,
        );
      }
      return {
        id: metadata.permalink.split('/').filter(Boolean).at(-1)!,
        title: metadata.title,
        url: metadata.permalink,
        date: new Date(metadata.date).getTime(),
        excerpt: metadata.description,
        notes: about,
      };
    });

  const started = [...notes].sort((a, b) => a.touches[0]! - b.touches[0]!);
  const topics: Topic[] = [...new Set(started.map((n) => n.topic))].map((name, i) => ({
    name,
    color: COLORS[i % COLORS.length]!,
    url: `${baseUrl}notes/${name}`,
  }));

  notes.sort((a, b) => b.touches.at(-1)! - a.touches.at(-1)! || a.title.localeCompare(b.title));
  return {notes, books, posts, topics};
}

export default function knowledge({siteDir, baseUrl}: LoadContext): Plugin {
  return {
    name: 'knowledge',
    allContentLoaded({allContent, actions}) {
      const docs = allContent['docusaurus-plugin-content-docs']!.default as LoadedContent;
      const blog = allContent['docusaurus-plugin-content-blog']?.default as BlogContent | undefined;
      const data = build(siteDir, baseUrl, docs, blog);
      actions.setGlobalData(data);
      for (const url of [`${baseUrl}notes`, ...data.topics.map((t) => t.url)]) {
        actions.addRoute({path: url, component: '@site/src/components/NotesPage', exact: true});
      }
      for (const book of data.books) {
        actions.addRoute({path: book.url, component: '@site/src/components/BookPage', exact: true});
      }
    },
  };
}
