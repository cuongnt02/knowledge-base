import React, {type ReactNode} from 'react';
import Link from '@docusaurus/Link';
import type {Props} from '@theme/BlogPostPaginator';

export default function BlogPostPaginator({nextItem, prevItem}: Props): ReactNode {
  return (
    <nav className="kb-pager" aria-label="More posts">
      {nextItem && <Link to={nextItem.permalink}><small>Older</small>{nextItem.title}</Link>}
      {prevItem && <Link className="kb-next" to={prevItem.permalink}><small>Newer</small>{prevItem.title}</Link>}
    </nav>
  );
}
