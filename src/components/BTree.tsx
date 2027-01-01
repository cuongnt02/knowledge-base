import React, {useState, type ReactNode} from 'react';

// A B-tree with at most three keys per node. Insert keys and watch it split.

interface Node {
  keys: number[];
  children: Node[];
}

const KEYS = [50, 20, 80, 10, 30, 60, 90, 40, 70, 25, 35, 5, 15, 65, 95, 85];
const START = 8;
const KEY = 36;
const GAP = 10;
const LEVEL = 62;

function insert(node: Node, key: number, moved: number[]): {key: number; right: Node} | null {
  const i = node.keys.filter((k) => k < key).length;
  if (!node.children.length) node.keys.splice(i, 0, key);
  else {
    const split = insert(node.children[i]!, key, moved);
    if (split) {
      node.keys.splice(i, 0, split.key);
      node.children.splice(i + 1, 0, split.right);
    }
  }
  if (node.keys.length < 4) return null;
  const right = {keys: node.keys.splice(3), children: node.children.splice(3)};
  const up = node.keys.pop()!;
  moved.push(up);
  return {key: up, right};
}

function grow(count: number): {root: Node; story: string} {
  let root: Node = {keys: [], children: []};
  let story = '';
  for (const key of KEYS.slice(0, count)) {
    const moved: number[] = [];
    const split = insert(root, key, moved);
    story = moved.length
      ? `Insert ${key}: the node was full, so it split and ${moved.join(', then ')} moved up.`
      : `Insert ${key}: there was room in the leaf.`;
    if (split) {
      root = {keys: [split.key], children: [root, split.right]};
      story += ' The tree is one level taller.';
    }
  }
  return {root, story};
}

export default function BTree(): ReactNode {
  const [count, setCount] = useState(START);
  const {root, story} = grow(count);
  const hot = KEYS[count - 1];
  const shapes: ReactNode[] = [];
  let edge = 2;
  let depth = 0;
  // Leaves go left to right; a parent sits in the middle of its children.
  const place = (node: Node, level: number): number => {
    depth = Math.max(depth, level);
    const width = node.keys.length * KEY;
    const xs = node.children.map((c) => place(c, level + 1));
    let x: number;
    if (xs.length) x = (xs[0]! + xs.at(-1)!) / 2;
    else {
      x = edge + width / 2;
      edge += width + GAP;
    }
    const left = x - width / 2;
    const y = 2 + level * LEVEL;
    xs.forEach((cx, i) =>
      shapes.unshift(
        <line key={`l${level}-${cx}`} x1={left + i * KEY} y1={y + 34} x2={cx} y2={y + LEVEL} />,
      ),
    );
    node.keys.forEach((k, i) =>
      shapes.push(
        <g key={k} className={k === hot ? 'kb-hot' : undefined}>
          <rect x={left + i * KEY} y={y} width={KEY} height={34} />
          <text x={left + (i + 0.5) * KEY} y={y + 22}>
            {k}
          </text>
        </g>,
      ),
    );
    return x;
  };
  place(root, 0);
  return (
    <div className="kb-demo">
      <p aria-live="polite">{story}</p>
      <svg
        viewBox={`0 0 ${edge} ${depth * LEVEL + 38}`}
        style={{maxWidth: edge}}
        role="img"
        aria-label="A B-tree with at most three keys per node">
        {shapes}
      </svg>
      <div>
        <button type="button" disabled={count === KEYS.length} onClick={() => setCount(count + 1)}>
          Insert next key
        </button>
        <button type="button" onClick={() => setCount(START)}>
          Start again
        </button>
      </div>
    </div>
  );
}
