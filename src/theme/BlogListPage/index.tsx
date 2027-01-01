import React, {type ReactNode} from 'react';
import Layout from '@theme/Layout';
import Link from '@docusaurus/Link';
import type {Props} from '@theme/BlogListPage';
import {day, useKnowledge} from '../../shell/commands';

export default function BlogListPage({metadata}: Props): ReactNode {
  const {posts, notes, topics} = useKnowledge();
  return (
    <Layout title={metadata.blogTitle} description={metadata.blogDescription}>
      <div className="kb-w">
        <h1 className="kb-result">
          {posts.length === 1 ? '1 post' : `${posts.length} posts`}: {metadata.blogDescription.toLowerCase()}
        </h1>
        <ul className="kb-posts">
          {posts.map((p) => (
            <li key={p.url}>
              <time>{day(p.date)}</time>
              <div>
                <h2><Link to={p.url}>{p.title}</Link></h2>
                <p>{p.excerpt}</p>
                {p.notes.length > 0 && (
                  <p className="kb-behind">
                    {p.notes.map((key) => {
                      const n = notes.find((x) => x.key === key)!;
                      return (
                        <Link key={key} to={n.url}>
                          <i style={{background: topics.find((t) => t.name === n.topic)?.color}} />
                          {n.title}
                        </Link>
                      );
                    })}
                  </p>
                )}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </Layout>
  );
}
