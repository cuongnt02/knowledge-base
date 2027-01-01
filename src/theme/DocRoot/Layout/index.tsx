import React, {type ReactNode} from 'react';
import type {Props} from '@theme/DocRoot/Layout';

// No sidebar: topics are listed by `ls`.
export default function DocRootLayout({children}: Props): ReactNode {
  return <>{children}</>;
}
