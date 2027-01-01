// The booklet's pages, drawn onto canvases in millimetres: a small Pi Roam on each, dressed in the page's pattern
// (picture.ts, and preview.ts until that is there), with the pattern's number and colours under it.

import type { Home, Scheme } from "../patterns/theme.ts";
import { PLACED } from "../scenes/places.ts";
import { TALL } from "../scenes/scenes.ts";
import { type Area, type Hint, nearestIn } from "../wearing/hint.ts";
import { lookHere } from "./picture.ts";
import { drawPreview } from "./preview.ts";
import type { Layout, Opening, Page } from "./sections.ts";

/** A page's size in mm. */
export const PAGE = { width: 105, height: 148 } as const;

/** Where a page shows a pattern, in mm from its upper left: a press there wears it. */
export type Spot = Page & {
	readonly x: number;
	readonly y: number;
	readonly w: number;
	readonly h: number;
};

export type Side = "left" | "right";

type Pen = CanvasRenderingContext2D;

const PAPER = "#ffffff";
/** The colour of the cover, inside too. */
export const BOARD = "#f4f3f1";
const INK = "#26262a";
const EN = 'Optima, Candara, "Gill Sans", "Noto Sans", sans-serif';

/** What is printed: the book as it is laid out, the pattern sealed, the theme the previews are in, and the empty page's words. */
export type Dress = {
	readonly layout: Layout;
	readonly worn: number;
	readonly scheme: Scheme;
	readonly blank: readonly string[];
};

/** The pictures of Pi Roam that are there, by what they show (`shownOn`). */
export type Pictures = ReadonlyMap<string, CanvasImageSource>;

/** What a page's picture shows: a pattern of one's own gets another one with each other colour. */
export const shownOn = ({ pattern, scene, outfit }: Page): string => `${pattern} ${scene} ${outfit?.colors}`;

/** What the cover wears while the page wears nothing. */
const PLAIN = ["#c65f10", "#f9b900", "#008c86", "#c9b896", "#006c92"];

/** A page's preview; what is left of its spot is the line with its number and colours. */
export const PREVIEW = { width: 88, height: 88 * TALL } as const;

/** The line under a preview, in mm: its chips begin right of the number and leave room for the seal. */
const FOOT = { top: 4, height: 8, number: 13, seal: 10, gap: 1.1, corner: 0.9 } as const;

export type Swatch = Pick<Spot, "x" | "y" | "w" | "h">;

/** Where a pattern's colours lie on its page, in its order: the chips that fly off when it is worn. */
export function chipsOf({ outfit, x, y, w }: Spot): readonly Swatch[] {
	const length = outfit?.colors.length ?? 0;
	const wide = (w - FOOT.number - FOOT.seal - FOOT.gap * (length - 1)) / length;
	return Array.from({ length }, (_, at) => ({
		x: x + FOOT.number + at * (wide + FOOT.gap),
		y: y + PREVIEW.height + FOOT.top,
		w: wide,
		h: FOOT.height,
	}));
}

/** Which of the colours of `spot` lies at `x`, `y` on its page; between two it is the nearer one. */
export function chipAt(spot: Spot, x: number, y: number): number | undefined {
	const near = FOOT.gap / 2 + 0.01;
	const at = chipsOf(spot).findIndex(
		(chip) => x >= chip.x - near && x <= chip.x + chip.w + near && y >= chip.y - near && y <= chip.y + chip.h + near,
	);
	return at < 0 ? undefined : at;
}

