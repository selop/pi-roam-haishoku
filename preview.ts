// A page of the booklet before its picture (picture.ts) is there, and on a leaf that only flies past: the same window as
// plain shapes. Every colour is the one `lookOf` gives the page in that pattern, on the part that has it there.

import { lookOf, type Scheme } from "./theme.ts";

type Pen = CanvasRenderingContext2D;

/** The window a page shows, in its own pixels: narrower than most, so that its words are large on the page. */
export const WINDOW = { width: 620, height: 796 } as const;
const SIDEBAR = 224;

type Shape = readonly [token: string, x: number, y: number, w: number, h: number];

const TEXT = "--semantic-color-text-primary";
const SOFT = "--semantic-color-text-secondary";
const LINK = "--semantic-color-text-link";
const LINE = "--semantic-color-border-secondary";
const RAISED = "--semantic-color-background-fill-secondary";

const SIDE: readonly Shape[] = [
	["--u-sidebar", 0, 0, WINDOW.width, WINDOW.height],
	[SOFT, 45, 15, 42, 5],
	[LINE, 0, 36, SIDEBAR, 1],
	[LINK, 48, 57, 94, 8],
	["--u-accent", 0, 110, SIDEBAR, 36],
	...[128, 272, 308].flatMap((y): Shape[] => [
		[LINK, 14, y - 10, 21, 21],
		[TEXT, 48, y - 3, 64, 6],
	]),
	[SOFT, 48, 184, 100, 4],
	[SOFT, 48, 216, 56, 6],
	[LINE, 0, 254, SIDEBAR, 1],
	[LINE, 0, 326, SIDEBAR, 1],
	[LINE, 0, 720, SIDEBAR, 1],
	[SOFT, 12, 782, 160, 4],
];

const MAIN: readonly Shape[] = [
	["--semantic-color-background-canvas", SIDEBAR, 0, WINDOW.width - SIDEBAR, 772],
	["--semantic-color-background-surface", SIDEBAR, 0, WINDOW.width - SIDEBAR, 36],
	["--semantic-color-background-fill-selected", 344, 0, 110, 1],
	["--semantic-color-background-canvas", 344, 1, 110, 35],
	[TEXT, 278, 15, 46, 6],
	[TEXT, 378, 15, 54, 6],
	[RAISED, 312, 54, 296, 46],
	[TEXT, 324, 73, 160, 7],
	[SOFT, 254, 124, 200, 4],
	[TEXT, 236, 150, 340, 7],
	[TEXT, 236, 174, 150, 7],
	[LINK, 392, 174, 90, 7],
	["--u-terminal", 236, 206, 372, 118],
	["--semantic-color-text-code-comment", 248, 222, 140, 5],
	["--semantic-color-text-code-keyword", 248, 241, 110, 5],
	["--semantic-color-text-code-function", 364, 241, 90, 5],
	["--semantic-color-text-code-variable", 262, 260, 200, 5],
	["--semantic-color-text-code-string", 330, 298, 70, 5],
	[TEXT, 236, 346, 200, 7],
	["--u-card", 236, 644, 372, 84],
	[SOFT, 252, 664, 130, 7],
	[LINK, 584, 700, 8, 10],
];

/** Draws the window at `x`, `y`, `width` wide, in `colors`. */
export function drawPreview(pen: Pen, colors: readonly string[], scheme: Scheme, x: number, y: number, width: number) {
	const { page, sidebar } = lookOf(colors, scheme);
	pen.save();
	pen.translate(x, y);
	pen.scale(width / WINDOW.width, width / WINDOW.width);
	const draw = (shapes: readonly Shape[], values: typeof page) => {
		for (const [token, left, top, w, h] of shapes) {
			pen.fillStyle = values[token]!;
			pen.fillRect(left, top, w, h);
		}
	};
	draw(SIDE, sidebar.values);
	draw(MAIN, page);
	// The pattern as printed, down the sidebar's edge.
	const share = 772 / colors.length;
	for (const [at, color] of colors.entries()) {
		pen.fillStyle = color;
		pen.fillRect(SIDEBAR - 5, at * share, 5, share + 0.5);
	}
	pen.restore();
}
