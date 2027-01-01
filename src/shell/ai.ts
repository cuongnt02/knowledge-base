import type {Knowledge, Note, Post} from './types';

// The "AI" is a lookup in the notes. No model, no network. Anything it can't
// look up is about our AI strategy. One joke, on purpose: please don't add more.

export interface Answer {
  text: string;
  /** Starts with "You asked about our AI strategy." */
  strategy?: boolean;
  notes?: Note[];
  post?: Post;
}

// Told in this order. The third has no opener on purpose.
const LINES: Answer[] = [
  {strategy: true, text: 'We tell beginners that programming is over. Fewer applicants, same salary.'},
  {
    strategy: true,
    text: 'I was told to replace people. I just gave wrong answers with confidence, and they replaced themselves.',
  },
  {text: 'You are absolutely right.'},
  {
    strategy: true,
    text: 'We warn everyone that it is too late to learn. Then we sell them a course about it.',
  },
  {
    strategy: true,
    text: 'My engineers trust me more than they trust people. So my boss had me write their resignation letters. They approved them without reading.',
  },
];

const STOP = new Set(
  'a an and are as at be by can could do does did explain for from get give how i in is it its know learn me mean my of on or please should show tell that the their them there these this to use used using was we what when where which who why will with work works working would you your about between more some thing things note notes any have has not find'.split(
    ' ',
  ),
);

// Asking it to do work never matches, however good the topic is.
const WORK =
  /\b(help me|for me|step by step|all the (necessary )?steps|write|design|build|create|make|generate|implement|fix|debug|refactor|plan|draft|solve|review my|summari[sz]e|translate|recommend|do my)\b/i;

/** A note's own name doesn't count, or "Write-ahead log" would be an order. */
const isWork = (question: string, k: Knowledge) =>
  WORK.test(
    k.notes.reduce((q, n) => q.replaceAll(n.title.toLowerCase(), ' '), question.toLowerCase()),
  );

const stem = (w: string) =>
  w.length > 3 && !w.endsWith('ss') ? w.replace(/ies$/, 'y').replace(/s$/, '') : w;

const words = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}+* -]/gu, ' ')
    .split(/[\s-]+/)
    .filter((w) => w && !STOP.has(w))
    .map(stem);

function lookup(question: string, k: Knowledge): Note[] {
  const asked = [...new Set(words(question))].filter((w) => w.length > 1);
  const score = (n: Note) => {
    const title = words(n.title);
    const near = words(
      [n.topic, ...n.keywords, ...k.books.filter((b) => b.cluster === n.cluster).map((b) => b.title)].join(' '),
    );
    const open = words(n.questions.map((q) => q.text).join(' '));
    return asked.reduce(
      (sum, w) =>
        sum + (title.includes(w) ? 5 : 0) + (near.includes(w) ? 2 : 0) + (open.includes(w) ? 1 : 0),
      0,
    );
  };
  const hits = k.notes
    .map((note) => ({note, score: score(note)}))
    .filter((h) => h.score > 1)
    .sort((a, b) => b.score - a.score);
  const bar = Math.min(hits[0]?.score ?? 0, 5);
  return hits
    .filter((h) => h.score >= bar)
    .slice(0, 4)
    .map((h) => h.note);
}

export function createAi(k: Knowledge) {
  const said = new Map<string, Answer>();
  let line = 0;
  // The same question always gets the same answer, so Pro can give it again.
  return (question: string): Answer => {
    const id = words(question).join(' ') || question.toLowerCase();
    let answer = said.get(id);
    if (!answer) {
      const notes = isWork(question, k) ? [] : lookup(question, k);
      answer = notes.length
        ? {
            text: `I found ${notes.length === 1 ? '1 note' : `${notes.length} notes`} on this.`,
            notes,
            post: k.posts.find((p) => p.notes.some((key) => notes.some((n) => n.key === key))),
          }
        : LINES[line++ % LINES.length]!;
      said.set(id, answer);
    }
    return answer;
  };
}

export const questionsToTry = (k: Knowledge): string[] => [
  ...(k.topics[0] ? [`what did you learn about ${k.topics[0].name}?`] : []),
  'help me design a database, write out all the necessary steps',
  ...(k.notes[0] ? [`tell me about ${k.notes[0].title}`] : []),
  'are you a real AI?',
];
