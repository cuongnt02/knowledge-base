import {BOOK_SIZE} from './types';
import type {Book, Knowledge, Note} from './types';
import {DUSTY_WEEKS, day} from './commands';
import type {Speed} from './commands';

// The pixel strip. The whole level is a function of one number, `tm`: weeks
// since the start of the replay. Topics are land, a note's height is its status,
// linked notes stand together, and BOOK_SIZE of them become a book.
// At rest it shows only the last 30 days; the replay lays out the whole year.

const WEEK = 7 * 86_400_000;
const YEAR = 52;
const H = 64; // canvas height in pixels
const GROUND = 54;
const TOP = 33; // height of finished notes and books
/** Seconds for a full year at each speed. */
const SECONDS: Record<Speed, number> = {1: 144, 2: 96, 3: 48};
const INK = '#efeadc';

interface Page {
  note: Note;
  touches: number[];
  born: number;
  done: number;
  joined: number;
  questions: {asked: number; answered: number}[];
  recent: boolean;
  x: number;
}

interface Group {
  zone: Zone;
  book?: Book;
  pages: Page[];
  x: number;
  w: number;
}

interface Zone {
  name: string;
  color: string;
  url: string;
  start: number;
  x: number;
  w: number;
}

interface Thing {
  id: string;
  group: Group;
  pages: Page[];
  isBook: boolean;
  x: number;
  y: number;
  w: number;
  age: number;
  bugs: number;
}

interface Event {
  at: number;
  text: string;
  group: Group;
  size: 0 | 1 | 2 | 3; // change, link, new topic, book
}

interface Goal {
  x: number;
  y: number;
  id?: string;
  run?: 1 | 2;
}

export interface Mode {
  playing: boolean;
  paused: boolean;
  /** The timeline is open: replaying, stopped or being dragged. */
  year: boolean;
}

export interface Mark {
  at: number; // 0 to 1
  color: string;
  book: boolean;
  text: string;
}

interface Options {
  box: HTMLElement;
  canvas: HTMLCanvasElement;
  label: HTMLAnchorElement;
  knowledge: Knowledge;
  open: (url: string) => void;
  onMode: (mode: Mode) => void;
  onTime: (progress: number, date: string, event: string) => void;
}

export interface Game {
  caption: string;
  marks: Mark[];
  replay: (speed?: Speed) => void;
  stop: () => void;
  setPaused: (paused: boolean) => void;
  jump: () => void;
  seek: (progress: number) => void;
  /** Close the timeline and go back to the last 30 days. */
  rest: () => void;
  visit: (topic: string) => void;
  /** Dim every note except these. */
  light: (keys: Set<string> | null) => void;
  /** Run to the first lit note. */
  spotlight: () => void;
  destroy: () => void;
}

const noise = (a: number, b: number) => {
  let x = Math.imul(a + 7, 374761393) + Math.imul(b + 3, 668265263);
  x = Math.imul(x ^ (x >>> 13), 1274126177);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
};

const BODY = ['..hhhh...', '.hhhhhh..', '.hhhsss..', '.hhsses..', '..ssss...', '.bggggg..', 'bbggggg..', 'bbgggggs.', '.bggggg..', '..pppp...'];
const LEGS = [
  ['..pp.pp..', '..kk.kk..'],
  ['.pp...pp.', '.kk...kk.'],
  ['...ppp...', '...kkk...'],
  ['..pp..p..', '..kk..kk.'],
];
const PALETTE: Record<string, string> = {
  h: '#6b4030', s: '#f0c49a', e: '#22222a', g: '#a8ff78', b: '#e0713f', p: '#5a78b8', k: '#e8e8e8',
};

