import assert from "node:assert/strict";
import { it } from "node:test";
import { Texture } from "three";
import { COLUMNS, curveOf, LEAF, THICK } from "../booklet/leaf.ts";
import { chipAt, chipsOf, hintOf, PAGE, type Spot, spotOf } from "../booklet/pages.ts";
import { Print } from "../booklet/paper.ts";
import { drawPreview } from "../booklet/preview.ts";
import { EMPTY, isPrinted, Layout, SECTIONS } from "../booklet/sections.ts";
import { COLORS, PATTERNS } from "../patterns/data.ts";
import { bookOutfit } from "../patterns/outfits.ts";
import { lookOf } from "../patterns/theme.ts";
import { PLACED } from "../scenes/places.ts";
import PLAIN from "../scenes/plain.ts";
import { SCENES } from "../scenes/scenes.ts";
import ULTIMATE from "../scenes/ultimate.ts";
import { cutTo, polygonOf, uncovered } from "../wearing/flood.ts";
import { faintIn } from "./reads.ts";

/** The book without any pattern of one's own. */
const BOOK = new Layout([]);
const PAGES = PATTERNS.map((_, at) => BOOK.pageOf(at + 1)!);

const hexes = (pattern: number) => PATTERNS[pattern - 1]!.map((color) => COLORS[color]![0]);

it("has the patterns the publisher's pictures of the book show", () => {
	const printed: Readonly<Record<number, string>> = {
		11: "Indian Lake, Fawn, Red, Spinel Red, Spectrum Red, Aconite Violet",
		46: "Pale Ecru-Drab, Pale King's Blue, Grape Green, Pale Methy Blue, Violet Ultramarine",
		76: "Cobalt Green, Apricot Orange, Red, Black, Olympic Blue",
		86: "Helvetia Blue, Ecru, Glaucous Green, Dull Citrine",
		124: "Calamine Blue, Yellow Green, Pomegranite Purple, Black",
		150: "Vandar Poel's Blue, Coral Red, Seashell Pink, Calamine Blue, Sepia",
	};
	for (const [number, names] of Object.entries(printed))
		assert.equal(PATTERNS[Number(number) - 1]!.map((color) => COLORS[color]![3]).join(", "), names, number);
	assert.equal(PATTERNS.length, 233);
});

it("shows every pattern once, the months in order and each time of day together", () => {
	const shown = BOOK.openings.flatMap((_, at) => BOOK.pagesOf(at).map(({ pattern }) => pattern)).filter(isPrinted);
	assert.deepEqual(
		shown.toSorted((one, other) => one - other),
		PATTERNS.map((_, at) => at + 1),
	);
	assert.deepEqual(
		shown.slice(0, 72),
		Array.from({ length: 72 }, (_, at) => at + 1),
	);
	for (const [at, { key, patterns }] of SECTIONS.entries()) {
		const openings = patterns.map((pattern) => BOOK.openingOf(pattern));
		for (const opening of openings) assert.equal(BOOK.sectionAt(opening), at, key);
		assert.equal(Math.max(...openings) - openings[0]! + 1, Math.ceil(patterns.length / 2), `${key}: one single page`);
	}
	assert.equal(BOOK.openingOf(0), 1, "nothing worn: January");
	assert.equal(BOOK.openingOf(999), 1, "a pattern the book doesn't have");
});

it("has every pattern on one page, where a press wears it", () => {
	const spots = BOOK.openings
		.flatMap((_, at) => [spotOf(BOOK, at, "left"), spotOf(BOOK, at, "right")])
		.filter((spot) => spot !== undefined && isPrinted(spot.pattern)) as Spot[];
	assert.deepEqual(
		spots.map(({ pattern }) => pattern).toSorted((one, other) => one - other),
		PATTERNS.map((_, at) => at + 1),
	);
	for (const { x, y, w, h } of spots)
		assert.ok(x > 0 && y > 0 && x + w < PAGE.width && y + h < PAGE.height, "with paper around it to turn");
});

