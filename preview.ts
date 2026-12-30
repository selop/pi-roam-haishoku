// A page of the booklet before its picture (picture.ts) is there, and on a leaf that only flies past: the same scene as
// plain shapes. Every colour is the one `lookOf` gives the page in that pattern, on the part that has it there.

import { SCENES, type SceneName, TALL } from "./scenes.ts";
import { lookOf, type Part, type Scheme } from "./theme.ts";

type Pen = CanvasRenderingContext2D;

/** A part of the room beside the sidebar, in shares of it: a chat, or what is open there. */
type Pane = readonly [part: Part | "chat", x: number, y: number, w: number, h: number];

const PANES: Readonly<Record<SceneName, readonly Pane[]>> = {
	start: [],
	chat: [["chat", 0, 0, 1, 1]],
	beside: [
		["chat", 0, 0, 0.42, 1],
		["beside", 0.42, 0, 0.58, 1],
	],
	below: [
		["chat", 0, 0, 1, 0.5],
		["beside", 0, 0.5, 1, 0.5],
	],
	bench: [
		["chat", 0, 0, 0.42, 0.66],
		["beside", 0.42, 0, 0.58, 1],
		["terminals", 0, 0.66, 0.42, 0.34],
	],
	stack: [
		["chat", 0, 0, 0.42, 1],
		["beside", 0.42, 0, 0.58, 0.6],
		["terminals", 0.42, 0.6, 0.58, 0.4],
	],
	studio: [
		["chat", 0, 0, 0.42, 0.72],
		["terminals", 0, 0.72, 0.42, 0.28],
		["beside", 0.42, 0, 0.58, 0.45],
		["files", 0.42, 0.45, 0.58, 0.55],
	],
	wall: [
		["chat", 0, 0, 0.42, 0.66],
		["files", 0.42, 0, 0.58, 0.36],
		["terminals", 0.42, 0.36, 0.58, 0.3],
		["beside", 0, 0.66, 1, 0.34],
	],
};

const SIDEBAR = 224;
/** The height of the tabs over each part. */
const TABS = 36;

const TEXT = "--semantic-color-text-primary";
const SOFT = "--semantic-color-text-secondary";
const LINK = "--semantic-color-text-link";
const GROUND = "--semantic-color-background-canvas";

/** Draws `scene` at `x`, `y`, `width` wide, in `colors`. */
export function drawPreview(
	pen: Pen,
	scene: SceneName,
	colors: readonly string[],
	scheme: Scheme,
	x: number,
	y: number,
	width: number,
) {
	const { page, sidebar, parts } = lookOf(colors, scheme);
	const dressed = new Map(parts.map(([part, { values }]) => [part, values]));
	const wide = SCENES[scene];
	const high = wide * TALL;
	pen.save();
	pen.translate(x, y);
	pen.scale(width / wide, width / wide);
	const box = (values: typeof page, token: string, left: number, top: number, w: number, h: number) => {
		pen.fillStyle = values[token]!;
		pen.fillRect(left, top, w, h);
	};
	const side = sidebar.values;
	box(side, "--u-sidebar", 0, 0, SIDEBAR, high);
	box(side, "--u-accent", 0, 82, SIDEBAR, 26);
	for (const [at, long] of [42, 60, 74, 96, 88, 70, 82].entries()) box(side, SOFT, 48, 14 + at * 26, long, 6);
	const share = high / colors.length;
	for (const [at, color] of colors.entries()) {
		pen.fillStyle = color;
		pen.fillRect(SIDEBAR - 5, at * share, 5, share + 0.5);
	}

	const room = wide - SIDEBAR;
	box(page, GROUND, SIDEBAR, 0, room, high);
	/** A message box, and lines of words. */
	const write = (left: number, top: number, w: number) =>
		box(dressed.get("write") ?? page, dressed.has("write") ? GROUND : "--u-card", left, top, w, 70);
	const words = (values: typeof page, left: number, top: number, w: number, lines: readonly number[]) => {
		for (const [at, line] of lines.entries())
			box(values, at % 4 === 3 ? LINK : TEXT, left, top + at * 22, w * line, 6);
	};
	if (scene === "start") {
		words(page, SIDEBAR + room * 0.3, high * 0.33, room, [0.4]);
		write(SIDEBAR + 16, high * 0.42, room - 32);
	}
	for (const [part, px, py, pw, ph] of PANES[scene]) {
		const [left, top, w, h] = [SIDEBAR + px * room, py * high, pw * room, ph * high];
		box(page, "--semantic-color-background-surface", left, top, w, TABS);
		box(page, TEXT, left + 14, top + 15, 44, 6);
		if (part === "chat") {
			const said = dressed.get("messages");
			box(
				said ?? page,
				said ? GROUND : "--semantic-color-background-fill-secondary",
				left + w * 0.4,
				top + 54,
				w * 0.6 - 14,
				44,
			);
			words(page, left + 14, top + 128, w - 28, [0.9, 0.6, 0.8, 0.3]);
			write(left + 14, top + h - 106, w - 28);
			continue;
		}
		// What has no colour of its own has that of what is open beside a chat.
		const values = dressed.get(part) ?? dressed.get("beside") ?? page;
		box(values, GROUND, left, top + TABS, w, h - TABS);
		words(values, left + 14, top + TABS + 18, w - 28, [0.5, 0.7, 0.8, 0.4, 0.65].slice(0, Math.floor(h / 60)));
	}
	pen.restore();
}