/** Where colour `at` goes on the preview of `spot`, in mm of the page: it runs there from its chip. */
export function hintOf(spot: Spot, at: number, look: keyof typeof PLACED): Hint | undefined {
	if (spot.outfit === undefined) return undefined;
	const { colors, homes } = spot.outfit;
	const color = colors[at];
	const home = homes[at];
	const chip = chipsOf(spot)[at];
	if (color === undefined || home === undefined || chip === undefined) return undefined;
	const placed = PLACED[look][spot.scene];
	const areasIn = (of: Home): readonly Area[] =>
		(placed[of] ?? []).map(([x, y, w, h, corner]) => ({
			box: { x: spot.x + x * spot.w, y: spot.y + y * spot.w, w: w * spot.w, h: h * spot.w },
			corner: corner * spot.w,
		}));
	const page: Area = { box: { x: spot.x, y: spot.y, w: spot.w, h: PREVIEW.height }, corner: 0 };
	const others = homes.flatMap((other) => (other === "page" ? [] : areasIn(other)));
	const [sidebar] = areasIn("sidebar");
	const own = home === "page" ? [page] : areasIn(home);
	// A part this scene doesn't show: the colour's band down the sidebar's edge is what there is of it.
	const high = PREVIEW.height / colors.length;
	const band = sidebar && {
		box: { x: sidebar.box.x + sidebar.box.w - 1.6, y: spot.y + at * high, w: 1.6, h: high },
		corner: 0,
	};
	const areas = own.length > 0 ? own : band === undefined ? [] : [band];
	if (areas.length === 0) return undefined;
	const from = { x: chip.x + chip.w / 2, y: chip.y };
	return { color, areas, holes: home === "page" ? others : [], from: nearestIn(areas[0]!.box, from) };
}

/** Covers the print of those colours that have risen from their page. */
export function drawBare(pen: Pen, spot: Spot, risen: readonly boolean[]) {
	pen.fillStyle = PAPER;
	for (const [at, { x, y, w, h }] of chipsOf(spot).entries())
		if (risen[at]) pen.fillRect(x - 0.2, y - 0.2, w + 0.4, h + 0.4);
}

/** Has `draw` drawn on the preview of `spot` only. */
export function onPreview(pen: Pen, { x, y, w }: Spot, draw: (view: Swatch) => void) {
	pen.save();
	pen.beginPath();
	pen.roundRect(x, y, w, PREVIEW.height, 1.15);
	pen.clip();
	draw({ x, y, w, h: PREVIEW.height });
	pen.restore();
}

/** The pattern page `side` of `opening` shows, if any, and where: a little out of the gutter, where the leaf bends. */
export function spotOf(layout: Layout, opening: number, side: Side): Spot | undefined {
	const page = layout.pagesOf(opening)[side === "left" ? 0 : 1];
	return page === undefined
		? undefined
		: { ...page, x: side === "left" ? 7 : 10, y: 13, w: PREVIEW.width, h: PREVIEW.height + FOOT.top + FOOT.height };
}

/** What is in sight on page `side` of `opening`: its own pattern, or what shows through the paper from overleaf. */
export const seenOn = (layout: Layout, opening: number, side: Side): Spot | undefined =>
	spotOf(layout, opening, side) ?? spotOf(layout, ...overleaf(opening, side));

/** The page on the other side of the leaf. */
const overleaf = (opening: number, side: Side): readonly [opening: number, side: Side] =>
	side === "right" ? [opening + 1, "left"] : [opening - 1, "right"];

function text(
	pen: Pen,
	words: string,
	x: number,
	y: number,
	size: number,
	{ font = EN, color = INK, align = "left", spacing = 0, weight = 400, width = 200 } = {},
) {
	pen.font = `${weight} ${size}px ${font}`;
	pen.fillStyle = color;
	pen.textAlign = align as CanvasTextAlign;
	pen.letterSpacing = `${spacing}px`;
	pen.fillText(words, x, y, width);
}

function swatch(pen: Pen, hex: string, x: number, y: number, w: number, h: number) {
	pen.fillStyle = hex;
	pen.fillRect(x, y, w + 0.05, h + 0.05);
	// White is the paper: it gets an edge.
	if (hex !== "#ffffff") return;
	pen.strokeStyle = "#c9c9ce";
	pen.lineWidth = 0.12;
	pen.strokeRect(x, y, w, h);
}

