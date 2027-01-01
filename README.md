# Oliver and his knowledge dump

Notes on what I learn, as a terminal with a small game on top. Built with [Docusaurus](https://docusaurus.io/).

## Add a note

1. Copy `docs/_template.mdx` into a topic folder, for example `docs/databases/b-trees.mdx`. A new folder is a new topic.
2. Write it, commit it. That's all: dates, the game and the replay come from Git.

| Front matter | Meaning |
| --- | --- |
| `status` | `new` or `done` |
| `questions` | What I can't explain yet. Delete a line once I can. |
| `keywords` | Extra words that should find the note |
| `book` | Optional name for the book this note belongs to |

Link notes to each other in the text with relative paths, like `[B-trees](../databases/b-trees.mdx)`. Four linked notes in one topic become a book with its own page.

## Add a blog post

Add `blog/2027-01-31-some-story.mdx`. In its front matter, `notes: [databases/b-trees]` ties it to the notes behind it.

## Run it

```bash
npm install
npm start          # local site with live reload
npm run build      # what gets deployed
npm run typecheck
```

Pushing to `main` deploys to GitHub Pages.

## Where things are

- `plugins/knowledge.ts` reads the notes, the blog and their Git history.
- `src/shell/` is the frame: commands, the game, the AI that isn't one.
- `src/theme/` replaces the Docusaurus pages with ones that fit the frame.
