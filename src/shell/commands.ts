import {usePluginData} from '@docusaurus/useGlobalData';
import type {Book, Knowledge, Note, Post} from './types';

export const useKnowledge = (): Knowledge => usePluginData('knowledge') as Knowledge;

export type Item =
  | {kind: 'note'; item: Note}
  | {kind: 'book'; item: Book}
  | {kind: 'post'; item: Post};

export type Action =
  | {do: 'go'; url: string}
  | {do: 'random' | 'stop' | 'pause' | 'wander' | 'jump' | 'clear'}
  | {do: 'replay'; speed?: Speed}
  | {do: 'ask'; question: string};

export type Speed = 1 | 2 | 3;

export interface Parsed {
  /** Shown under the prompt while typing. */
  msg?: string;
  /** Commands offered next to the message. */
  offer?: string[];
  /** Runs on Enter. */
  action?: Action;
  /** Or: filters the notes list, live. */
  filter?: (n: Note) => boolean;
  say?: string;
  cmd?: string;
  /** Plain `ls`. */
  plain?: boolean;
  /** Ignores the topic you are in. */
  everywhere?: boolean;
}

export interface Place {
  /** '~', 'notes', a topic name, 'blog', 'help' or 'ai'. */
  where: string;
  /** The note, book or post that is open. */
  open: Item | null;
  base: string;
  playing: boolean;
}

const WEEK = 7 * 86_400_000;
export const DUSTY_WEEKS = 16;

/** Besides the two statuses, `ls` can pick out notes that want attention. */
export const FILTERS: Record<string, (n: Note) => boolean> = {
  new: (n) => n.status === 'new',
  done: (n) => n.status === 'done',
  dusty: (n) => Date.now() - n.touches.at(-1)! > DUSTY_WEEKS * WEEK,
  questions: (n) => n.questions.some((q) => !q.answered),
};

const SAY: Record<string, string> = {
  new: 'marked new',
  done: 'marked done',
  dusty: `untouched for ${DUSTY_WEEKS} weeks`,
  questions: 'with open questions',
};

export const COMMANDS = [
  'ls', 'grep', 'cd', 'cat', 'links', 'next', 'prev', 'random', 'replay', 'stop',
  'pause', 'wander', 'jump', 'ai', 'help', 'clear',
];

export const countOf = (n: number) => (n === 1 ? '1 note' : `${n} notes`);

const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');

/** Spelled out by hand: Node and browsers disagree on some month names. */
export const day = (ms: number) => {
  const d = new Date(ms);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
};

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9/]+/g, '-').replace(/^-|-$/g, '');

const searchText = (n: Note, books: Book[]) =>
  [
    n.title,
    n.id,
    n.topic,
    ...n.keywords,
    ...books.filter((b) => b.cluster === n.cluster).map((b) => b.title),
    ...n.questions.filter((q) => !q.answered).map((q) => q.text),
  ]
    .join(' ')
    .toLowerCase();

export function everything(k: Knowledge): Item[] {
  return [
    ...k.notes.map((item) => ({kind: 'note' as const, item})),
    ...k.books.map((item) => ({kind: 'book' as const, item})),
    ...k.posts.map((item) => ({kind: 'post' as const, item})),
  ];
}