it("draws a preview in colours the theme has, for every pattern", () => {
	// A canvas takes no notice of a colour it can't read: it would go on in the one before.
	const used = new Set<unknown>();
	const pen = new Proxy(
		{},
		{
			get: () => () => {},
			set: (_, name, value) => {
				if (name === "fillStyle") used.add(value);
				return true;
			},
		},
	) as CanvasRenderingContext2D;
	for (let pattern = 1; pattern <= PATTERNS.length; pattern++)
		for (const scheme of ["light", "dark"] as const)
			for (const look of ["plain", "ultimate"] as const)
				drawPreview(pen, PAGES[pattern - 1]!.scene, look, bookOutfit(pattern)!, scheme, 0, 0, 88);
	assert.deepEqual(
		[...used].filter((color) => !/^#[0-9a-f]{6}$/.test(String(color))),
		[],
	);
});

it("shows richer pages for more colours, and never the same one twice in an opening", () => {
	const scenes = PAGES.map(({ scene }) => scene);
	assert.deepEqual(
		[2, 3, 4, 5, 6, 7].map((count) => new Set(scenes.filter((_, at) => PATTERNS[at]!.length === count))),
		[
			["start", "chat"],
			["start", "chat"],
			["beside", "below"],
			["bench", "stack"],
			["studio", "wall"],
			["studio", "wall"],
		].map((names) => new Set(names)),
	);
	for (const at of BOOK.openings.keys()) {
		const shown = BOOK.pagesOf(at).map(({ scene }) => scene);
		assert.equal(new Set(shown).size, shown.length, `opening ${at}`);
	}
});

it("shows scenes that lead nowhere and have the parts a pattern dresses", () => {
	for (const [look, parts] of [
		[PLAIN, ["data-coding-sidebar"]],
		[ULTIMATE, ["data-coding-sidebar", "data-ultimate-bar", "data-ultimate-rail"]],
	] as const) {
		assert.deepEqual(Object.keys(look.pages), Object.keys(SCENES));
		for (const [scene, markup] of Object.entries(look.pages)) {
			assert.doesNotMatch(markup, /href=|https?:\/\/(?!www\.w3\.org)|[0-9a-f]{8}-[0-9a-f]{4}-|\/(tmp|Users|home)\//);
			for (const part of [...parts, ">SWATCH<"]) assert.ok(markup.includes(part), `${scene}: ${part}`);
			const panes = ["pi.vcs", "pi.terminals", "pi.files"].filter((pane) => markup.includes(`side:${pane}`));
			assert.equal(panes.length, { start: 0, chat: 0, beside: 1, below: 1, bench: 2, stack: 2 }[scene] ?? 3, scene);
		}
	}
});

it("reads in every pattern, light and dark, on every part of the page", () => {
	const poor: string[] = [];
	for (let pattern = 1; pattern <= PATTERNS.length; pattern++)
		for (const scheme of ["light", "dark"] as const) {
			const outfit = bookOutfit(pattern)!;
			poor.push(...faintIn(outfit, scheme));
			assert.equal(
				lookOf(outfit, scheme).parts.length,
				Math.min(5, outfit.colors.length - 2),
				"a part for each colour more",
			);
		}
	assert.deepEqual(poor.slice(0, 20), [], `${poor.length} too faint`);
});

it("turns a leaf from its stack over to the other one, without stretching it", () => {
	const lies = curveOf(0, THICK * 0.7, THICK * 0.3);
	const over = curveOf(1, THICK * 0.7, THICK * 0.3);
	assert.ok(lies.x[COLUMNS]! > LEAF.width * 0.85 && Math.abs(lies.z[COLUMNS]! - THICK * 0.7) < 0.02);
	assert.ok(over.x[COLUMNS]! < -LEAF.width * 0.85 && Math.abs(over.z[COLUMNS]! - THICK * 0.3) < 0.02);
	for (const turned of [0, 0.3, 0.6, 1]) {
		const { x, z } = curveOf(turned, 1, 0.5);
		let long = 0;
		for (let at = 0; at < COLUMNS; at++) long += Math.hypot(x[at + 1]! - x[at]!, z[at + 1]! - z[at]!);
		assert.ok(Math.abs(long - LEAF.width) < 0.01, `at ${turned}: ${long}`);
		assert.ok(Math.min(...z) >= -0.001, "never through the table");
	}
});

it("sends each colour to a part of its own, and the strongest over the page", () => {
	for (let pattern = 1; pattern <= PATTERNS.length; pattern++) {
		const homes = bookOutfit(pattern)!.homes;
		assert.equal(homes.length, hexes(pattern).length);
		// One pattern has a colour more than there are parts: it goes over the page, too.
		assert.equal(new Set(homes).size, Math.min(7, homes.length), `${pattern}: ${homes}`);
		assert.ok(homes.includes("page") && homes.includes("sidebar"), String(pattern));
		const dressed = lookOf(bookOutfit(pattern)!, "light").parts.map(([part]) => part);
		assert.deepEqual(new Set(homes), new Set(["page", "sidebar", ...dressed]), String(pattern));
	}
});

it("prints each colour on its page as a chip that is pressed with it", () => {
	for (const [at] of BOOK.openings.entries())
		for (const side of ["left", "right"] as const) {
			const spot = spotOf(BOOK, at, side);
			if (spot?.outfit === undefined) continue;
			const chips = chipsOf(spot);
			assert.equal(chips.length, hexes(spot.pattern).length);
			for (const [index, { x, y, w, h }] of chips.entries()) {
				assert.ok(w > 5 && x >= spot.x && x + w <= spot.x + spot.w && y + h <= spot.y + spot.h);
				if (index > 0) assert.ok(x > chips[index - 1]!.x + chips[index - 1]!.w, "beside each other");
			}
		}
});

it("uncovers a part of the page by its own drops only", () => {
	/** How often `path` winds around a point: a clip shows where it isn't 0. */
	const winds = (path: string, px: number, py: number) => {
		let count = 0;
		for (const polygon of path.split("M").slice(1)) {
			const points = polygon
				.replace("Z", "")
				.split("L")
				.map((point) => point.split(" ").map(Number) as [number, number]);
			for (const [at, [x, y]] of points.entries()) {
				const [nx, ny] = points[(at + 1) % points.length]!;
				if (y <= py === ny <= py) continue;
				if (x + ((py - y) / (ny - y)) * (nx - x) > px) count += ny > y ? 1 : -1;
			}
		}
		return count;
	};
	const box = { x: 100, y: 100, w: 80, h: 60 };
	const page = [
		{ at: { x: 60, y: 130 }, r: 90 },
		{ at: { x: 260, y: 120 }, r: 110 },
	];
	const own = { at: { x: 170, y: 150 }, r: 30 };
	const inside = ({ at, r }: typeof own, x: number, y: number) => Math.hypot(at.x - x, at.y - y) < r * 0.99;
	const outside = ({ at, r }: typeof own, x: number, y: number) => Math.hypot(at.x - x, at.y - y) > r * 1.01;
	const before = uncovered(page, [{ box, circles: [] }]);
	const after = uncovered(page, [{ box, circles: [own] }]);
	for (let x = 3.3; x < 400; x += 7)
		for (let y = 3.3; y < 300; y += 7) {
			const boxed = x > box.x && x < box.x + box.w && y > box.y && y < box.y + box.h;
			if (boxed) {
				assert.equal(winds(before, x, y), 0, `${x} ${y} waits for its own`);
				if (inside(own, x, y)) assert.equal(winds(after, x, y), 1, `${x} ${y}`);
				if (outside(own, x, y)) assert.equal(winds(after, x, y), 0, `${x} ${y}`);
			} else if (page.some((circle) => inside(circle, x, y))) assert.ok(winds(after, x, y) > 0, `${x} ${y}`);
			else if (page.every((circle) => outside(circle, x, y))) assert.equal(winds(after, x, y), 0, `${x} ${y}`);
		}
	assert.deepEqual(cutTo(polygonOf({ at: { x: 0, y: 0 }, r: 20 }), box), [], "nothing of what lies beside it");
	assert.equal(uncovered([], []), "");
});

it("knows on every preview what each colour dresses", () => {
	for (const [look, scenes] of [
		["plain", PLAIN],
		["ultimate", ULTIMATE],
	] as const) {
		assert.deepEqual(Object.keys(PLACED[look]), Object.keys(scenes.pages));
		for (const [at] of BOOK.openings.entries())
			for (const side of ["left", "right"] as const) {
				const spot = spotOf(BOOK, at, side);
				if (spot?.outfit === undefined) continue;
				for (const [index, chip] of chipsOf(spot).entries()) {
					const name: string = `${look} ${spot.pattern}, colour ${index}`;
					assert.equal(chipAt(spot, chip.x + chip.w / 2, chip.y + chip.h / 2), index, name);
					const hint = hintOf(spot, index, look);
					assert.equal(hint?.color, hexes(spot.pattern)[index], name);
					for (const { box } of [...hint!.areas, ...hint!.holes]) {
						assert.ok(box.w > 1 && box.h > 1, name);
						assert.ok(box.x >= spot.x - 0.01 && box.x + box.w <= spot.x + spot.w + 0.02, name);
						assert.ok(box.y >= spot.y - 0.01 && box.y + box.h <= chip.y, `${name}: not over the colours`);
					}
				}
				assert.equal(chipAt(spot, spot.x + 1, spot.y + 1), undefined, "the preview is none");
			}
	}
});

it("keeps a page's old print until the new one has come up, and no longer", () => {
	const gone: string[] = [];
	const texture = (name: string) => {
		const made = new Texture();
		made.addEventListener("dispose", () => gone.push(name));
		return made;
	};
	const print = new Print(1, "left", 11, "shapes", texture("shapes"));
	assert.equal(print.move(16, false), false, "a first print is there at once");
	print.renew("picture", texture("picture"), false);
	assert.equal(print.came, 0);
	let frames = 0;
	for (let before = 0; print.move(16, false); before = print.came, frames++) {
		assert.ok(print.came > before);
		assert.deepEqual(gone, []);
	}
	assert.ok(frames * 16 >= 250 && frames * 16 <= 450, `${frames} frames`);
	assert.deepEqual([gone, print.came, print.before], [["shapes"], 1, undefined]);
	// Closed midway, both are let go of.
	print.renew("sealed", texture("sealed"), false);
	print.move(16, false);
	print.dispose();
	assert.deepEqual(gone.toSorted(), ["picture", "sealed", "shapes"]);
});

it("stays open on a pattern of one's own when an earlier one goes", () => {
	const own = ["A", "B", "C"].map((_, at) => ({
		pattern: 1_800_000_000_000 + at,
		colors: ["#000000", "#808080", "#ffffff"],
		like: 0,
	}));
	const before = new Layout(own);
	const after = new Layout(own.slice(1));
	assert.equal(after.last, before.last);
	const open = before.openingOf(own[2]!.pattern);
	assert.equal(after.openingAfter(before, open), after.openingOf(own[2]!.pattern));
	assert.notEqual(after.openingAfter(before, open), open);
});

it("has one's own patterns behind the others, and always an empty page for one more", () => {
	const own = (count: number) =>
		new Layout(
			Array.from({ length: count }, (_, at) => ({
				pattern: 1_800_000_000_000 + at,
				colors: ["#000000", "#000000", "#000000"],
				like: 0,
			})),
		);
	for (let count = 0; count < 6; count++) {
		const book = own(count);
		const custom = book.sections.length - 1;
		const first = book.openingOf(count === 0 ? EMPTY : 1_800_000_000_000);
		assert.equal(first, BOOK.openingOf(EMPTY), "nothing before them moves");
		const pages = book.openings.flatMap((_, at) => (book.sectionAt(at) === custom ? book.pagesOf(at) : []));
		assert.deepEqual(
			pages.map(({ label }) => label),
			[..."ABCDEF".slice(0, count), ""],
		);
		assert.equal(pages.at(-1)!.pattern, EMPTY);
		assert.equal(book.openings.at(-1)!.kind, "end");
		// One comes, or goes: the book stays where it is open.
		for (const after of [own(count + 1), own(Math.max(0, count - 1))]) {
			assert.equal(after.openingAfter(book, 7), 7);
			assert.equal(after.openingAfter(book, book.last), after.last);
			const there = after.openingAfter(book, book.last - 1);
			assert.ok(after.sectionAt(there) === custom && after.pagesOf(there).length > 0);
		}
	}
});