/** The seal beside the pattern the page wears: 着, "wear". */
function seal(pen: Pen, x: number, y: number) {
	pen.save();
	pen.translate(x, y);
	pen.rotate(-0.07);
	pen.fillStyle = "#c8321f";
	pen.beginPath();
	pen.roundRect(-3.6, -3.6, 7.2, 7.2, 1.1);
	pen.fill();
	text(pen, "着", 0, 1.8, 5, {
		font: '"Hiragino Mincho ProN", "Yu Mincho", serif',
		color: "#fff",
		align: "center",
		weight: 600,
	});
	pen.restore();
}

/** The page that waits for a pattern: where one would be is a dashed frame, with what to do in it. */
function drawEmpty(pen: Pen, { x, y, w }: Spot, [title, ...lines]: readonly string[]) {
	pen.strokeStyle = "#8f8f99";
	pen.lineWidth = 0.35;
	pen.setLineDash([2.2, 1.6]);
	pen.beginPath();
	pen.roundRect(x, y, w, PREVIEW.height, 1.15);
	pen.stroke();
	pen.setLineDash([]);
	const middle = { x: x + w / 2, y: y + PREVIEW.height / 2 };
	pen.lineWidth = 0.9;
	pen.beginPath();
	pen.moveTo(middle.x - 6, middle.y - 17);
	pen.lineTo(middle.x + 6, middle.y - 17);
	pen.moveTo(middle.x, middle.y - 23);
	pen.lineTo(middle.x, middle.y - 11);
	pen.stroke();
	text(pen, title ?? "", middle.x, middle.y + 3, 7, { align: "center", width: w - 8 });
	for (const [at, line] of lines.entries())
		text(pen, line, middle.x, middle.y + 13 + at * 6.4, 4.4, { align: "center", color: "#55555e", width: w - 8 });
}

function drawPattern(pen: Pen, spot: Spot, { worn, scheme, blank }: Dress, pictures: Pictures) {
	const { pattern, label, outfit, scene, x, y, w } = spot;
	if (outfit === undefined) {
		drawEmpty(pen, spot, blank);
		return;
	}
	const { colors } = outfit;
	const picture = pictures.get(shownOn(spot));
	pen.save();
	pen.beginPath();
	pen.roundRect(x, y, w, PREVIEW.height, 1.15);
	pen.clip();
	if (picture === undefined) drawPreview(pen, scene, lookHere(), outfit, scheme, x, y, w);
	else pen.drawImage(picture, x, y, w, PREVIEW.height);
	pen.restore();
	// A light page would end in the paper without an edge.
	pen.strokeStyle = "#b4b4bd";
	pen.lineWidth = 0.15;
	pen.beginPath();
	pen.roundRect(x, y, w, PREVIEW.height, 1.15);
	pen.stroke();
	const foot = y + PREVIEW.height + FOOT.top;
	text(pen, label, x, foot + 5.9, 5.2, { color: "#55555e", spacing: 0.2 });
	for (const [at, chip] of chipsOf(spot).entries()) {
		pen.fillStyle = colors[at]!;
		pen.beginPath();
		pen.roundRect(chip.x, chip.y, chip.w, chip.h, FOOT.corner);
		pen.fill();
		// White is the paper: it gets an edge.
		if (colors[at] === "#ffffff") {
			pen.strokeStyle = "#c9c9ce";
			pen.stroke();
		}
	}
	if (pattern === worn) seal(pen, x + w - 4, foot + 4);
}

/** The thumb index: a little flag for each section so far, the one shown the longest. */
function drawIndex(pen: Pen, { section }: Extract<Opening, { kind: "patterns" }>, { sections }: Layout) {
	const here = sections.indexOf(section);
	for (const [at, { tab }] of sections.entries()) {
		if (at > here) break;
		pen.fillStyle = tab;
		pen.fillRect(at * 0.55, 5.4 + (at % 2) * 0.35, at === here ? 6.5 : 0.55, 3);
	}
}

function drawTitle(pen: Pen) {
	text(pen, "Color combinations", 16, 60, 8.4, { width: 78 });
	const words = ["Each page is a small Pi Roam,", "dressed in one of 233 patterns.", "Press one to wear it."];
	for (const [at, line] of words.entries()) text(pen, line, 16, 74 + at * 6.4, 4.2, { color: "#55555e" });
}