function find(k: Knowledge, name: string): Item[] {
  const s = slug(name.replace(/\.mdx?$/, '').replace(/^~?\/?notes\//, ''));
  const all = everything(k);
  const full = all.filter((x) => x.kind === 'note' && x.item.key === s);
  if (full.length) return full;
  const tail = s.split('/').at(-1)!;
  const same = all.filter((x) => x.item.id === tail);
  if (same.length) return same;
  const starts = all.filter((x) => x.item.id.startsWith(tail));
  return starts.length ? starts : all.filter((x) => x.item.id.includes(tail));
}

/** A name that `cat` will open: the short one unless two things share it. */
export function nameOf(k: Knowledge, x: Item): string {
  const shared = everything(k).filter((y) => y.item.id === x.item.id).length > 1;
  return shared && x.kind === 'note' ? x.item.key : x.item.id;
}

/** The pages before and after the open one. */
export function around(k: Knowledge, open: Item | null): {prev?: Item; next?: Item} {
  let list: Item[] = [];
  if (open?.kind === 'note') {
    list = k.notes
      .filter((n) => n.topic === open.item.topic)
      .sort((a, b) => a.touches[0]! - b.touches[0]! || a.title.localeCompare(b.title))
      .map((item) => ({kind: 'note', item}));
  } else if (open?.kind === 'post') {
    list = [...k.posts].reverse().map((item) => ({kind: 'post', item}));
  }
  const i = list.findIndex((x) => x.item === open?.item);
  return {prev: list[i - 1], next: list[i + 1]};
}

export function parse(raw: string, k: Knowledge, place: Place): Parsed {
  const line = raw.trim().replace(/^\$\s*/, '').replace(/\s+/g, ' ');
  const q = line.toLowerCase();
  if (!q) return {};
  const [command, ...args] = q.split(' ');
  const rest = args.join(' ');
  const {where, open, base} = place;
  const topic = (name: string) => k.topics.find((t) => t.name.toLowerCase() === name);
  const go = (url: string, msg: string): Parsed => ({msg, action: {do: 'go', url}});
  const tidy = (w: string) => w.replace(/^~?\/|\/$/g, '').replace(/^notes\/(?=.)/, '');
  const grep = (w: string): Parsed =>
    w
      ? {
          filter: (n) => searchText(n, k.books).includes(w),
          say: `matching “${w}”`,
          cmd: `grep ${w}`,
        }
      : {msg: 'grep needs a word, for example: grep tree'};

  switch (command) {
    case 'grep':
      return grep(rest.replace(/^["']|["']$/g, ''));

    case 'ls': {
      const words = args.map((w) => tidy(w.replace(/^-+/, '')));
      if (words[0] === 'blog' || (!words.length && where === 'blog')) {
        return go(`${base}blog`, 'Enter lists the blog.');
      }
      if (!words.length) return {filter: () => true, say: '', cmd: 'ls', plain: true};
      if (words[0] === 'notes' && words.length === 1) {
        return go(`${base}notes`, 'Enter lists all notes.');
      }
      const bad = words.find((w) => !Object.hasOwn(FILTERS, w) && !topic(w));
      if (bad) {
        return {
          msg: `ls doesn’t know “${bad}”. Use a topic, or: ${Object.keys(FILTERS).join(', ')}`,
        };
      }
      return {
        filter: (n) =>
          words.every((w) => (topic(w) ? n.topic.toLowerCase() === w : FILTERS[w]!(n))),
        say: words.map((w) => SAY[w] ?? `in ${w}`).join(', '),
        cmd: `ls ${words.join(' ')}`,
        everywhere: words.some((w) => topic(w)),
      };
    }

    case 'cat': {
      if (!rest) return {msg: 'cat needs a name, for example: cat b-trees'};
      const hits = find(k, rest);
      if (!hits.length) return {msg: `Nothing here is called “${rest}”. Try: grep ${rest}`};
      return hits.length === 1
        ? go(hits[0]!.item.url, `Enter opens “${hits[0]!.item.title}”.`)
        : {
            msg: `${hits.length} matches:`,
            offer: hits.slice(0, 4).map((x) => `cat ${nameOf(k, x)}`),
          };
    }

    case 'cd': {
      const w = tidy(rest);
      if (!w || w === '~') return go(base, 'Enter goes back to the game.');
      if (w === '..') {
        if (where === '~') return {msg: 'You are already at the top.'};
        if (open?.kind === 'post') return go(`${base}blog`, 'Enter goes up.');
        if (open && topic(where)) return go(topic(where)!.url, 'Enter goes up.');
        return go(topic(where) ? `${base}notes` : base, 'Enter goes up.');
      }
      if (w === 'notes' || w === 'blog') return go(base + w, `Enter goes to ${w}.`);
      return topic(w)
        ? go(topic(w)!.url, `Enter goes to ${w}.`)
        : {msg: `There is no topic called “${w}”.`};
    }

    case 'links': {
      const hit = rest ? find(k, rest).find((x) => x.kind === 'note') : open;
      if (hit?.kind !== 'note') {
        return {
          msg: rest
            ? `There is no note called “${rest}”.`
            : 'links needs a note, for example: links b-trees',
        };
      }
      return {
        filter: (n) => hit.item.links.includes(n.key),
        say: `linked to “${hit.item.title}”`,
        cmd: `links ${nameOf(k, hit)}`,
        everywhere: true,
      };
    }

    case 'next':
    case 'prev': {
      const x = around(k, open)[command];
      if (x) return go(x.item.url, `Enter opens “${x.item.title}”.`);
      return {
        msg: open
          ? `There is no ${command === 'next' ? 'next' : 'previous'} page here.`
          : `Open something first, then use ${command}.`,
      };
    }

    case 'replay': {
      const v = rest.replace(/^(at )?speed ?/, '');
      if (!/^[123]?$/.test(v) || (rest && !v)) {
        return {
          msg: 'Pick a speed, 1 is the slowest:',
          offer: ['replay 1', 'replay 2', 'replay 3'],
        };
      }
      const speed = v ? (Number(v) as Speed) : undefined;
      return {
        msg: place.playing
          ? `Enter switches to speed ${speed ?? 2}.`
          : `Enter replays the past year at speed ${speed ?? 2}.`,
        action: {do: 'replay', speed},
      };
    }

    case 'ai': {
      const question = line.replace(/^ai\s*/i, '');
      return question
        ? {msg: 'Enter asks the AI.', action: {do: 'ask', question}}
        : go(`${base}ai`, 'Enter opens the AI chat.');
    }

    case 'random':
      return {msg: 'Enter opens a random note or blog post.', action: {do: 'random'}};
    case 'stop':
      return {msg: 'Enter stops the replay.', action: {do: 'stop'}};
    case 'pause':
      return {msg: 'Enter keeps the character still.', action: {do: 'pause'}};
    case 'wander':
      return {msg: 'Enter lets the character wander.', action: {do: 'wander'}};
    case 'jump':
      return {msg: 'Enter jumps.', action: {do: 'jump'}};
    case 'exit':
    case 'clear':
      return {msg: 'Enter clears the screen, back to the game.', action: {do: 'clear'}};
    case 'man':
    case 'help':
      return go(`${base}help`, 'Enter shows every command.');
  }

  const near = COMMANDS.filter((c) => c.startsWith(q));
  return near.length && q.length < 3 ? {msg: `Commands: ${near.join(', ')}`} : grep(q);
}

/** The rest of the word being typed, for the grey completion, or ''. */
export function complete(value: string, k: Knowledge): string {
  const first = value.match(/^(\S*)$/);
  const later = value.match(/^(ls|cd|cat|links) (?:.* )?(\S*)$/i);
  const word = (first ? first[1] : later?.[2])?.toLowerCase();
  if (!word || (first && word.length < 2)) return '';
  const topics = k.topics.map((t) => t.name);
  const pools: Record<string, string[]> = {
    ls: [...topics, ...Object.keys(FILTERS), 'blog', 'notes'],
    cd: [...topics, 'blog', 'notes'],
    cat: everything(k).map((x) => x.item.id),
    links: k.notes.map((n) => n.id),
  };
  const pool = first ? COMMANDS : pools[later![1]!.toLowerCase()]!;
  return pool.find((w) => w.startsWith(word) && w !== word)?.slice(word.length) ?? '';
}
