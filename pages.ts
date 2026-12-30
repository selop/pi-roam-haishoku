// The booklet's pages, drawn onto canvases in millimetres as the book sets them: a month's pattern as one tall stack with
// the names beside it, an applied one as a row with the names below, two to a page.

import { COLORS, type Color, PATTERNS } from "./data.ts";
import { drawMotif } from "./motifs.ts";
import { OPENINGS, type Opening, SECTIONS } from "./sections.ts";

/** A page's size in mm. */
export const PAGE = { width: 105, height: 148 } as const;

/** Where a page shows a pattern, in mm from its upper left: a press there wears it. */
export type Spot = {
	readonly pattern: number;
	readonly x: number;
	readonly y: number;
	readonly w: number;
	readonly h: number;
};

export type Side = "left" | "right";

type Pen = CanvasRenderingContext2D;

const PAPER = "#ffffff";
const INK = "#26262a";
const FAINT = "#7d7d86";
const JA = '"Hiragino Sans", "Yu Gothic", "Noto Sans JP", "Noto Sans CJK JP", sans-serif';
const EN = 'Optima, Candara, "Gill Sans", "Noto Sans", sans-serif';

/** What the cover wears while the page wears nothing. */
const PLAIN = ["#c65f10", "#f9b900", "#008c86", "#c9b896", "#006c92"];

export const colorsOf = (pattern: number): readonly Color[] =>
	(PATTERNS[pattern - 1] ?? []).map((color) => COLORS[color]!);

export const hexesOf = (pattern: number): readonly string[] => colorsOf(pattern).map(([hex]) => hex);

/** The patterns page `side` of `opening` shows, and where. */
export function spotsOf(opening: number, side: Side): readonly Spot[] {
	const shown = OPENINGS[opening];
	if (shown?.kind !== "patterns") return [];
	if (shown.section.month) {
		const pattern = shown.patterns[side === "left" ? 0 : 1];
		return pattern === undefined ? [] : [{ pattern, x: 7, y: 13, w: 91, h: 112 }];
	}
	return shown.patterns.map((pattern, at) =>
		side === "right" ? { pattern, x: 7, y: 13 + at * 62, w: 91, h: 54 } : { pattern, ...MOTIFS[at]!, w: 58, h: 58 },
	);
}

/** Where the two things of an applied opening stand on its left page. */
const MOTIFS = [
	{ x: 38, y: 13 },
	{ x: 12, y: 76 },
] as const;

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

/** `words` joined by `, ` over as many lines as they need in `width`; answers where the next line would stand. */
function lines(
	pen: Pen,
	words: readonly string[],
	x: number,
	y: number,
	size: number,
	width: number,
	font: string,
): number {
	pen.font = `400 ${size}px ${font}`;
	pen.letterSpacing = "0px";
	let line = "";
	let at = y;
	for (const [index, word] of words.entries()) {
		const next = `${line}${word}${index < words.length - 1 ? ", " : ""}`;
		if (line !== "" && pen.measureText(next).width > width) {
			text(pen, line, x, at, size, { font });
			at += size * 1.55;
			line = `${word}${index < words.length - 1 ? ", " : ""}`;
		} else line = next;
	}
	text(pen, line, x, at, size, { font });
	return at + size * 1.55;
}

