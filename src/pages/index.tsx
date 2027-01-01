import React, {type ReactNode} from 'react';
import Layout from '@theme/Layout';

// The front page is the shell itself: title, game and prompt. See src/shell.
export default function Home(): ReactNode {
  return <Layout description="Notes on what I am learning, as a terminal with a small game on top." />;
}
