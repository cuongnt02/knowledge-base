// The shape of the data made by plugins/knowledge.ts and read by the site.
// All dates are milliseconds since 1970.

export type Status = 'new' | 'done';

export interface Note {
  key: string; // "databases/b-trees"
  id: string; // "b-trees"
  title: string;
  topic: string;
  url: string;
  status: Status;
  keywords: string[];
  /** Days on which the note changed, oldest first. Never empty. */
  touches: number[];
  /** When it became "done", or 0. */
  done: number;
  /** When it was first linked to another note in its topic, or 0. */
  joined: number;
  /** Keys of every note linked to or from this one. */
  links: string[];
  /** Notes with the same cluster are linked together inside one topic. */
  cluster: number;
  questions: {text: string; asked: number; answered: number}[];
}

export interface Book {
  id: string;
  title: string;
  topic: string;
  url: string;
  cluster: number;
  notes: string[];
}

export interface Post {
  id: string;
  title: string;
  url: string;
  date: number;
  excerpt: string;
  notes: string[];
}

export interface Topic {
  name: string;
  color: string;
  url: string;
}

export interface Knowledge {
  notes: Note[]; // latest change first
  books: Book[];
  posts: Post[]; // newest first
  topics: Topic[]; // in the order they were started
}

/** This many linked notes in one topic become a book. */
export const BOOK_SIZE = 4;
