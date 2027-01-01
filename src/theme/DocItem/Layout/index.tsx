import React, {type ReactNode} from 'react';
import clsx from 'clsx';
import Link from '@docusaurus/Link';
import {useDoc} from '@docusaurus/plugin-content-docs/client';
import ContentVisibility from '@theme/ContentVisibility';
import MDXContent from '@theme/MDXContent';
import type {Props} from '@theme/DocItem/Layout';
import {around, day, useKnowledge} from '../../../shell/commands';

/** A note: its text, then everything that connects to it. */
export default function DocItemLayout({children}: Props): ReactNode {
  const {metadata, toc, contentTitle} = useDoc();
  const title = contentTitle === undefined && <h1 className="kb-heading">{metadata.title}</h1>;
  const k = useKnowledge();
  const note = k.notes.find((n) => n.key === metadata.id);
  if (!note) {
    // unlisted: readable at its address, but not part of the site's data
    return (
      <div className="kb-w kb-read">
        <article>
          <ContentVisibility metadata={metadata} />
          {title}
          <div className="markdown"><MDXContent>{children}</MDXContent></div>
        </article>
      </div>
    );
  }
  const questions = note.questions.filter((q) => !q.answered);
  const linked = k.notes.filter((n) => note.links.includes(n.key));
  const book = k.books.find((b) => b.cluster === note.cluster);
  const posts = k.posts.filter((p) => p.notes.includes(note.key));
  const same = k.notes.filter((n) => n.topic === note.topic);
  const {prev, next} = around(k, {kind: 'note', item: note});
  const headings = toc.filter((h) => h.level === 2);
  return (
    <div className="kb-w kb-read">
      <article>
        <ContentVisibility metadata={metadata} />
        {title}
        <div className="kb-meta">
          <b className={clsx(note.status === 'done' && 'kb-done')}>{note.status}</b>
          <span>updated {day(note.touches.at(-1)!)}</span>
          {metadata.editUrl && <Link to={metadata.editUrl}>edit</Link>}
        </div>
        <div className="markdown"><MDXContent>{children}</MDXContent></div>
        <div className="markdown">
          {questions.length > 0 && (
            <>
              <h2>Open questions</h2>
              <ul>{questions.map((q) => <li key={q.text}>{q.text}</li>)}</ul>
            </>
          )}
          {(linked.length > 0 || book) && (
            <>
              <h2>Linked notes</h2>
              <ul>
                {linked.map((n) => <li key={n.key}><Link to={n.url}>{n.title}</Link></li>)}
                {book && <li>Part of the book <Link to={book.url}>{book.title}</Link></li>}
              </ul>
            </>
          )}
          {posts.length > 0 && (
            <>
              <h2>Blog posts about this</h2>
              <ul>{posts.map((p) => <li key={p.url}><Link to={p.url}>{p.title}</Link></li>)}</ul>
            </>
          )}
        </div>
        {(prev || next) && (
          <nav className="kb-pager" aria-label={`More in ${note.topic}`}>
            {prev && <Link to={prev.item.url}><small>Previous in {note.topic}</small>{prev.item.title}</Link>}
            {next && <Link className="kb-next" to={next.item.url}><small>Next in {note.topic}</small>{next.item.title}</Link>}
          </nav>
        )}
      </article>
      <aside>
        {headings.length > 1 && (
          <nav aria-label="On this page">
            <b>On this page</b>
            {/* Docusaurus gives headings as HTML it rendered from the note. */}
            {headings.map((h) => <a key={h.id} href={`#${h.id}`} dangerouslySetInnerHTML={{__html: h.value}} />)}
          </nav>
        )}
        {same.length > 1 && (
          <nav aria-label={`Notes in ${note.topic}`}>
            <b>More in {note.topic}</b>
            {same.filter((n) => n !== note).slice(0, 12).map((n) => <Link key={n.key} to={n.url}>{n.title}</Link>)}
          </nav>
        )}
      </aside>
    </div>
  );
}
