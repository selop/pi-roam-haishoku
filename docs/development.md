# Working on the code

Needs Node 26.15.1 or newer and pnpm.

```sh
pnpm install --ignore-scripts
pnpm run format
pnpm run check
pnpm test
```

`test/page.test.ts` drives the real plugin in a headless Chrome or Chromium and fails without one: install one, or name its
binary in `CHROMIUM_BIN`. It notices when Pi Roam renames a part of the page that a pattern dresses (`PLACES` in
`patterns/theme.ts`), but not the names of Ultimate's.

GitHub runs the check and the tests for each push to `main` and each pull request (`.github/workflows/check.yml`).

## Where things are

At the root are the files Pi Roam loads by their names (`server.ts`, `web.tsx`, and `plugin.ts`, which makes the
plugin's names), and `messages.ts`, every text on the page. The rest is in folders, each building on those above it:

- `patterns/`: the book's patterns and a person's own, and the style sheet made from one (`theme.ts`).
- `scenes/`: the recorded pages of Pi Roam that the booklet shows, and the scripts that record them.
- `wearing/`: how the page puts a pattern on (`wearing.ts`): the colors flying there, the hint at what each dresses.
- `booklet/`: the book in three.js (`booklet.ts`), its pages, and which patterns are on them (`sections.ts`).
- `dialog/`: what opens over the page (`dialog.tsx`): the book, its buttons, the fields of one's own patterns.

One import goes the other way: `wearing/wearing.ts` asks `booklet/sections.ts` whether a pattern is one of the book's.

Nearly every file says at its top what it does. A person's own patterns are in `patterns/own.ts` (the contract),
`patterns/own.server.ts` (a row each, by person), `patterns/own.web.ts` (the page's copy with unsaved changes on top),
`patterns/outfits.ts` (what a new one starts with) and `dialog/editor.tsx` (the fields).

What the code can't say:

- three.js comes with every page's first load, as a plugin's page code can't be loaded later.
- The booklet keeps the manner of a small Japanese color book, but reproduces none of the printed book's pages or
  pictures. Keep it so.

The picture in the README is a recording of a throwaway Pi with made-up content, 1200 × 750, 25 frames a second.
It is `booklet.webp` on the branch `media`, which shares no history with `main`, so that installing doesn't download it:
to replace it, commit the new one there under the same name and push; never add it to `main`.

## Patterns of one's own

- In the book's patterns the colors find their parts by strength (`printed` in `patterns/theme.ts`). In one's own each
  color has the part of its place (`ORDER`), so changing one never makes others swap.
- A copy of a page remembers which (`like`) and takes from its places what tints the page and colors code: so it looks the
  same. One of two colors gets a third for the messages; of eight or nine, those without a part are left out.
- The pattern worn is one number (`Worn`): up to 233 one of the book, else one's own, whose number is the time it was
  made in ms. A version without own patterns reads such a number as no pattern.
- Change the limits in `patterns/own.ts` with care: a page not yet reloaded checks what it gets by the old ones.

## The color data

Numbers, colors and names in `patterns/data.ts` are those Shikifu Codex transcribed from the printed book (配色事典 応用編,
Seigensha, 2020). Eleven patterns were compared with the
[publisher's pictures](https://en.seigensha.com/books/978-4-86152-772-2/), all alike. The months and their patterns, 1 to
72, are the book's; the times of day after them are sorted by eye (`booklet/sections.ts`).

Shikifu Codex names no license for its data: ask there before you publish or reuse it.

## The scenes

The pages of the booklet show recorded pages: `scenes/plain.ts` of Pi Roam 1.12.0, `scenes/ultimate.ts` of one with
Ultimate 2027.1.4. They stay as they are when Pi Roam changes. To record them anew:

1. Start a Pi of its own, `pi-roam start --dir <empty folder> --port 0`, and install this plugin. Never record a Pi you
   use.
2. Fill it with made-up projects, a chat, changed files and a terminal. Open its page at least 768 px wide, wearing no
   pattern.
3. Run `scenes/record.js` in the browser's console. Set up each scene of `scenes/scenes.ts` with Pi Roam's own panes and
   keep what `page()` answers for it; `await scenes({ start, chat, … })` is then the file.
4. Run `scenes/measure.js` in a page that has the scenes' fonts, once for each look: its answers are `scenes/places.ts`.

For the present ones the sidebar was made narrower, and in Ultimate's the head of the side chat, one tab and a button
were taken out for room.

The markup, rules and icons in them are Pi Roam's, Ultimate's, Lucide's and Google's: `NOTICE.md` has their licenses.

## How to release

1. Raise the version in `package.json` and `plugin.json`: the two are equal. Below 1, a minor for anything new.
2. Head the new entries in `CHANGELOG.md` with `## [<version>] - <date>`, short and for people who use the plugin: Pi
   Roam's Plugins page shows them as "What's new". Older headings stay, as it finds by them what is new since a version.
   An empty "Unreleased" above would show there too: add it with its first entry.
3. Land that on `main`, where plugins installed without a version take their updates from.
4. Tag the landed commit `v<version>`, push the tag, and make a GitHub release of it.
