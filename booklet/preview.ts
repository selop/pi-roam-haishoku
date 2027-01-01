// A page of the booklet before its picture (picture.ts) is there, and on a leaf that only flies past: the same scene as
// plain shapes. They lie where the picture has them, so that nothing moves as it comes up in their place. Every colour is
// the one `lookOf` gives the page in that pattern, on the part that has it there.

import { lookOf, type Outfit, type Scheme } from "../patterns/theme.ts";
import { PLACED } from "../scenes/places.ts";
import { SCENES, type SceneName, TALL } from "../scenes/scenes.ts";

type Pen = CanvasRenderingContext2D;

/** The height of the tabs over each part, in the scene's own pixels as all that follows. */
const TABS = 36;
/** How dark a bar is that stands for a word, as its letters leave paper between them. */
const WORDS = 0.5;

/** The middle and the length of each word in the sidebar, and the middle of the row that is marked. */
const SIDEBAR = {
	plain: {
		rows: [20, 32, 52, 50, 92, 46, 125, 58, 156, 69, 188, 58, 221, 46, 252, 65, 292, 46],
		marked: 125,
	},
	ultimate: {
		rows: [18, 46, 60, 85, 127, 46, 161, 56, 178, 80, 212, 60, 240, 50, 271, 48, 309, 65, 351, 46],
		marked: 127,
	},
} as const;

/** Words in what is open beside a chat: how far in, how far down, how long. */
const LINES = {
	beside: [
		[34, 20, 30],
		[14, 51, 110],
		[20, 83, 120],
		[32, 122, 80],
		[62, 163, 50],
		...[170, 0, 150, 170, 160, 170, 160, 150].map((long, at) => [95, 241 + at * 22, long] as const),
	],
	terminals: [
		[22, 11, 50],
		[22, 27, 66],
		[12, 43, 60],
	],
	files: [190, 0, 160, 110, 110, 120, 14, 0, 120, 190, 200].map((long, at) => [33, 11 + at * 20, long] as const),
} as const;
/** Ultimate lists above the changes what isn't committed. */
const LISTED = 55;

const TEXT = "--semantic-color-text-primary";
const SOFT = "--semantic-color-text-secondary";
const LINK = "--semantic-color-text-link";
const GROUND = "--semantic-color-background-canvas";

/** Draws `scene` as it is in `look` at `x`, `y`, `width` wide, in `outfit`. */
export function drawPreview(
	pen: Pen,
	scene: SceneName,
	look: keyof typeof PLACED,
	outfit: Outfit,
	scheme: Scheme,
	x: number,
	y: number,
	width: number,
) {
	const { page, sidebar, parts } = lookOf(outfit, scheme);
	const { colors } = outfit;
	const dressed = new Map(parts.map(([part, { values }]) => [part, values]));
	const wide = SCENES[scene];
	const high = wide * TALL;
	const placed = PLACED[look][scene];
	pen.save();
	pen.translate(x, y);
	pen.scale(width / wide, width / wide);
	const box = (color: string, left: number, top: number, w: number, h: number, corner = 0) => {
		pen.fillStyle = color;
		pen.beginPath();
		pen.roundRect(left, top, w, h, corner);
		pen.fill();
	};
	/** A bar where a word is, around the line `middle`. */
	const word = (color: string, left: number, middle: number, w: number) => {
		const faint = pen.globalAlpha;
		pen.globalAlpha = faint * WORDS;
		box(color, left, middle - 4, w, 8, 1);
		pen.globalAlpha = faint;
	};
	const placesOf = (part: keyof typeof placed) =>
		(placed[part] ?? []).map(
			(place) => place.map((share) => share * wide) as [number, number, number, number, number],
		);

	box(page[GROUND]!, 0, 0, wide, high);
	const side = sidebar.values;
	for (const place of placesOf("sidebar")) box(side["--u-sidebar"]!, ...place);
	const edge = placesOf("sidebar")[0]![2];
	const { rows, marked } = SIDEBAR[look];
	// The start page is the project's own row.
	box(side["--u-accent"]!, 8, (scene === "start" && look === "plain" ? 92 : marked) - 16, edge - 21, 32, 3);
	for (let at = 0; at < rows.length; at += 2) word(side[SOFT]!, 50, rows[at]!, rows[at + 1]!);
	const share = placesOf("sidebar")[0]![3] / colors.length;
	for (const [at, color] of colors.entries()) box(color, edge - 5, at * share, 5, share + 0.5);

	const tabs = (left: number, top: number, w: number) => {
		box(page["--semantic-color-background-surface"]!, left, top, w, TABS);
		word(page[TEXT]!, left + 18, top + 18, 40);
	};
	const [write] = placesOf("write");
	const [said] = placesOf("messages");
	if (said === undefined) word(page[TEXT]!, (edge + wide) / 2 - 102, 220, 204);
	else {
		const [, top, , h] = said;
		const [left, , w] = write!;
		tabs(edge, 0, wide - edge);
		box(dressed.get("messages")?.[GROUND] ?? page["--semantic-color-background-fill-secondary"]!, ...said);
		// The answer: how it was found, words, and code where there is room.
		let line = top + h + (look === "plain" ? 84 : 55);
		word(page[SOFT]!, left, line - (look === "plain" ? 48 : 28), w * 0.6);
		for (let more = Math.round(800 / w); more > 0; more--, line += 24)
			word(page[more === 1 ? LINK : TEXT]!, left, line, w * (more === 1 ? 0.6 : 0.95));
		const room = Math.min(117, write![1] - 20 - line);
		if (room > 40) box(page["--semantic-color-background-fill-secondary"]!, left, line, w, room, 4);
	}
	box(dressed.get("write")?.[GROUND] ?? page["--u-card"]!, ...write!);

	for (const part of ["beside", "terminals", "files"] as const)
		for (const [left, top, w, h] of placesOf(part)) {
			// What has no colour of its own has that of what is open beside a chat.
			const values = dressed.get(part) ?? dressed.get("beside") ?? page;
			tabs(left, top - TABS, w);
			box(values[GROUND]!, left, top, w, h);
			const listed = part === "beside" && look === "ultimate" ? LISTED : 0;
			for (const [into, down, long] of LINES[part]) {
				if (down + listed > h - 30) break;
				if (long > 0) word(values[TEXT]!, left + into, top + down + listed, Math.min(long, w - into - 12));
			}
		}
	pen.restore();
}
