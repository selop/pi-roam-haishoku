# Color combinations

A booklet after Sanzo Wada's second dictionary of color combinations (配色事典 応用編) opens over any page of Pi Roam. Leaf
through it: each page shows a small Pi Roam dressed in one of its 233 patterns. Press one, and the page around you wears
it: the sidebar, the buttons, the links, the code.

## For people

- **Open it** by the swatch in the title bar, the command "Open the color booklet", or your settings, Preferences,
  Appearance.
- **See a pattern** before you wear it: its page is a small Pi Roam in the colours the real one gets, light or dark as
  your theme is. Its projects and its chat are made up.
- **Turn a page:** press beside a preview, drag the leaf, use ← and →, or the arrows below the book. The months and
  sections below riffle straight to theirs.
- **Wear a pattern:** press its preview, or its number below the book. The seal 着 marks it. **Take it off** gives
  Pi Roam's own colours back.
- It is yours alone, on all your devices, and goes with your theme: light, dark or the device's.
- With less motion asked for by the device, pages change without turning. Without WebGL there are no pages and so
  no previews; the buttons below the book stay, and the page behind them wears what you press.

## What the colours do

The strongest colour fills the buttons as printed. The one most unlike it is the sidebar, brought to a lightness that
words read on; a light page may so have a dark sidebar. The palest tints a light page, the deepest a dark one. The whole
pattern, as printed, runs down the sidebar's edge. Words and code keep a colour's hue and move in lightness until they have
a contrast of 4.5:1; the tests check that for each pattern, light and dark. What says a state stays green, amber, red or
blue.

## Where the patterns come from

Numbers, colours and names are those [Shikifu Codex](https://shikifucodex.com) transcribed from the printed book
(Seigensha, 2020), by way of [sanzo-wada-colors](https://github.com/estevesjh/sanzo-wada-colors). Shikifu Codex names no
license for its data: ask before you publish this plugin. Eleven patterns were compared with the
[publisher's pictures](https://en.seigensha.com/books/978-4-86152-772-2/), all alike. Those pictures show 150 and 151
among the carpets, where the data has them among the clothes, so that section begins at 150 here; where it does in the
book isn't checked.

The booklet keeps the manner of a small Japanese colour book: paper, a thumb index, a seal. What stands on its cover and
pages is this plugin's own; the printed book's pages and pictures aren't reproduced. The patterns, their numbers and the
sections with their order still come from it, so what is said above about the license holds as before.

## How it works

`theme.ts` makes a style sheet for Pi Roam's design tokens and Ultimate's from a pattern; `wearing.ts` puts it on the
page and keeps the number as your preference; a head script puts on the last one before the first paint. `booklet.ts` is
the book in three.js, `leaf.ts` how a leaf bends, `pages.ts` what is printed on it. `preview.ts` draws the small Pi Roam
on a page's canvas, with the values `theme.ts` gives the real page, so a change there shows in both. three.js comes with
every page's first load, as a plugin's page code can't be loaded later.

## Develop

```sh
npm install --ignore-scripts
npm run format
npm run check
npm test
```
