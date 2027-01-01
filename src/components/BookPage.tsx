import React, {type ReactNode} from 'react';
import Layout from '@theme/Layout';
import Link from '@docusaurus/Link';
import {useLocation} from '@docusaurus/router';
import {useKnowledge} from '../shell/commands';

/** A book: notes that are linked together, in the order they were written. */
export default function BookPage(): ReactNode {
  const {books, notes} = useKnowledge();
  const path = useLocation().pathname.replace(/\/$/, '');
  const book = books.find((b) => b.url === path)!;
  return (
    <Layout title={book.title}>
      <div className="kb-w kb-read">
        <article className="markdown">
          <h1>{book.title}</h1>
          <div className="kb-meta">
            <b>book</b>
            <span>made from {book.notes.length} linked notes</span>
          </div>
          <ol>
            {book.notes.map((key) => {
              const n = notes.find((x) => x.key === key)!;
              return (
                <li key={key}>
                  <Link to={n.url}>{n.title}</Link> ({n.status})
                </li>
              );
            })}
          </ol>
        </article>
      </div>
    </Layout>
  );
}
