import {createContext, useContext} from 'react';
import type {Note} from './types';
import type {Answer} from './ai';

export interface Message {
  from: 'you' | 'ai';
  text?: string;
  answer?: Answer;
  pro?: boolean;
}

export interface ShellState {
  /** Notes to list, after the topic and any search. */
  rows: Note[];
  /** What the search was, for example: matching “tree”. */
  say: string;
  topic: string | null;
  run: (command: string) => void;
  log: Message[];
  pro: boolean;
}

export const ShellContext = createContext<ShellState | null>(null);

export function useShell(): ShellState {
  const shell = useContext(ShellContext);
  if (!shell) throw new Error('useShell must be used inside <Shell>.');
  return shell;
}
