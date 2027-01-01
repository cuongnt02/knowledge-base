import React, {type ReactNode} from 'react';
import Layout from '@theme/Layout';
import type {Props} from '@theme/BlogLayout';

export default function BlogLayout({sidebar, toc, children, ...props}: Props): ReactNode {
  return (
    <Layout {...props}>
      <div className="kb-w kb-read">
        <div>{children}</div>
      </div>
    </Layout>
  );
}
