// A small Pi Roam in a pattern: the sidebar, tabs, a chat with code, a link and buttons, the message box and the status
// bar, all of it made up. Every colour is the one `lookOf` gives the page in that pattern, on the part that has it there.

import { type Look, lookOf, type Scheme } from "./theme.ts";

type Pen = CanvasRenderingContext2D;

/** The window drawn, in its own pixels: narrow, so that its words are large on the page. Its height follows the room. */
const WIDTH = 460;
const SIDEBAR = 164;
const TABS = 30;
const STATUS = 22;
/** The pattern's band down the sidebar's edge. */
const BAND = 5;

const looks = new Map<string, Look>();

/** `lookOf`, once for a pattern: a riffle asks for many, and again on the way back. */
function known(colors: readonly string[], scheme: Scheme): Look {
	const key = `${scheme} ${colors.join()}`;
	const look = looks.get(key) ?? lookOf(colors, scheme);
	looks.set(key, look);
	return look;
}

/** What is said in code, by the token that colours it. */
const CODE: readonly (readonly (readonly [kind: string, words: string])[])[] = [
	[["code-comment", "// The dry beds first"]],
	[
		["code-keyword", "export function "],
		["code-function", "thirsty"],
		["code-punctuation", "("],
		["code-variable", "all"],
		["code-punctuation", ": "],
		["code-type", "Bed"],
		["code-punctuation", "[]) {"],
	],
	[
		["code-keyword", "  return "],
		["code-variable", "all"],
		["code-punctuation", "."],
		["code-function", "filter"],
		["code-punctuation", "("],
		["code-variable", "dry"],
		["code-punctuation", "("],
		["code-number", "3"],
		["code-punctuation", "));"],
	],
	[["code-punctuation", "}"]],
	[
		["code-keyword", "const "],
		["code-variable", "today "],
		["code-punctuation", "= "],
		["code-string", '"Tuesday"'],
		["code-punctuation", ";"],
	],
];

