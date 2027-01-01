import React, {type ReactNode} from 'react';
import Layout from '@theme/Layout';
import {useKnowledge} from '../shell/commands';
import {useShell} from '../shell/context';

export default function Help(): ReactNode {
  const {run} = useShell();
  const {topics, notes} = useKnowledge();
  const topic = topics[0]?.name ?? 'topic';
  const note = notes[0]?.id ?? 'note';
  const groups: [string, [string, string][]][] = [
    [
      'Look around',
      [
        ['ls', 'List the notes here'],
        [`ls ${topic}`, 'List one topic'],
        ['ls new', 'Notes I am still working on'],
        ['ls done', 'Notes I have finished'],
        ['ls questions', 'Notes with a question I can’t answer yet'],
        ['ls dusty', 'Notes I have not touched for 16 weeks'],
        [`grep ${note.split('-').at(-1)}`, 'Search for a word. Typing just the word works too'],
      ],
    ],
    [
      'Move and read',
      [
        [`cd ${topic}`, 'Go to a topic'],
        ['cd blog', 'Go to the blog'],
        ['cd ..', 'Go up one level'],
        [`cat ${note}`, 'Open a note, a book or a blog post'],
        [`links ${note}`, 'List the notes linked to a note'],
        ['next', 'Next page here; prev goes back one'],
        ['random', 'Open a random note or blog post'],
        ['clear', 'Close everything and go back to the game'],
      ],
    ],
    [
      'Play',
      [
        ['replay', 'Watch the past year grow; stop ends it'],
        ['replay 1', 'The slowest replay; 3 is the fastest'],
        ['pause', 'Keep the character still; wander lets it go'],
        ['jump', 'Jump'],
        ['ai', 'Ask the AI about anything'],
      ],
    ],
  ];
  return (
    <Layout title="Help">
      <div className="kb-w kb-help">
        <h1 className="kb-result">Every command. Click one to run it.</h1>
        {groups.map(([name, commands]) => (
          <section key={name}>
            <h2>{name}</h2>
            <ul>
              {commands.map(([command, what]) => (
                <li key={command}>
                  <button type="button" onClick={() => run(command)}>
                    {command}
                  </button>
                  <span>{what}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
        <p>Not a command person? Type any word to search, or click your way around.</p>
      </div>
    </Layout>
  );
}
