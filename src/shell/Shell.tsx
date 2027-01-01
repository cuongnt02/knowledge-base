import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import clsx from 'clsx';
import Link from '@docusaurus/Link';
import useBaseUrl from '@docusaurus/useBaseUrl';
import useDocusaurusContext from '@docusaurus/useDocusaurusContext';
import useIsBrowser from '@docusaurus/useIsBrowser';
import {useHistory, useLocation} from '@docusaurus/router';
import {createAi, questionsToTry} from './ai';
import {
  around,
  complete,
  countOf,
  everything,
  nameOf,
  parse,
  useKnowledge,
  type Action,
  type Place,
} from './commands';
import {ShellContext, type Message} from './context';
import type {Game, Mode} from './game';
import Strip from './Strip';

// The frame around every page: title, game, one scrolling result, prompt.
// Every page is the output of a command, and every command is also a link.

const trim = (path: string) => (path.length > 1 ? path.replace(/\/$/, '') : path);

export default function Shell({children}: {children: ReactNode}): ReactNode {
  const {siteConfig} = useDocusaurusContext();
  const base = useBaseUrl('/');
  const knowledge = useKnowledge();
  const history = useHistory();
  const location = useLocation();
  const isBrowser = useIsBrowser();

  const [value, setValue] = useState('');
  const [mode, setMode] = useState<Mode>({playing: false, paused: false, year: false});
  const [log, setLog] = useState<Message[]>([]);
  const [busy, setBusy] = useState(false);
  const [pro, setPro] = useState(false);
  const game = useRef<Game | null>(null);
  const [ready, setReady] = useState(false);
  const onReady = useCallback(() => setReady(true), []);
  const input = useRef<HTMLInputElement>(null);
  const past = useRef<{lines: string[]; at: number}>({lines: [], at: 0});
  const answer = useMemo(() => createAi(knowledge), [knowledge]);

  // ---- where are we? ----
  const path = trim(location.pathname);
  const parts = path.startsWith(trim(base)) ? path.slice(base.length).split('/').filter(Boolean) : [];
  const open = useMemo(
    () => everything(knowledge).find((x) => trim(x.item.url) === path) ?? null,
    [knowledge, path],
  );
  const topic =
    knowledge.topics.find(
      (t) => t.name === (open && open.kind !== 'post' ? open.item.topic : parts[0] === 'notes' && parts[1]),
    )?.name ?? null;
  const start = parts.length === 0 || parts[0] === 'index.html';
  const isList = parts[0] === 'notes' && !open && (parts.length === 1 || (parts.length === 2 && Boolean(topic)));
  const where = start ? '~' : (topic ?? parts[0]!);
  const inChat = where === 'ai';
  const view = start ? 'start' : isList ? 'list' : 'read';

  const place: Place = {where, open, base, playing: mode.playing};
  const typed = inChat ? {} : parse(value, knowledge, place);

  // A search lives in the address, so it can be shared and Back works.
  const saved = (isList && isBrowser && new URLSearchParams(location.search).get('run')) || '';
  const applied = saved ? parse(saved, knowledge, {...place, open: null}) : {};
  const search = (isList || start) && typed.filter ? typed : isList ? applied : {};
  const rows = knowledge.notes.filter(
    (n) => (!isList || !topic || search.everywhere || n.topic === topic) && (search.filter?.(n) ?? true),
  );
  const lit = search.filter && !search.plain ? rows.map((n) => n.key).join('\n') : null;

  useEffect(() => {
    game.current?.light(lit === null ? null : new Set(lit.split('\n')));
  }, [lit, ready]);
  useEffect(() => {
    if (ready && view === 'list' && topic && !saved) game.current?.visit(topic);
  }, [ready, view, topic, saved]);
  useEffect(() => {
    if (!saved || !ready) return undefined;
    const timer = setTimeout(() => game.current?.spotlight(), 60);
    return () => clearTimeout(timer);
  }, [saved, ready]);

  // ---- doing things ----
  const go = (url: string) => {
    if (url !== location.pathname + location.search) history.push(url);
  };

  const ask = (question: string) => {
    const text = question.trim().slice(0, 300);
    if (!text || busy) return;
    setBusy(true);
    setLog((l) => [...l, {from: 'you', text}, {from: 'ai', pro}]);
    setTimeout(() => {
      setLog((l) => [...l.slice(0, -1), {...l.at(-1)!, answer: answer(text)}]);
      setBusy(false);
    }, 700);
  };

  // Pro asks the last question again. The answer is the same, signed "ai pro".
  const upgrade = () => {
    if (busy) return;
    setPro(!pro);
    const last = log.findLast((m) => m.from === 'you')?.text;
    if (pro || !last) return;
    setBusy(true);
    setLog((l) => [...l, {from: 'you', text: last}, {from: 'ai', pro: true}]);
    setTimeout(() => {
      setLog((l) => [...l.slice(0, -1), {...l.at(-1)!, answer: answer(last)}]);
      setBusy(false);
    }, 700);
  };

  const act = (action: Action) => {
    switch (action.do) {
      case 'go':
        return go(action.url);
      case 'random': {
        const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];
        const posts = knowledge.posts.filter((p) => p.url !== open?.item.url);
        const notes = knowledge.notes.filter((n) => n.url !== open?.item.url);
        // One in four is a blog post, or the many notes would drown out the few posts.
        const hit = pick<{url: string}>(posts.length && (!notes.length || Math.random() < 0.25) ? posts : notes);
        return hit && go(hit.url);
      }
      case 'ask':
        go(`${base}ai`);
        return ask(action.question);
      case 'replay':
        go(base);
        return game.current?.replay(action.speed);
      case 'stop':
        return game.current?.stop();
      case 'pause':
      case 'wander':
        return game.current?.setPaused(action.do === 'pause');
      case 'jump':
        if (view === 'read') go(base);
        return game.current?.jump();
      case 'clear':
        game.current?.rest();
        return go(base);
    }
  };

  const run = (line: string) => {
    const p = parse(line, knowledge, place);
    if (p.action) {
      setValue('');
      act(p.action);
    } else if (p.filter) {
      setValue('');
      const here = topic && !p.everywhere && (isList || p.plain) ? `${base}notes/${topic}` : `${base}notes`;
      go(p.plain ? here : `${here}?run=${encodeURIComponent(p.cmd!)}`);
    } else {
      setValue(line);
      input.current?.focus();
    }
  };

  const submit = () => {
    const line = value.trim();
    if (!line) return;
    const {lines} = past.current;
    if (lines.at(-1) !== line) lines.push(line);
    past.current.at = lines.length;
    if (!inChat) {
      run(line);
      // Put the phone keyboard away so the result is visible.
      if (window.innerWidth < 640) input.current?.blur();
    } else if (/^(exit|quit|clear|cd \.\.|:q)$/i.test(line)) run('clear');
    else if (/^random$/i.test(line)) run('random');
    else if (/^upgrade$/i.test(line)) {
      setValue('');
      upgrade();
    } else if (!busy) {
      setValue('');
      ask(line);
    }
  };

  const ending = inChat ? '' : complete(value, knowledge);

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    const atEnd = e.currentTarget.selectionStart === value.length;
    if (ending && ((e.key === 'Tab' && !e.shiftKey) || (e.key === 'ArrowRight' && atEnd))) {
      e.preventDefault();
      setValue(value + ending);
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      const p = past.current;
      const to = p.at + (e.key === 'ArrowUp' ? -1 : 1);
      if (to < 0 || to > p.lines.length) return;
      e.preventDefault();
      p.at = to;
      setValue(p.lines[to] ?? '');
    } else if (e.key === 'Escape') {
      e.stopPropagation();
      if (value) setValue('');
      else if (!start) run('clear');
    } else if (e.key === 'PageDown' || e.key === 'PageUp') {
      e.preventDefault();
      const out = document.getElementById('kb-out')!;
      out.scrollBy({top: (e.key === 'PageDown' ? 0.85 : -0.85) * out.clientHeight});
    }
  };

  const latest = useRef(run);
  useEffect(() => {
    latest.current = run;
  });
  useEffect(() => {
    const keys = (e: globalThis.KeyboardEvent) => {
      const typing = (e.target as Element).closest?.('input, textarea, select, [contenteditable]');
      if (typing || e.defaultPrevented) return;
      if (e.key === 'Escape') latest.current('clear');
      if (e.key === '/' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        input.current?.focus();
      }
    };
    // The wheel moves the result wherever the pointer is.
    const wheel = (e: WheelEvent) => {
      const out = document.getElementById('kb-out')!;
      if (e.ctrlKey || out.contains(e.target as Node)) return;
      out.scrollTop += e.deltaY * (e.deltaMode ? 30 : 1);
    };
    // Some phones lay the keyboard over the page instead of shrinking it.
    const view2 = window.visualViewport;
    const fit = () => {
      if (view2?.scale !== 1) return;
      document.documentElement.style.setProperty('--kb-height', `${view2.height}px`);
      window.scrollTo(0, 0);
    };
    window.addEventListener('keydown', keys);
    window.addEventListener('wheel', wheel, {passive: true});
    view2?.addEventListener('resize', fit);
    return () => {
      window.removeEventListener('keydown', keys);
      window.removeEventListener('wheel', wheel);
      view2?.removeEventListener('resize', fit);
    };
  }, []);
  useEffect(() => {
    if (start && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
      input.current?.focus({preventScroll: true});
    }
    // Only when the site opens: on a note, the keyboard should scroll the note.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- what to show around the page ----
  const crumbs =
    start || ['help', 'ai'].includes(where) || (!topic && !['notes', 'blog'].includes(where))
      ? []
      : where === 'blog'
        ? [['blog', `${base}blog`]]
        : [['notes', `${base}notes`], ...(topic ? [[topic, `${base}notes/${topic}`]] : [])];
  const echo = open
    ? `cat ${nameOf(knowledge, open)}`
    : isList
      ? (typed.filter ? typed.cmd : applied.cmd) || 'ls'
      : where === 'blog' && parts.length === 1
        ? 'ls'
        : ['help', 'ai'].includes(where)
          ? where
          : `cat ${isBrowser ? parts.join('/') : ''}`; // 404.html is served for any address

  const found = countOf(rows.length);
  const message =
    typed.msg ??
    (typed.filter &&
      (isList
        ? `${found} ${typed.say}`
        : start
          ? `${found}${typed.say ? ` ${typed.say}` : ''}. Enter lists them.`
          : `Enter lists notes ${typed.say || 'here'}.`));
  const {next, prev} = around(knowledge, open);
  const still = mode.paused ? 'wander' : 'pause';
  const offers = value.trim()
    ? (typed.offer ?? [])
    : start
      ? mode.playing
        ? ['stop', 'replay 1', 'replay 2', 'replay 3', still]
        : ['ls', 'ls blog', 'replay', mode.year && 'clear', still, 'help']
      : open
        ? [
            next && 'next',
            prev && 'prev',
            open.kind === 'note' && open.item.links.length > 0 && 'links',
            'random',
            'cd ..',
            'help',
          ]
        : isList
          ? ['ls new', 'ls done', 'ls questions', 'random', still, 'help']
          : ['ls notes', 'ls blog', 'random'];
  const asked = new Set(log.map((m) => m.text));

  return (
    <ShellContext.Provider
      value={{rows, say: search.say ?? '', topic: isList ? topic : null, run, log, pro}}>
      <div className={clsx('kb', `kb--${view}`, mode.paused && 'kb--still')}>
        <header className="kb-title kb-w">
          {React.createElement(start ? 'h1' : 'p', null, <Link to="/">{siteConfig.title}</Link>)}
        </header>
        <Strip game={game} mode={mode} onMode={setMode} onReady={onReady} run={run} />
        <main className="kb-pane" hidden={start}>
          <div className="kb-echo">
            <div className="kb-w">
              <p>
                <Link to="/">~</Link>
                {crumbs.map(([name, url]) => (
                  <React.Fragment key={name}>
                    /<Link to={url!}>{name}</Link>
                  </React.Fragment>
                ))}{' '}
                <i>$</i> <b>{echo}</b>
              </p>
              <button type="button" title="Back to the game (Esc)" onClick={() => run('clear')}>
                clear
              </button>
            </div>
          </div>
          <div id="kb-out" tabIndex={0} role="region" aria-label="Result">
            {children}
          </div>
        </main>
        <div className="kb-bar">
          <div className="kb-w">
            <div className="kb-hint" aria-live="polite">
              {inChat ? (
                <>
                  <button type="button" className={clsx(!pro && 'kb-chroma')} onClick={upgrade}>
                    {pro ? 'Cancel Pro' : 'Try AI Pro'}
                  </button>
                  {questionsToTry(knowledge)
                    .filter((q) => !asked.has(q))
                    .slice(0, 2)
                    .map((q) => (
                      <button key={q} type="button" onClick={() => ask(q)}>
                        {q}
                      </button>
                    ))}
                  <button type="button" onClick={() => run('random')}>
                    random
                  </button>
                  <button type="button" onClick={() => run('clear')}>
                    exit
                  </button>
                </>
              ) : (
                <>
                  <span>{value.trim() ? message : 'Try'}</span>
                  {offers.filter(Boolean).map((c) => (
                    <button key={String(c)} type="button" onClick={() => run(String(c))}>
                      {c}
                    </button>
                  ))}
                </>
              )}
            </div>
            <form
              className="kb-prompt"
              onSubmit={(e) => {
                e.preventDefault();
                submit();
              }}>
              <label htmlFor="kb-input">{inChat ? '>' : '$'}</label>
              <div>
                <span aria-hidden="true">
                  <i>{value}</i>
                  {ending}
                </span>
                <input
                  id="kb-input"
                  ref={input}
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                  onKeyDown={onKeyDown}
                  autoComplete="off"
                  autoCapitalize="off"
                  autoCorrect="off"
                  spellCheck={false}
                  enterKeyHint="go"
                  aria-label="Command line"
                  placeholder={inChat ? 'Ask me anything' : 'Type a command or a word'}
                />
              </div>
            </form>
          </div>
        </div>
      </div>
    </ShellContext.Provider>
  );
}
