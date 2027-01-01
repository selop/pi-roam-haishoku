# Color combinations

A booklet after Sanzo Wada's second dictionary of color combinations (配色事典 応用編) opens over any page of Pi Roam. Leaf
through it: each page shows Pi Roam's own page dressed in one of its 233 patterns. Press one, and the page around you wears
it: the sidebar, the buttons, the links, the code.

## For people

- **Open it** by the swatch in the title bar, the command "Open the color booklet", or your settings, Preferences,
  Appearance. In a chat on a phone Ultimate's tabs take the title bar: press your initial at its end, and the swatch is
  there, with its name beside it. The book comes out of what you pressed and opens on its way.
- **See a pattern** before you wear it: its page shows Pi Roam's own page wearing it, light or dark as your theme
  is. A pattern of more colours is on a page of more parts: a chat alone, with changes, a terminal, an open file. They are
  recorded pages, whose projects and chats are made up, so nothing on them can be pressed and nothing is yours.
- **See what a colour does:** point at one of the colours under a preview, or on a button below the book. It runs over
  what it dresses, on the preview and on your page behind the book, and the rest steps back. A part you haven't open
  lights up on the preview only. This needs a mouse.
- **Turn a page:** press beside a preview, drag the leaf, use ← and →, or the arrows below the book. The months and
  times of day below riffle straight to theirs.
- **Wear a pattern:** press its preview, or its number below the book. Its colours lift off the page, fly over as drops
  and flood what each of them dresses, while the book steps back to let you see. The seal 着 marks it. **Take it off**
  gives Pi Roam's own colours back.
- It is yours alone, on all your devices, and goes with your theme: light, dark or the device's.
- With less motion asked for by the device, the book is there at once, pages change without turning and
  a pattern without flying; a page's picture only fades in, quickly. Without WebGL
  there are no pages and so no previews; the buttons below the book stay, and the page behind them wears what you press.

## What the colours do

The strongest colour fills the buttons as printed. The one most unlike it is the sidebar, brought to a lightness that
words read on; a light page may so have a dark sidebar. The palest tints a light page, the deepest a dark one. The whole
pattern, as printed, runs down the sidebar's edge.

Every colour more dresses one more part of the page, on a ground of its own as the sidebar's:

| Colours | What the next one dresses |
| --- | --- |
| 3 | what people wrote in a chat |
| 4 | what is open beside a chat: changes, files, terminals |
| 5 | the terminals |
| 6 | the files |
| 7 | the message box |

What is read long gets a pale one, the terminals the deepest, the small parts the strong ones. Words and code keep a
colour's hue and move in lightness until they have a contrast of 4.5:1 on each of these grounds; the tests check that for
each pattern, light and dark. So do the names and initials of Ultimate's projects, each in its own hue. The mark behind a
changed word in a changed line asks for less: there it is 3.8:1 at least. What says a state stays green, amber, red or
blue.

A colour whose part isn't in sight when you wear the pattern runs over the page with the strongest one.

## Where the patterns come from

Numbers, colours and names are those [Shikifu Codex](https://shikifucodex.com) transcribed from the printed book
(Seigensha, 2020), by way of [sanzo-wada-colors](https://github.com/estevesjh/sanzo-wada-colors). Shikifu Codex names no
license for its data: ask before you publish this plugin. Eleven patterns were compared with the
[publisher's pictures](https://en.seigensha.com/books/978-4-86152-772-2/), all alike.

Patterns 1 to 72 are under their months as in the printed book. Those from 73 on are this plugin's own order: sorted by eye
into six times of day, pale ones under Dawn, fresh greens and blues under Morning, bright ones under Noon, reds and oranges
under Sunset, muted ones under Dusk, black with deep colours under Night. The lists are in `sections.ts`.

The booklet keeps the manner of a small Japanese colour book: paper, a thumb index, a seal. What stands on its cover and
pages is Pi Roam and this plugin's own; the printed book's pages and pictures aren't reproduced. The patterns, their numbers and the
months with their order still come from it, so what is said above about the license holds as before.

## How it works

`theme.ts` makes a style sheet for Pi Roam's design tokens and Ultimate's from a pattern; `wearing.ts` puts it on the
page and keeps the number as your preference; a head script puts on the last one before the first paint. `booklet.ts` is
the book in three.js, `origin.ts` where it comes from, `leaf.ts` how a leaf bends, `pages.ts` what is printed on it and
`paper.ts` how a new print comes up.

A pattern comes onto the page in a view transition: the page as it was lies under the page as it will be. `flight.ts`
flies the drops from the chips to the parts `theme.ts` names, on two canvases of the booklet, the ink below the book and the
drops above it; `flood.ts` cuts the new page to where the ink has been. All that changes from frame to frame is that one
cut and those canvases, so it stays smooth on a full page. The seal is printed once all has landed.
Browsers pass no press to what a view transition shows; `press.ts` hands those on to the booklet's buttons and its book.

`hint.ts` lights up what the colour under the pointer dresses. On your page it finds the parts by the selectors of
`theme.ts`; on a preview, a picture, by `scene/places.ts`.

`scenes.ts` says which pattern is on which of the recorded pages in `scene/`; the server gives them out as the booklet
opens. `picture.ts` has the browser lay one out in the very style sheet `theme.ts` gives the real page, as an SVG picture
that goes onto the leaf. That takes about 80 ms a page, over a few frames, so it waits until the book lies still; the next
two openings the way you leaf and the one behind are made ahead. Until one is there, and on leaves that fly past,
`preview.ts` draws plain shapes, where `scene/places.ts` has the parts of the picture.

A page in sight never changes at once: whatever is printed on it anew, its picture, the seal or the other scheme, is made
whole beside the old print and comes up through it like ink, both pages together, in less than half a second;
between light and dark, and with less motion, evenly. The graphics
card mixes the two. No picture is made meanwhile, as that would hold it up.

three.js comes with every page's first load, as a plugin's page code can't be loaded later.

## The scenes

`scene/plain.ts` has eight pages of a throwaway Pi Roam 1.12.0, `scene/ultimate.ts` those of one with Ultimate 2027.1.4:
their markup and the style rules that match in it. The booklet shows those that look like the page around it, asked for
one by one, so that no page's first load carries them. They stay as they were recorded when Pi Roam changes.

To record them anew, start a Pi of its own (`pi-roam start --dir <empty folder> --port 0`) with this plugin, fill it with
made-up projects, a chat, changed files and a terminal, and open its page at least 768 px wide, wearing no pattern. Run
`scene/record.js` in the browser's console, set up each scene of `scenes.ts` with Pi Roam's own panes, and keep what
`page()` answers for it; `await scenes({ start, chat, … })` is then the file. Never record a Pi you use. For these the
sidebar was made narrower, and in Ultimate's the head of the side chat, one tab and a button were taken out for room.
Then run `scene/measure.js` in a page that has the scenes' fonts, once for each look: its answers are `scene/places.ts`.

The markup, rules and icons are Pi Roam's (MIT, © 2026 Earendil Inc.), Ultimate's (MIT, © 2026 Daniel Griesser) and
Google's Material Symbols (Apache 2.0).

## Develop

```sh
npm install --ignore-scripts
npm run format
npm run check
npm test
```