/** Draws the window at `x`, `y`, `width` wide and `height` high, dressed in `colors`. */
export function drawPreview(
	pen: Pen,
	colors: readonly string[],
	scheme: Scheme,
	x: number,
	y: number,
	width: number,
	height: number,
) {
	const { page, sidebar } = known(colors, scheme);
	const root = getComputedStyle(document.documentElement);
	const ui = root.getPropertyValue("--semantic-font-family-ui") || "sans-serif";
	const mono = root.getPropertyValue("--semantic-font-family-code") || "monospace";
	const scale = width / WIDTH;
	const high = height / scale;
	const foot = high - STATUS;

	/** What draws with the values of one ground, the page's or the sidebar's. */
	const on = (values: Look["page"]) => {
		const box = (token: string, left: number, top: number, w: number, h: number, round = 0, edge?: string) => {
			pen.beginPath();
			pen.roundRect(left, top, w, h, round);
			pen.fillStyle = values[token]!;
			pen.fill();
			if (edge === undefined) return;
			pen.strokeStyle = values[edge]!;
			pen.lineWidth = 1;
			pen.stroke();
		};
		/** Words from `left` on; answers where they end. */
		const say = (token: string, words: string, left: number, base: number, size = 12, weight = 400, font = ui) => {
			pen.font = `${weight} ${size}px ${font}`;
			pen.fillStyle = values[token]!;
			pen.fillText(words, left, base);
			return left + pen.measureText(words).width;
		};
		const line = (token: string, points: readonly (readonly [number, number])[], thick = 1.4) => {
			pen.beginPath();
			for (const [px, py] of points) pen.lineTo(px, py);
			pen.strokeStyle = values[token]!;
			pen.lineWidth = thick;
			pen.stroke();
		};
		const plus = (token: string, cx: number, cy: number) => {
			line(token, [
				[cx - 4, cy],
				[cx + 4, cy],
			]);
			line(token, [
				[cx, cy - 4],
				[cx, cy + 4],
			]);
		};
		return { box, say, line, plus };
	};

	pen.save();
	pen.translate(x, y);
	pen.scale(scale, scale);
	pen.beginPath();
	pen.roundRect(0, 0, WIDTH, high, 6);
	pen.clip();
	pen.textAlign = "left";
	pen.letterSpacing = "0px";

	const TEXT = "--semantic-color-text-primary";
	const SOFT = "--semantic-color-text-secondary";
	const LINK = "--semantic-color-text-link";
	const EDGE = "--semantic-color-border-secondary";
	const FILL = "--semantic-color-background-fill-primary";
	const LABEL = "--semantic-color-text-on-primary-fill";

	const side = on(sidebar.values);
	side.box("--u-sidebar", 0, 0, WIDTH, high);
	const badge = (count: string, right: number, top: number) => {
		side.box(LINK, right - 14, top, 14, 14, 3);
		side.say("--u-sidebar", count, right - 10, top + 10.5, 10, 600, mono);
	};
	const rule = (top: number) => side.box(EDGE, 0, top, SIDEBAR, 1);
	pen.beginPath();
	pen.arc(16, 14, 4, 0, Math.PI * 2);
	pen.strokeStyle = sidebar.values[SOFT]!;
	pen.lineWidth = 1.4;
	pen.stroke();
	side.line(SOFT, [
		[19, 17],
		[22.5, 20.5],
	]);
	side.say(SOFT, "Search", 32, 19);
	side.plus(SOFT, SIDEBAR - 20, 15);
	rule(TABS - 1);
	side.say(SOFT, "Projects", 12, 45, 10, 400, mono);
	rule(52);
	const project = (name: string, says: string, top: number, count?: string) => {
		side.box(LINK, 12, top + 13, 18, 18, 3);
		side.say("--u-sidebar", name[0]!, 17, top + 26, 11, 600);
		side.say(TEXT, name, 38, top + 19, 12, 600);
		side.say(SOFT, says, 38, top + 34, 9.5, 400, mono);
		if (count !== undefined) badge(count, SIDEBAR - 12, top + 8);
		rule(top + 44);
	};
	side.box("--u-accent", 0, 53, SIDEBAR, 44);
	project("Garden", "2 beds are dry", 53, "2");
	// Its branches, on a line down from its sign.
	side.line(
		EDGE,
		[
			[21, 98],
			[21, 156],
		],
		1.5,
	);
	const branch = (state: string, name: string, says: string, top: number) => {
		side.box("--semantic-color-background-fill-secondary", 14, top + 4, 14, 14, 3);
		side.box(state, 24, top + 14, 6, 6, 1.5);
		side.say(TEXT, name, 38, top + 11, 11);
		side.say(state, says, 38, top + 24, 9.5, 400, mono);
	};
	branch("--semantic-color-text-positive", "Rain barrel", "landed", 103);
	branch(LINK, "New path", "working", 136);
	rule(168);
	project("Kitchen", "Bread is rising", 169, "1");
	project("Night train", "Quiet", 214);
	rule(foot - 32);
	// Hide the sidebar, and the Inbox with what waits in it.
	side.box("--u-sidebar", 13, foot - 21, 12, 10, 1.5, "--semantic-color-icon-secondary");
	side.box("--semantic-color-icon-secondary", 16.5, foot - 21, 1, 10);
	side.box("--u-sidebar", SIDEBAR - 43, foot - 21, 12, 10, 1.5, "--semantic-color-icon-secondary");
	side.box("--semantic-color-icon-secondary", SIDEBAR - 43, foot - 15, 12, 1);
	badge("3", SIDEBAR - 12, foot - 23);

	side.box(EDGE, 0, foot, WIDTH, 1);
	side.say(TEXT, "1 agent", 12, foot + 14.5, 9.5, 400, mono);
	side.say(SOFT, "42 tok/s", 68, foot + 14.5, 9.5, 400, mono);
	side.say(SOFT, "$0.08", WIDTH - 41, foot + 14.5, 9.5, 400, mono);

	// The pattern as printed, whole.
	for (const [at, color] of colors.entries()) {
		pen.fillStyle = color;
		pen.fillRect(SIDEBAR - BAND, (foot * at) / colors.length, BAND, foot / colors.length + 0.5);
	}

	const main = on(page);
	main.box("--semantic-color-background-canvas", SIDEBAR, 0, WIDTH - SIDEBAR, foot);
	main.box("--semantic-color-background-surface", SIDEBAR, 0, WIDTH - SIDEBAR, TABS);
	main.box(EDGE, SIDEBAR, TABS - 1, WIDTH - SIDEBAR, 1);
	main.box("--semantic-color-background-canvas", SIDEBAR, 0, 78, TABS);
	main.box("--semantic-color-background-fill-selected", SIDEBAR, 0, 78, 2);
	main.box(EDGE, SIDEBAR + 78, 0, 1, TABS);
	main.say(TEXT, "Garden", SIDEBAR + 18, 19.5);
	main.say(SOFT, "New path", SIDEBAR + 94, 19.5);
	main.box(EDGE, SIDEBAR + 162, 0, 1, TABS);
	main.plus(TEXT, SIDEBAR + 178, 15);

	const left = SIDEBAR + 16;
	const room = WIDTH - SIDEBAR - 32;
	main.box("--semantic-color-background-fill-secondary", left + 52, 46, room - 52, 34, 4, EDGE);
	main.say(TEXT, "Which beds need water?", left + 64, 67.5, 13);

	main.say(SOFT, "› Worked · 2 reads · 4s", left, 103, 10, 400, mono);
	let end = main.say(TEXT, "Two of them: ", left, 126, 13);
	end = main.say(TEXT, "roses", end, 126, 13, 650);
	end = main.say(TEXT, " and ", end, 126, 13);
	main.say(TEXT, "mint", end, 126, 13, 650);
	end = main.say(TEXT, "See ", left, 148, 13);
	main.box("--semantic-color-background-fill-secondary", end, 136, 58, 17, 3);
	main.say("--semantic-color-text-code", "beds.ts", end + 7, 148.5, 11, 400, mono);
	end = main.say(TEXT, " and ", end + 58, 148, 13);
	const from = end;
	end = main.say(LINK, "the forecast", end, 148, 13);
	main.box(LINK, from, 150.5, end - from, 1);

	main.box("--u-terminal", left, 166, room, 96, 4, EDGE);
	for (const [row, parts] of CODE.entries()) {
		let at = left + 12;
		for (const [kind, words] of parts)
			at = main.say(`--semantic-color-text-${kind}`, words, at, 185 + row * 16.5, 10, 400, mono);
	}

	main.say(TEXT, "Shall I water both now?", left, 288, 13);
	main.box(FILL, left, 302, 92, 28, 4);
	main.say(LABEL, "Water them", left + 12, 320.5, 12, 550);
	main.box("--semantic-color-background-surface", left + 102, 302, 58, 28, 4, EDGE);
	main.say(TEXT, "Later", left + 116, 320.5, 12, 550);
	main.say("--semantic-color-text-positive", "✓ Rain barrel landed", left, 356, 10, 400, mono);
	main.say("--semantic-color-text-warning", "! Frost on Thursday", left, 374, 10, 400, mono);

	const write = foot - 98;
	main.box("--u-card", left, write, room, 66, 4, EDGE);
	main.box(LINK, left, write + 64.5, room, 2);
	main.say(SOFT, "Message Garden…", left + 12, write + 23, 13);
	main.plus(TEXT, left + 17, write + 48);
	main.line(LINK, [
		[left + room - 18, write + 54],
		[left + room - 18, write + 43],
	]);
	main.line(LINK, [
		[left + room - 23, write + 47.5],
		[left + room - 18, write + 42.5],
		[left + room - 13, write + 47.5],
	]);
	main.say(SOFT, "A model · low", left, foot - 12, 9.5, 400, mono);
	pen.restore();
}