function drawEnd(pen: Pen) {
	const words = [
		"Two hundred and thirty-three patterns",
		"by Sanzo Wada, 1935 to 1938.",
		"",
		"Their colours are those Shikifu Codex",
		"(shikifucodex.com) transcribed from",
		"the book Seigensha printed in 2020.",
		"",
		"The pages show a made-up Pi Roam.",
	];
	for (const [at, line] of words.entries()) text(pen, line, 16, 74 + at * 5.6, 3.6, { color: "#55555e" });
}

function drawSide(pen: Pen, opening: number, side: Side, dress: Dress, pictures: Pictures) {
	const shown = dress.layout.openings[opening];
	const spot = spotOf(dress.layout, opening, side);
	if (spot !== undefined) drawPattern(pen, spot, dress, pictures);
	if (shown?.kind === "patterns" && side === "left") drawIndex(pen, shown, dress.layout);
	else if (shown?.kind === "title" && side === "right") drawTitle(pen);
	else if (shown?.kind === "end" && side === "left") drawEnd(pen);
}

function sheet(scale: number): { readonly canvas: HTMLCanvasElement; readonly pen: Pen } {
	const canvas = document.createElement("canvas");
	canvas.width = Math.round(PAGE.width * scale);
	canvas.height = Math.round(PAGE.height * scale);
	const pen = canvas.getContext("2d")!;
	pen.scale(canvas.width / PAGE.width, canvas.height / PAGE.height);
	pen.fillStyle = PAPER;
	pen.fillRect(0, 0, PAGE.width, PAGE.height);
	return { canvas, pen };
}

/** Page `side` of `opening` at `scale` pixels to the millimetre. */
export function drawPage(
	opening: number,
	side: Side,
	dress: Dress,
	pictures: Pictures,
	scale: number,
): HTMLCanvasElement {
	const { canvas, pen } = sheet(scale);
	// Beside the first page and the last one there is no paper but the cover.
	const [first, last] = [opening === 0 && side === "left", opening === dress.layout.last && side === "right"];
	if (first || last) {
		pen.fillStyle = BOARD;
		pen.fillRect(0, 0, PAGE.width, PAGE.height);
		return canvas;
	}
	// The paper is thin: on a page without a preview, whose colours it would change, the other side of the leaf shows
	// through, faintly and mirrored.
	if (spotOf(dress.layout, opening, side) === undefined) {
		pen.save();
		pen.globalAlpha = 0.05;
		pen.translate(PAGE.width, 0);
		pen.scale(-1, 1);
		drawSide(pen, ...overleaf(opening, side), dress, pictures);
		pen.restore();
	}
	drawSide(pen, opening, side, dress, pictures);
	return canvas;
}

/** The front cover: the booklet's name over a page of Pi Roam in plain blocks, in the colours the page wears. */
export function drawCover({ layout, worn }: Dress, scale: number): HTMLCanvasElement {
	const { canvas, pen } = sheet(scale);
	const colors = layout.pageOf(worn)?.outfit?.colors ?? PLAIN;
	pen.fillStyle = BOARD;
	pen.fillRect(0, 0, PAGE.width, PAGE.height);
	text(pen, "Color", 12, 27, 13, { width: 81 });
	text(pen, "combinations", 12, 40, 13, { width: 81 });
	text(pen, "233 ways to dress Pi Roam", 12, 49.5, 4.4, { color: "#55555e", spacing: 0.1 });
	// The sidebar, the tabs, a message, code, a button, the message box, the status bar.
	const blocks = [
		[12, 62, 24, 66],
		[37, 62, 56, 7],
		[59, 74, 34, 9],
		[37, 88, 56, 17],
		[37, 109, 20, 6],
		[37, 119, 56, 9],
		[12, 129, 81, 4],
	] as const;
	for (const [at, [x, y, w, h]] of blocks.entries()) swatch(pen, colors[at % colors.length]!, x, y, w, h);
	return canvas;
}
