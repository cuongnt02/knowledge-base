import React, {type ReactNode} from 'react';
import Shell from '../shell/Shell';

// Root stays mounted across pages, so the game and the prompt never reload.
export default function Root({children}: {children: ReactNode}): ReactNode {
  return <Shell>{children}</Shell>;
}
