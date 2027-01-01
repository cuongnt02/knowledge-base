import React, {useEffect, type ReactNode} from 'react';
import Layout from '@theme/Layout';
import Link from '@docusaurus/Link';
import {useShell, type Message} from '../shell/context';

function Reply({answer}: Message): ReactNode {
  if (!answer) return <p className="kb-wait">thinking…</p>;
  return (
    <>
      <p>
        {answer.strategy && (
          <>
            You asked about <b>our AI strategy</b>.{' '}
          </>
        )}
        {answer.text}
      </p>
      {answer.notes && (
        <ul>
          {answer.notes.map((n) => (
            <li key={n.key}>
              <Link to={n.url}>{n.title}</Link>
              <small>
                {n.topic}, {n.status}
              </small>
            </li>
          ))}
          {answer.post && (
            <li>
              <Link to={answer.post.url}>{answer.post.title}</Link>
              <small>blog post</small>
            </li>
          )}
        </ul>
      )}
    </>
  );
}

export default function Ai(): ReactNode {
  const {log, pro} = useShell();
  useEffect(() => {
    const out = document.getElementById('kb-out')!;
    if (log.length) out.scrollTop = out.scrollHeight;
  }, [log]);
  return (
    <Layout title="AI">
      <div className="kb-w kb-chat">
        <h1 className="kb-result">Oliver’s AI{pro && ' Pro'}</h1>
        <p>Not a real AI. It looks up Oliver’s notes in your browser and sends nothing anywhere.</p>
        <div role="log" aria-live="polite">
          {log.map((m, i) => (
            <div key={i} className={`kb-${m.from}`}>
              <i>{m.from === 'you' ? 'you' : m.pro ? 'ai pro' : 'ai'}</i>
              <div>{m.from === 'you' ? <p>{m.text}</p> : <Reply {...m} />}</div>
            </div>
          ))}
        </div>
      </div>
    </Layout>
  );
}
