import React, {type ReactNode} from 'react';
import clsx from 'clsx';
import Layout from '@theme/Layout';
import Link from '@docusaurus/Link';
import {countOf, day, useKnowledge} from '../shell/commands';
import {useShell} from '../shell/context';

/** The list of notes: everything, or one topic. */
export default function NotesPage(): ReactNode {
  const {topics} = useKnowledge();
  const {rows, say, topic} = useShell();
  const color = new Map(topics.map((t) => [t.name, t.color]));
  return (
    <Layout title={topic ? `Notes on ${topic}` : 'Notes'}>
      <div className="kb-w">
        <h1 className="kb-result">
          {countOf(rows.length)} {say}
        </h1>
        <nav className="kb-topics" aria-label="Topics">
          <Link to="/notes" className={clsx(!topic && 'kb-on')}>
            All
          </Link>
          {topics.map((t) => (
            <Link key={t.name} to={t.url} className={clsx(t.name === topic && 'kb-on')}>
              <i style={{background: t.color}} />
              {t.name}/
            </Link>
          ))}
        </nav>
        <ul className="kb-rows">
          {rows.map((n) => (
            <li key={n.key}>
              <Link to={n.url}>
                <b>{n.title}</b>
                <span>
                  <i style={{background: color.get(n.topic)}} />
                  {n.topic}
                </span>
                <span className={clsx(n.status === 'done' && 'kb-done')}>{n.status}</span>
                <time>{day(n.touches.at(-1)!)}</time>
              </Link>
            </li>
          ))}
        </ul>
        {!rows.length && (
          <p className="kb-none">
            No notes match that. <Link to="/notes">Show all notes</Link>
          </p>
        )}
      </div>
    </Layout>
  );
}