export function createGame({box, canvas, label, knowledge, open, onMode, onTime}: Options): Game {
  const g = canvas.getContext('2d')!;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const now = Date.now();
  const first = Math.min(now, ...knowledge.notes.map((n) => n.touches[0]!));
  const zero = Math.max(first - WEEK / 2, now - YEAR * WEEK);
  const END = (now - zero) / WEEK;
  const week = (ms: number) => (ms ? (ms - zero) / WEEK : Infinity);
  const MONTH = END - 30 / 7;

  // ---- the level ----
  const latest = knowledge.notes.filter((n) => week(n.touches.at(-1)!) >= MONTH);
  const quiet = !latest.length;
  const recent = new Set(quiet ? knowledge.notes.slice(0, 5) : latest);

  const zones: Zone[] = [];
  const groups: Group[] = [];
  const events: Event[] = [];
  for (const topic of knowledge.topics) {
    const notes = knowledge.notes
      .filter((n) => n.topic === topic.name)
      .sort((a, b) => a.touches[0]! - b.touches[0]!);
    const start = week(notes[0]!.touches[0]!) - 0.1;
    const zone: Zone = {...topic, start, x: 0, w: 0};
    zones.push(zone);
    for (const cluster of new Set(notes.map((n) => n.cluster))) {
      const members = notes.filter((n) => n.cluster === cluster);
      const book = knowledge.books.find((b) => b.cluster === cluster);
      const active = members.some((n) => recent.has(n));
      const group: Group = {
        zone,
        book,
        x: 0,
        w: 0,
        pages: members.map((note) => ({
          note,
          touches: note.touches.map(week),
          born: week(note.touches[0]!),
          done: week(note.done),
          joined: week(note.joined),
          questions: note.questions.map((q) => ({asked: week(q.asked), answered: week(q.answered)})),
          recent: recent.has(note) || (Boolean(book) && active),
          x: 0,
        })),
      };
      groups.push(group);
      for (const p of group.pages) {
        const say = (at: number, text: string) => events.push({at, text, group, size: 0});
        say(p.born, `Wrote “${p.note.title}”`);
        if (p.done < Infinity) say(p.done, `“${p.note.title}” is done`);
        for (const t of p.touches.slice(1)) if (t !== p.done) say(t, `Updated “${p.note.title}”`);
      }
      const joins = group.pages.map((p) => p.joined).filter((t) => t < Infinity).sort((a, b) => a - b);
      const bound = book ? joins[BOOK_SIZE - 1]! : Infinity;
      for (const at of new Set(joins)) {
        if (at !== bound) {
          const names = group.pages.filter((p) => p.joined === at).map((p) => `“${p.note.title}”`);
          events.push({at: at + 0.01, text: `Linked ${names.join(' and ')}`, group, size: 1});
        }
      }
      if (book) {
        events.push({at: bound + 0.02, text: `Linked notes became a book: ${book.title}`, group, size: 3});
      }
    }
    events.push({at: start, text: `New topic: ${topic.name}`, group: groups.find((x) => x.zone === zone)!, size: 2});
  }
  events.sort((a, b) => a.at - b.at);

  let month = true; // showing the last 30 days
  let width = 0;
  const shown = (p: Page) => !month || p.recent;
  function layout() {
    width = 0;
    for (const zone of zones) {
      let x = width + 46;
      const here = groups.filter((c) => c.zone === zone && c.pages.some(shown));
      zone.x = width;
      for (const c of here) {
        const pages = c.pages.filter(shown);
        c.x = x;
        c.w = pages.length * 24;
        pages.forEach((p, i) => (p.x = x + 13 + i * 24));
        x += c.w + 14;
      }
      zone.w = here.length ? x + 4 - width : 0;
      width += zone.w;
    }
  }
  layout();

  const lastTouch = (p: Page, t: number) => p.touches.findLast((x) => x <= t) ?? p.born;

  function world(t: number): Thing[] {
    const things: Thing[] = [];
    for (const group of groups) {
      const live = group.pages.filter((p) => p.born <= t && shown(p));
      const add = (id: string, pages: Page[], w: number, x: number, isBook: boolean) => {
        const done = pages.filter((p) => p.done <= t).length / pages.length;
        things.push({
          id,
          group,
          pages,
          isBook,
          x,
          w,
          y: isBook ? TOP : Math.round(GROUND - (GROUND - TOP - 3) * done),
          age: t - Math.max(...pages.map((p) => lastTouch(p, t))),
          bugs: pages.flatMap((p) => p.questions).filter((q) => q.asked <= t && q.answered > t).length,
        });
      };
      const joined = live.filter((p) => p.joined <= t);
      const linked = joined.length > 1 ? joined : [];
      if (linked.length >= BOOK_SIZE) {
        add(`c${groups.indexOf(group)}`, linked, 16, group.x + group.w / 2, true);
      } else if (linked.length) {
        const w = linked.length * 11 - 4;
        add(`c${groups.indexOf(group)}`, linked, w, group.x + 9 + w / 2, false);
      }
      for (const p of live) if (!linked.includes(p)) add(p.note.key, [p], 7, p.x, false);
    }
    return things;
  }

  // ---- state ----
  let tm = END;
  let things = world(tm);
  let stands = new Map<string, {x: number; y: number; w: number}>(); // where each thing is drawn now
  let sheets = new Map<string, {x: number; dy: number}>();
  let land = width;
  let W = 320;
  let cam = 0;
  let frame = 0;
  let playing = false;
  let paused = calm;
  let year = false;
  let speed: Speed = 2;
  let closing = 0; // ticks until the finished replay returns to the last 30 days
  let auto = !calm;
  let idle = 0;
  let wait = 60;
  let goal: Goal | null = null;
  let near: Thing | null = null;
  let focus: Event | null = null;
  let event: Event | undefined;
  let keys: Record<string, boolean> = {};
  let sparks: {x: number; y: number; vx: number; vy: number; n: number; c: string}[] = [];
  let blips: {x: number; n: number}[] = [];
  let lit: Set<string> | null = null;
  let visible = true;
  const me = {x: 14, y: GROUND, vx: 0, vy: 0, dir: 1, ground: true, on: ''};

  const at = (o: Thing) => stands.get(o.id) ?? o;
  const beside = (o: Thing) => o.x - o.w / 2 - 5;
  const ease = (a: number, b: number, k: number) =>
    calm || Math.abs(b - a) < 0.2 ? b : a + (b - a) * k;
  const tell = () => onMode({playing, paused, year});
  const clock = () =>
    onTime(tm / END, day(zero + tm * WEEK), event?.text ?? 'Bare ground. Nothing written yet.');
  const take = () => {
    auto = false;
    idle = 0;
  };

  /** Move platforms and pages toward where they should be. */
  function settle(snap: boolean) {
    const next: typeof stands = new Map();
    const live: typeof sheets = new Map();
    for (const o of things) {
      const f = stands.get(o.id) ?? {x: o.x, y: GROUND + 1, w: o.w};
      next.set(
        o.id,
        snap
          ? {x: o.x, y: o.y, w: o.w}
          : {x: ease(f.x, o.x, 0.08), y: ease(f.y, o.y, 0.08), w: ease(f.w, o.w, 0.1)},
      );
      o.pages.forEach((p, i) => {
        const x = o.isBook ? o.x - 3 : o.x - o.w / 2 + i * 11;
        const s = sheets.get(p.note.key) ?? {x, dy: 16};
        live.set(p.note.key, snap ? {x, dy: 0} : {x: ease(s.x, x, 0.07), dy: ease(s.dy, 0, 0.08)});
      });
    }
    stands = next;
    sheets = live;
    const end = zones.filter((z) => z.start <= tm).reduce((_, z) => z.x + z.w, 0);
    land = snap ? end : ease(land, end, 0.06);
  }

  function burst(x: number, y: number, color: string, n: number) {
    if (calm) return;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.28;
      sparks.push({
        x,
        y,
        vx: Math.cos(a) * (0.3 + (noise(i, 1) * n) / 26),
        vy: Math.sin(a) * (0.3 + (noise(i, 2) * n) / 30),
        n: 24 + n,
        c: i % 3 ? color : '#fff',
      });
    }
  }

  function setTime(t: number, live = false) {
    const before = tm;
    tm = Math.max(0, Math.min(END, t));
    const past = events.filter((e) => e.at <= tm);
    event = past.at(-1);
    things = world(tm);
    if (live && tm > before) {
      for (const e of events) {
        if (e.at <= before || e.at > tm) continue;
        const o = things.find((x) => x.group === e.group);
        if (o) burst(o.x, o.y - 7, e.group.zone.color, [8, 16, 16, 34][e.size]!);
        blips.push({x: e.group.x + e.group.w / 2, n: 40});
      }
    }
    if (tm !== before) {
      const big = past.findLast((e) => e.size > 0) ?? past[0];
      if (!big) goal = {x: 14, y: GROUND, run: 2};
      else if (big !== focus) {
        focus = big;
        const o = things.find((x) => x.group === big.group);
        if (o) goal = {x: beside(o), y: o.y, id: o.id, run: 2};
      }
      take();
    }
    clock();
  }

  /** Switch between the last 30 days and the whole year. */
  function view(toMonth: boolean) {
    if (month === toMonth) return;
    month = toMonth;
    layout();
    things = world(tm);
    stands = new Map();
    sheets = new Map();
    settle(true);
    Object.assign(me, {x: 14, y: GROUND, vy: 0, on: ''});
    cam = 0;
    goal = near = null;
    sparks = [];
    blips = [];
  }

  function rest() {
    playing = year = false;
    closing = 0;
    if (tm < END) setTime(END);
    view(true);
    settle(true);
    focus = null;
    auto = !paused && !calm;
    wait = 60;
    idle = 0;
    tell();
  }

  const jump = () => {
    if (!me.ground) return;
    me.vy = -2.95;
    me.ground = false;
    me.on = '';
  };

  // ---- one step, 60 times a second ----
  function tick() {
    frame++;
    if (playing) {
      const seconds = Math.max(12, SECONDS[speed] * Math.min(1, END / YEAR));
      setTime(tm + END / (seconds * 60), true);
      if (tm >= END) {
        playing = false;
        closing = 360;
        wait = 200;
        auto = !paused && !calm;
        tell();
      }
    } else if (closing && !--closing) rest();
    settle(false);
    if (me.ground && me.on) {
      const s = stands.get(me.on);
      if (s) me.y = s.y;
      else {
        me.on = '';
        me.ground = false;
      }
    }

    let dir = 0;
    let pace = 1.05;
    if (keys.left || keys.right) {
      dir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
      pace = 1.5;
      goal = null;
      take();
    } else if (goal) {
      const o = goal.id ? things.find((x) => x.id === goal!.id) : undefined;
      if (goal.id && !o) goal = null;
      else {
        if (o) {
          goal.x = at(o).x - at(o).w / 2 - 5;
          goal.y = at(o).y;
        }
        const dx = goal.x - me.x;
        const far = Math.abs(dx);
        if (goal.run) pace = Math.max(1.4, goal.run > 1 ? Math.min(11, far / 14) : Math.min(5, far / 26));
        const high = goal.y < me.y - 3;
        if (far > 1.2) dir = Math.sign(dx);
        else if (me.ground && Math.abs(me.y - goal.y) < 2) {
          goal = null;
          wait = 170;
        }
        if (goal && high && far < 14) {
          pace = 1.05;
          jump();
        }
      }
    } else if (!auto && !calm && !paused && !playing && ++idle > 720) auto = true;
    else if (auto && !paused && --wait < 0) {
      const next = [...things].sort((a, b) => a.x - b.x).find((o) => beside(o) > me.x + 6);
      goal = next ? {x: 0, y: 0, id: next.id} : {x: 14, y: GROUND, run: 1};
    }

    me.vx = dir * pace;
    if (dir) me.dir = dir;
    me.x = Math.max(5, Math.min(Math.max(5, land - 5), me.x + me.vx));
    const from = me.y;
    me.vy += 0.16;
    me.y += me.vy;
    if (me.vy >= 0) {
      let floor = GROUND;
      let on = '';
      for (const o of things) {
        const s = at(o);
        const over = me.x >= s.x - s.w / 2 - 11 && me.x <= s.x + s.w / 2 + 8;
        if (over && s.y < GROUND - 2 && from <= s.y + 0.6 && me.y >= s.y - 0.6 && s.y < floor) {
          floor = s.y;
          on = o.id;
        }
      }
      me.ground = me.y >= floor - 0.6;
      me.on = me.ground ? on : '';
      if (me.ground) {
        me.y = floor;
        me.vy = 0;
      }
    }
    near =
      things.find((o) => {
        const s = at(o);
        return me.x >= s.x - s.w / 2 - 10 && me.x <= s.x + s.w / 2 + 8 && Math.abs(me.y - s.y) < 3;
      }) ?? null;
    cam = ease(cam, Math.max(0, Math.min(Math.max(0, land + 50 - W), me.x - W / 2)), 0.1);
    sparks = sparks.filter((s) => {
      s.x += s.vx;
      s.y += s.vy;
      s.vy += 0.02;
      return --s.n > 0;
    });
    blips = blips.filter((b) => --b.n > 0);
  }

  // ---- drawing ----
  const rect = (x: number, y: number, w: number, h: number, color: string) => {
    g.fillStyle = color;
    g.fillRect(Math.round(x), Math.round(y), w, h);
  };
  const sheet = (x: number, y: number, done: boolean, color: string, old: boolean) => {
    const ink = old ? '#6f6d68' : '#8d8878';
    const faint = old ? '#8f8c84' : '#d8d2c2';
    rect(x, y, 7, 9, old ? '#a5a29a' : INK);
    rect(x + 5, y, 2, 2, old ? '#77756f' : color);
    rect(x + 1, y + 2, 3, 1, ink);
    rect(x + 1, y + 4, 5, 1, done ? ink : faint);
    rect(x + 1, y + 6, 4, 1, done ? ink : faint);
  };
  const volume = (x: number, y: number, color: string) => {
    rect(x, y, 16, 12, color);
    rect(x, y, 2, 12, '#00000044');
    rect(x + 3, y + 9, 13, 2, INK);
    rect(x + 5, y + 3, 8, 1, '#ffffffcc');
    rect(x + 6, y + 5, 6, 1, '#ffffff88');
    rect(x + 12, y, 2, 3, '#d0402f');
  };
  const cobweb = (x: number, y: number) => {
    for (let i = 0; i < 4; i++) {
      rect(x + i, y + 3 - i, 1, 1, '#c9c9c9');
      if (i < 3) rect(x + i, y + 1 - i, 1, 1, '#8f8f8f');
    }
    rect(x + 1, y, 1, 1, '#c9c9c9');
  };

  function sky(X: number) {
    rect(0, 0, W, H, '#12141d');
    const wrap = (v: number) => ((v % 700) + 700) % 700;
    for (let i = 0; i < 70; i++) {
      const x = wrap(noise(i, 1) * 700 - X * 0.12);
      if (x < W) rect(x, noise(i, 2) * 34, 1, 1, noise(i, 3) > 0.7 ? '#8a90b0' : '#434861');
    }
    const mx = wrap(250 - X * 0.05);
    rect(mx, 7, 9, 9, '#e9e4cf');
    rect(mx - 1, 9, 11, 5, '#e9e4cf');
    rect(mx + 2, 9, 2, 2, '#cfc8ad');
    rect(mx + 6, 12, 2, 1, '#cfc8ad');
    for (const [k, color, base, size] of [
      [0.25, '#1a1e2c', 26, 13],
      [0.5, '#212738', 37, 9],
    ] as const) {
      for (let x = 0; x < W; x += 2) {
        const u = x + Math.round(X * k);
        const y = base + Math.round((Math.sin(u / 31 + k * 9) + Math.sin(u / 13 + k) * 0.45) * size * 0.5);
        rect(x, y, 2, GROUND - y, color);
      }
    }
    rect(0, GROUND + 3, W, H, '#163047');
    for (let x = 0; x < W; x += 7) {
      rect(x + ((frame >> 4) % 7), GROUND + 4 + ((x * 5 + X) % 4), 3, 1, '#2b5878');
    }
  }

  function ground(z: Zone, X: number) {
    const end = Math.min(z.x + z.w, Math.round(land));
    const w = end - z.x;
    if (w <= 0 || z.x > X + W || end < X) return;
    rect(z.x, GROUND, w, H - GROUND, '#2b211f');
    rect(z.x, GROUND, w, 2, z.color);
    for (let x = 0; x < w; x++) if (noise(z.x + x, 4) > 0.6) rect(z.x + x, GROUND + 2, 1, 1, z.color);
    for (let x = 0; x < w; x += 5) {
      if (noise(z.x + x, 8) > 0.55) rect(z.x + x, GROUND + 4 + noise(x, 3) * 3, 2, 1, '#453531');
    }
    for (let x = 6; x < w - 4; x += 9) {
      if (noise(z.x + x, 6) > 0.6) {
        rect(z.x + x, GROUND - 2, 1, 2, z.color);
        rect(z.x + x + 2, GROUND - 1, 1, 1, z.color);
      }
    }
    if (w > 40) {
      const s = z.x + 24;
      rect(s + 5, GROUND - 8, 2, 8, '#8a6042');
      rect(s, GROUND - 17, 12, 10, '#b98a5c');
      rect(s + 1, GROUND - 16, 10, 8, z.color);
      rect(s + 3, GROUND - 14, 6, 1, '#00000077');
      rect(s + 3, GROUND - 11, 4, 1, '#00000077');
    }
  }

  function thing(o: Thing) {
    const s = at(o);
    const color = o.group.zone.color;
    const old = o.age > DUSTY_WEEKS;
    const edge = old ? '#77756f' : color;
    const left = s.x - s.w / 2 - 9;
    const w = Math.round(s.w + 15);
    const bob = calm || old ? 0 : Math.round(Math.sin(frame / 26 + o.x));
    if (s.y < GROUND - 1.5) {
      rect(left + w / 2 - 2, s.y + 3, 4, GROUND - s.y - 3, '#241d22');
      rect(left, s.y, w, 3, '#5a4438');
      rect(left, s.y, w, 1, edge);
      rect(left + 1, s.y + 3, w - 2, 1, '#3a2c26');
    }
    if (o.isBook) {
      for (const x of [o.x - 26, o.x + 24]) {
        rect(x, GROUND - 13, 1, 13, '#8a6042');
        rect(x - 1, GROUND - 16, 3, 3, '#ffd98a');
        rect(x - 2, GROUND - 17, 5, 5, '#ffd98a2a');
      }
      const gathered = o.pages.every((p) => Math.abs(sheets.get(p.note.key)!.x - (o.x - 3)) < 3);
      if (gathered) {
        const flip = frame % 90 < 45;
        rect(s.x - 10, s.y - 3, 20, 3, '#7a6a5a');
        rect(s.x + (flip ? -11 : 10), s.y - 17, 1, 1, '#fff');
        rect(s.x + (flip ? 10 : -12), s.y - 10, 1, 1, '#fff');
        volume(s.x - 8, s.y - 15 + (bob > 0 ? 1 : 0), color);
      } else {
        for (const p of o.pages) sheet(sheets.get(p.note.key)!.x, s.y - 12, p.done <= tm, color, false);
      }
    } else {
      o.pages.forEach((p, i) => {
        const e = sheets.get(p.note.key)!;
        const y = s.y - 11 + bob - e.dy;
        if (i && Math.abs(e.x - sheets.get(o.pages[i - 1]!.note.key)!.x) < 14) {
          rect(e.x - 4, y + 4, 4, 1, edge);
          rect(e.x - 3, y + 3, 2, 3, edge);
        }
        sheet(e.x, y, p.done <= tm, color, old);
        if (old) cobweb(e.x - 2, y - 1);
      });
    }
    for (let i = 0; i < o.bugs; i++) {
      const a = frame / 50 + i * 2 + o.x;
      const x = Math.round(s.x + s.w / 2 + 1 + (calm ? 0 : Math.sin(a) * 4));
      const y = Math.round(s.y);
      const step = !calm && (frame >> 3) & 1 ? 0 : 1;
      rect(x, y - 3, 4, 2, '#ff5a4a');
      rect(x + 1, y - 4, 2, 1, '#ff5a4a');
      rect(x + (Math.cos(a) > 0 ? 4 : -1), y - 3, 1, 1, '#2a1010');
      rect(x + step, y - 1, 1, 1, '#ff9a8a');
      rect(x + 3 - step, y - 1, 1, 1, '#ff9a8a');
    }
  }

  function character() {
    const moving = Math.abs(me.vx) > 0.1;
    const leg = !me.ground ? 1 : moving ? [1, 2, 3, 2][Math.floor(frame / 6) % 4]! : 0;
    const x = Math.round(me.x) - 4;
    const y = Math.round(me.y) - 12 - (moving && leg === 2 ? 1 : 0);
    // the backpack holds one stripe for every finished book
    things
      .filter((o) => o.isBook)
      .forEach((o, i) => rect(me.dir > 0 ? x - 2 : x + 7, y + 4 - i * 2, 4, 2, o.group.zone.color));
    [...BODY, ...LEGS[leg]!].forEach((row, j) =>
      [...row].forEach((c, i) => {
        if (PALETTE[c]) rect(x + (me.dir < 0 ? row.length - 1 - i : i), y + j, 1, 1, PALETTE[c]);
      }),
    );
  }

  function caption(o: Thing): [string, string] {
    const name = o.isBook ? o.group.book!.title : o.pages.map((p) => p.note.title).join(' + ');
    if (month) {
      const fresh = o.pages
        .filter((p) => recent.has(p.note))
        .sort((a, b) => b.touches.at(-1)! - a.touches.at(-1)!);
      if (o.isBook) return [name, `updated: ${fresh.map((p) => p.note.title).join(', ')}`];
      const p = fresh[0]!;
      const when = p.touches.at(-1)!;
      const did = when === p.born ? 'written' : when === p.done ? 'done on' : 'updated';
      return [name, `${did} ${day(p.note.touches.at(-1)!).replace(/ \d+$/, '')}`];
    }
    if (o.bugs) return [name, o.bugs === 1 ? 'has an open question' : `has ${o.bugs} open questions`];
    if (o.age > DUSTY_WEEKS) return [name, `dusty: untouched for ${Math.round(o.age)} weeks`];
    if (o.isBook) return [name, `a book made from ${o.pages.length} notes`];
    if (o.pages.length > 1) {
      const more = BOOK_SIZE - o.pages.length;
      return [name, `${more} more linked ${more > 1 ? 'notes make' : 'note makes'} a book`];
    }
    return [name, o.pages[0]!.done <= tm ? 'done' : 'new'];
  }

  const urlOf = (o: Thing) => (o.isBook ? o.group.book!.url : o.pages[0]!.note.url);

  function paint() {
    const X = Math.round(cam);
    g.setTransform(1, 0, 0, 1, 0, 0);
    sky(X);
    g.setTransform(1, 0, 0, 1, -X, 0);
    for (const z of zones) ground(z, X);
    const dim = lit && things.some((o) => o.pages.some((p) => lit!.has(p.note.key)));
    for (const o of things) {
      const s = stands.get(o.id);
      if (!s || s.x + 60 < X || s.x - 60 > X + W) continue;
      g.globalAlpha = dim && !o.pages.some((p) => lit!.has(p.note.key)) ? 0.2 : 1;
      thing(o);
    }
    g.globalAlpha = 1;
    for (const s of sparks) rect(s.x, s.y, 1, 1, s.c);
    character();
    // the map along the bottom edge
    g.setTransform(1, 0, 0, 1, 0, 0);
    const k = W / Math.max(1, width);
    rect(0, H - 2, W, 2, '#0d1a26');
    for (const z of zones) {
      const w = Math.min(z.w, land - z.x);
      if (w > 0) rect(z.x * k, H - 2, Math.ceil(w * k), 2, z.color);
    }
    for (const b of blips) rect(b.x * k - 1, H - 4, 2, 2, '#fff');
    rect(me.x * k - 1, H - 5, 3, 5, '#fff');
    drawLabel(X);
  }

  let labelled = '';
  function drawLabel(X: number) {
    const o = playing ? null : near;
    label.hidden = !o;
    if (!o) return;
    const [name, text] = caption(o);
    if (labelled !== name + text) {
      labelled = name + text;
      const b = document.createElement('b');
      b.textContent = name;
      label.replaceChildren(b, ` ${text}`);
      label.href = urlOf(o);
    }
    const half = label.offsetWidth / 2;
    const x = ((at(o).x - X) * box.clientWidth) / W;
    label.style.left = `${Math.max(half + 6, Math.min(box.clientWidth - half - 6, x))}px`;
  }

  function resize() {
    const w = box.clientWidth;
    if (!w) return;
    W = w < 640 ? Math.ceil(w / 2.4) : 320;
    canvas.width = W;
    canvas.height = H;
    cam = Math.max(0, Math.min(Math.max(0, land + 50 - W), me.x - W / 2));
    paint();
  }

  // ---- input ----
  const KEYS: Record<string, string> = {ArrowLeft: 'left', a: 'left', ArrowRight: 'right', d: 'right'};
  const stop = new AbortController();
  const on = {signal: stop.signal};
  box.addEventListener(
    'keydown',
    (e) => {
      if (e.target !== box || e.ctrlKey || e.metaKey || e.altKey) return;
      if (KEYS[e.key]) keys[KEYS[e.key]!] = true;
      else if ([' ', 'ArrowUp', 'w'].includes(e.key)) {
        goal = null;
        take();
        jump();
      } else if (e.key === 'Enter' && near) open(urlOf(near));
      else return;
      e.preventDefault();
    },
    on,
  );
  box.addEventListener('keyup', (e) => KEYS[e.key] && (keys[KEYS[e.key]!] = false), on);
  box.addEventListener('blur', () => (keys = {}), on);
  canvas.addEventListener(
    'click',
    (e) => {
      box.focus({preventScroll: true});
      const b = canvas.getBoundingClientRect();
      const x = ((e.clientX - b.left) / b.width) * W + cam;
      const y = ((e.clientY - b.top) / b.height) * H;
      take();
      const sign = zones.find(
        (z) => z.w > 40 && z.start <= tm && x > z.x + 22 && x < z.x + 38 && y > GROUND - 20 && y < GROUND,
      );
      if (sign) {
        open(sign.url);
        return;
      }
      const o = things.find((t) => {
        const s = at(t);
        return x >= s.x - s.w / 2 - 9 && x <= s.x + s.w / 2 + 6 && Math.abs(y - (s.y - 6)) < 13;
      });
      goal = o ? {x: 0, y: 0, id: o.id, run: 1} : {x: Math.max(6, Math.min(land - 6, x)), y: GROUND, run: 1};
    },
    on,
  );

  // ---- running ----
  const sizes = new ResizeObserver(resize);
  const sights = new IntersectionObserver((e) => (visible = e.at(-1)!.isIntersecting));
  let request = 0;
  let last = 0;
  let owed = 0;
  const loop = (t: number) => {
    request = requestAnimationFrame(loop);
    const passed = Math.min(60, t - last);
    last = t;
    if (!visible) return;
    owed += passed;
    let steps = 0;
    for (; owed > 16.6; owed -= 16.6, steps++) tick();
    if (steps) paint();
  };
  settle(true);
  setTime(END);
  goal = null;
  auto = !calm;
  sizes.observe(box);
  sights.observe(box);
  request = requestAnimationFrame(loop);
  tell();

  const changed = knowledge.notes[0]?.touches.at(-1);
  return {
    caption: quiet
      ? `Last update: ${changed ? day(changed) : 'never'}. These are the latest notes.`
      : `Last 30 days: ${latest.length === 1 ? '1 note' : `${latest.length} notes`} updated`,
    marks: events
      .filter((e) => e.size > 1 && e.at >= 0)
      .map((e) => ({
        at: Math.min(1, e.at / END),
        color: e.group.zone.color,
        book: e.size === 3,
        text: `${day(zero + e.at * WEEK)}: ${e.text}`,
      })),
    replay(to) {
      speed = to ?? (playing ? speed : 2);
      if (!playing) {
        closing = 0;
        focus = null;
        tm = END;
        view(false);
        setTime(0);
        stands = new Map();
        sheets = new Map();
        settle(true);
        Object.assign(me, {x: 14, y: GROUND, on: ''});
        cam = 0;
        playing = year = true;
        take();
      }
      tell();
    },
    stop() {
      playing = false;
      tell();
    },
    setPaused(to) {
      paused = to;
      if (to) {
        goal = null;
        auto = false;
      } else {
        auto = true;
        idle = wait = 0;
      }
      tell();
    },
    jump() {
      goal = null;
      take();
      jump();
    },
    seek(progress) {
      playing = false;
      closing = 0;
      view(false);
      setTime(progress * END, true);
      tell();
    },
    rest,
    visit(topic) {
      rest();
      take();
      const z = zones.find((x) => x.name === topic);
      if (z?.w) goal = {x: z.x + 16, y: GROUND, run: 1};
    },
    light(set) {
      lit = set;
    },
    spotlight() {
      const o = lit && things.find((x) => x.pages.some((p) => lit!.has(p.note.key)));
      if (!o || playing) return;
      take();
      goal = {x: 0, y: 0, id: o.id, run: 1};
    },
    destroy() {
      cancelAnimationFrame(request);
      sizes.disconnect();
      sights.disconnect();
      stop.abort();
    },
  };
}
