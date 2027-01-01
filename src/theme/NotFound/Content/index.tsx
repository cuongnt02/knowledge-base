import React, {type ReactNode} from 'react';
import Link from '@docusaurus/Link';

export default function NotFoundContent(): ReactNode {
  return (
    <div className="kb-w kb-none">
      <h1 className="kb-heading">No such file or directory</h1>
      <p>
        That page doesn’t exist, or it moved. <Link to="/notes">List all notes</Link>, or type a word below to
        search.
      </p>
    </div>
  );
}