function swatch(pen: Pen, hex: string, x: number, y: number, w: number, h: number) {
	pen.fillStyle = hex;
	pen.fillRect(x, y, w + 0.05, h + 0.05);
	// White is the paper: the book draws its edge.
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

function drawPatterns(
	pen: Pen,
	opening: number,
	shown: Extract<Opening, { kind: "patterns" }>,
	side: Side,
	worn: number,
) {
	const { section } = shown;
	if (side === "left") {
		// The thumb index: a little flag for each month and section so far, the one shown the longest.
		const here = SECTIONS.indexOf(section);
		for (const [at, { tab }] of SECTIONS.entries()) {
			if (at > here) break;
			pen.fillStyle = tab;
			pen.fillRect(at * 0.55, 5.4 + (at % 2) * 0.35, at === here ? 6.5 : 0.55, 3);
		}
		text(pen, section.ja, here * 0.55 + 8, 8.1, 3.3, { font: JA });
	} else text(pen, section.en, PAGE.width - 7, 8.1, 3.1, { align: "right", spacing: 0.35, color: "#55555e" });
	pen.fillStyle = "#b4b4bd";
	pen.fillRect(6.6, 13, 0.12, 113);

	for (const spot of spotsOf(opening, side)) {
		const colors = colorsOf(spot.pattern);
		const number = String(spot.pattern).padStart(3, "0");
		if (section.month) {
			text(pen, number, 8, 15.6, 2.7, { color: "#55555e" });
			const height = 110 / colors.length;
			for (const [at, [hex, name, kana, english]] of colors.entries()) {
				const y = 13 + at * height;
				swatch(pen, hex, 16, y, 38, height);
				text(pen, name, 58, y + 3.4, 3.3, { font: JA, width: 40 });
				text(pen, `《${kana}》`, 57, y + 6.5, 2, { font: JA, width: 41, color: "#55555e" });
				text(pen, english, 58, y + 9.5, 2.2, { width: 40, color: FAINT });
			}
			if (spot.pattern === worn) seal(pen, 92, 119);
		} else if (side === "right") {
			text(pen, number, 8, spot.y + 2.6, 2.7, { color: "#55555e" });
			const width = Math.min(14, 80 / colors.length);
			for (const [at, [hex]] of colors.entries()) swatch(pen, hex, 16 + at * width, spot.y, width, 24);
			const y = lines(
				pen,
				colors.map(([, name, kana]) => `${name}《${kana}》`),
				16,
				spot.y + 29,
				2.4,
				78,
				JA,
			);
			lines(
				pen,
				colors.map(([, , , english]) => english),
				16,
				y + 0.6,
				2.2,
				78,
				EN,
			);
			if (spot.pattern === worn) seal(pen, 94, spot.y + 3.6);
		} else {
			pen.save();
			pen.translate(spot.x, spot.y);
			pen.scale(spot.w / 64, spot.h / 64);
			drawMotif(
				pen,
				section,
				spot.pattern,
				colors.map(([hex]) => hex),
			);
			pen.restore();
			const first = spot.pattern === shown.patterns[0];
			text(pen, number, first ? 34 : 74, first ? 19 : 128, 2.7, {
				align: first ? "right" : "left",
				color: "#55555e",
			});
		}
	}
	text(pen, String((opening + 14) * 2 + (side === "right" ? 1 : 0)), side === "left" ? 7 : PAGE.width - 7, 141, 2.2, {
		align: side === "left" ? "left" : "right",
		color: FAINT,
	});
}

function drawTitle(pen: Pen) {
	text(pen, "配色事典", PAGE.width / 2, 58, 9, { font: JA, align: "center", spacing: 1.6 });
	text(pen, "応用編", PAGE.width / 2, 69, 6, { font: JA, align: "center", spacing: 1.6 });
	text(pen, "A Dictionary of Color Combinations", PAGE.width / 2, 82, 3.4, { align: "center", spacing: 0.2 });
	text(pen, "vol. 2", PAGE.width / 2, 87.5, 3.4, { align: "center", spacing: 0.2 });
	text(pen, "after 和田三造  Sanzo Wada", PAGE.width / 2, 126, 2.8, { font: JA, align: "center", color: "#55555e" });
}

function drawEnd(pen: Pen) {
	const words = [
		"Two hundred and thirty-three patterns,",
		"after Sanzo Wada, 1935 to 1938.",
		"",
		"Colours and names as Shikifu Codex",
		"transcribed them from the printed book",
		"(Seigensha, Kyoto 2020).",
		"",
		"The drawings beside them are not the book's.",
	];
	for (const [at, line] of words.entries()) text(pen, line, 16, 78 + at * 5, 2.8, { color: "#55555e" });
}

function drawSide(pen: Pen, opening: number, side: Side, worn: number) {
	const shown = OPENINGS[opening];
	if (shown?.kind === "patterns") drawPatterns(pen, opening, shown, side, worn);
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

/** Page `side` of `opening` at `scale` pixels to the millimetre, with a seal on `worn`. */
export function drawPage(opening: number, side: Side, worn: number, scale: number): HTMLCanvasElement {
	const { canvas, pen } = sheet(scale);
	// The paper is thin: the other side of the leaf shows through, faintly and mirrored.
	pen.save();
	pen.globalAlpha = 0.05;
	pen.translate(PAGE.width, 0);
	pen.scale(-1, 1);
	drawSide(pen, side === "right" ? opening + 1 : opening - 1, side === "right" ? "left" : "right", 0);
	pen.restore();
	drawSide(pen, opening, side, worn);
	return canvas;
}

/** The front cover: blocks of colour with the book's name, in the colours the page wears. */
export function drawCover(worn: number, scale: number): HTMLCanvasElement {
	const { canvas, pen } = sheet(scale);
	const own = hexesOf(worn);
	const colors = own.length === 0 ? PLAIN : own;
	const at = (index: number) => colors[index % colors.length]!;
	pen.fillStyle = "#f4f3f1";
	pen.fillRect(0, 0, PAGE.width, PAGE.height);
	const blocks = [
		[8, 18, 71, 49],
		[80, 18, 17, 76],
		[8, 68, 39, 54],
		[48, 68, 31, 26],
		[48, 95, 49, 27],
	] as const;
	for (const [index, [x, y, w, h]] of blocks.entries()) swatch(pen, at(index), x, y, w, h);
	const on = (index: number) => (lightness(at(index)) > 0.6 ? INK : "#ffffff");
	text(pen, "配色事典", 10, 53, 15, { font: JA, color: on(0), weight: 500, width: 66 });
	text(pen, "応用編", 10, 64, 9, { font: JA, color: on(0), weight: 500 });
	text(pen, "A Dictionary of", 50.5, 102, 4.2, { color: on(4), spacing: 0.25 });
	text(pen, "Color Combinations", 50.5, 108.6, 4.2, { color: on(4), spacing: 0.25, width: 44 });
	text(pen, "vol. 2", 50.5, 115.2, 4.2, { color: on(4), spacing: 0.25 });
	return canvas;
}

/** How light `#rrggbb` looks, 0 to 1, near enough to choose an ink on the cover. */
function lightness(hex: string): number {
	const [r, g, b] = [1, 3, 5].map((from) => Number.parseInt(hex.slice(from, from + 2), 16) / 255);
	return 0.3 * r! + 0.59 * g! + 0.11 * b!;
}
