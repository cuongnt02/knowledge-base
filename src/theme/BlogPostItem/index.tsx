import React, {type ReactNode} from 'react';
import Link from '@docusaurus/Link';
import {useBlogPost} from '@docusaurus/plugin-content-blog/client';
import BlogPostItemContent from '@theme/BlogPostItem/Content';
import type {Props} from '@theme/BlogPostItem';
import {day, useKnowledge} from '../../shell/commands';

export default function BlogPostItem({children}: Props): ReactNode {
  const {metadata, isBlogPostPage} = useBlogPost();
  const {notes, posts} = useKnowledge();
  const behind = posts.find((p) => p.url === metadata.permalink)?.notes ?? [];
  const Title = isBlogPostPage ? 'h1' : 'h2';
  return (
    <article>
      <Title className="kb-heading">
        {isBlogPostPage ? metadata.title : <Link to={metadata.permalink}>{metadata.title}</Link>}
      </Title>
      <div className="kb-meta">
        <span>{day(new Date(metadata.date).getTime())}</span>
      </div>
      <BlogPostItemContent>{children}</BlogPostItemContent>
      {isBlogPostPage && behind.length > 0 && (
        <div className="markdown">
          <h2>Notes behind this post</h2>
          <ul>
            {behind.map((key) => {
              const n = notes.find((x) => x.key === key)!;
              return <li key={key}><Link to={n.url}>{n.title}</Link></li>;
            })}
          </ul>
        </div>
      )}
    </article>
  );
}
