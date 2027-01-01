import React, {useEffect, useRef, useState, type ReactNode, type RefObject} from 'react';
import {useHistory} from '@docusaurus/router';
import {createGame, type Game, type Mark, type Mode} from './game';
import {useKnowledge} from './commands';

interface Props {
  game: RefObject<Game | null>;
  mode: Mode;
  onMode: (mode: Mode) => void;
  onReady: () => void;
  run: (command: string) => void;
}

/** The game, with its caption, buttons and timeline. */
export default function Strip({game, mode, onMode, onReady, run}: Props): ReactNode {
  const knowledge = useKnowledge();
  const history = useHistory();
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const label = useRef<HTMLAnchorElement>(null);
  const slider = useRef<HTMLInputElement>(null);
  const date = useRef<HTMLElement>(null);
  const event = useRef<HTMLSpanElement>(null);
  const [caption, setCaption] = useState('');
  const [marks, setMarks] = useState<Mark[]>([]);

  useEffect(() => {
    const made = createGame({
      box: box.current!,
      canvas: canvas.current!,
      label: label.current!,
      knowledge,
      open: (url) => history.push(url),
      onMode,
      // Runs every frame during a replay, so it skips React.
      onTime(progress, when, what) {
        const s = slider.current!;
        s.value = String(progress);
        s.style.setProperty('--f', String(progress));
        s.setAttribute('aria-valuetext', when);
        date.current!.textContent = when;
        event.current!.textContent = what;
      },
    });
    game.current = made;
    setCaption(made.caption);
    setMarks(made.marks);
    onReady();
    return () => {
      made.destroy();
      game.current = null;
    };
  }, [knowledge, history, game, onMode, onReady]);

  return (
    <div className="kb-strip kb-w">
      <div
        ref={box}
        className="kb-screen"
        tabIndex={0}
        role="group"
        aria-label="Notes platformer showing the last 30 days. Arrow keys move, space jumps, Enter opens the note you are standing at. Type ls to get every note as a list.">
        <canvas ref={canvas} aria-hidden="true" />
        {/* eslint-disable-next-line jsx-a11y/anchor-is-valid, jsx-a11y/anchor-has-content */}
        <a
          ref={label}
          className="kb-label"
          hidden
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey) return;
            e.preventDefault();
            history.push(new URL(e.currentTarget.href).pathname);
          }}
        />
      </div>
      <div className="kb-under" hidden={mode.year}>
        <span>{caption}</span>
        <button type="button" onClick={() => run('random')}>
          Random
        </button>
        <button type="button" className="kb-chroma" aria-label="AI" onClick={() => run('ai')}>
          <span aria-hidden="true">✨ </span>AI
        </button>
      </div>
      <div className="kb-timeline" hidden={!mode.year}>
        <div className="kb-track">
          <div aria-hidden="true">
            {marks.map((m) => (
              <i
                key={m.text}
                title={m.text}
                className={m.book ? 'kb-mark-book' : undefined}
                style={{'--p': m.at, '--c': m.color} as React.CSSProperties}
              />
            ))}
          </div>
          <input
            ref={slider}
            type="range"
            min="0"
            max="1"
            step="0.002"
            defaultValue="1"
            aria-label="Timeline"
            onInput={(e) => game.current?.seek(Number(e.currentTarget.value))}
          />
        </div>
        <p>
          <b ref={date} /> <span ref={event} />
        </p>
      </div>
    </div>
  );
}
