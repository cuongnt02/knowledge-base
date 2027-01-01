import React, {type ReactNode} from 'react';
import ErrorBoundary from '@docusaurus/ErrorBoundary';
import useIsomorphicLayoutEffect from '@docusaurus/useIsomorphicLayoutEffect';
import {useHistory, useLocation} from '@docusaurus/router';
import {PageMetadata} from '@docusaurus/theme-common';
import LayoutProvider from '@theme/Layout/Provider';
import ErrorPageContent from '@theme/ErrorPageContent';
import type {Props} from '@theme/Layout';

const scrolled = new Map<string | undefined, number>();

/** Only the result scrolls, so the browser can't restore its position for us. */
function useResultScroll() {
  const {key, hash} = useLocation();
  const {action} = useHistory();
  useIsomorphicLayoutEffect(() => {
    const out = document.getElementById('kb-out')!;
    if (action === 'POP') {
      const top = scrolled.get(key);
      if (top !== undefined) out.scrollTop = top;
    } else if (!hash) {
      out.scrollTop = 0;
    }
    const save = () => scrolled.set(key, out.scrollTop);
    out.addEventListener('scroll', save, {passive: true});
    return () => out.removeEventListener('scroll', save);
  }, [key]);
}

// No navbar and no footer: src/shell draws the frame.
export default function Layout({children, title, description}: Props): ReactNode {
  useResultScroll();
  return (
    <LayoutProvider>
      <PageMetadata title={title} description={description} />
      <ErrorBoundary fallback={(params) => <ErrorPageContent {...params} />}>{children}</ErrorBoundary>
    </LayoutProvider>
  );
}
