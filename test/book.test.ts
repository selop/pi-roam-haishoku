import assert from "node:assert/strict";
import { it } from "node:test";
import { Texture } from "three";
import { contrast, hex } from "../color.ts";
import { COLORS, PATTERNS } from "../data.ts";
import { cutTo, polygonOf, uncovered } from "../flood.ts";
import { COLUMNS, curveOf, LEAF, THICK } from "../leaf.ts";
import { chipAt, chipsOf, hintOf, PAGE, spotOf } from "../pages.ts";
import { Print } from "../paper.ts";
import { drawPreview } from "../preview.ts";
import { PLACED } from "../scene/places.ts";
import PLAIN from "../scene/plain.ts";
import ULTIMATE from "../scene/ultimate.ts";
import { SCENES, sceneOf } from "../scenes.ts";
import { OPENINGS, openingOf, SECTIONS, sectionAt } from "../sections.ts";
import { homesOf, lookOf, type Scheme } from "../theme.ts";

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
	const shown = OPENINGS.flatMap((opening) => (opening.kind === "patterns" ? opening.patterns : []));
	assert.deepEqual(
		shown.toSorted((one, other) => one - other),
		PATTERNS.map((_, at) => at + 1),
	);
	assert.deepEqual(
		shown.slice(0, 72),
		Array.from({ length: 72 }, (_, at) => at + 1),
	);
	for (const [at, { key, patterns }] of SECTIONS.entries()) {
		const openings = patterns.map(openingOf);
		for (const opening of openings) assert.equal(sectionAt(opening), at, key);
		assert.equal(Math.max(...openings) - openings[0]! + 1, Math.ceil(patterns.length / 2), `${key}: one single page`);
	}
	assert.equal(openingOf(0), 1, "nothing worn: January");
	assert.equal(openingOf(999), 1, "a pattern the book doesn't have");
});

it("has every pattern on one page, where a press wears it", () => {
	const spots = OPENINGS.flatMap((_, at) => [spotOf(at, "left"), spotOf(at, "right")]).filter(
		(spot) => spot !== undefined,
	);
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
				drawPreview(pen, sceneOf(pattern, hexes(pattern).length), look, hexes(pattern), scheme, 0, 0, 88);
	assert.deepEqual(
		[...used].filter((color) => !/^#[0-9a-f]{6}$/.test(String(color))),
		[],
	);
});

it("shows richer pages for more colours, and never the same one twice in an opening", () => {
	const scenes = PATTERNS.map((colors, at) => sceneOf(at + 1, colors.length));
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
	for (const opening of OPENINGS)
		if (opening.kind === "patterns") {
			const shown = opening.patterns.map((pattern) => scenes[pattern - 1]);
			assert.equal(new Set(shown).size, shown.length, String(opening.patterns));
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
	const words = [
		"--semantic-color-text-primary",
		"--semantic-color-text-secondary",
		"--semantic-color-text-link",
		"--semantic-color-icon-primary",
		"--semantic-color-icon-secondary",
		"--semantic-color-text-negative",
		"--semantic-color-text-positive",
		"--semantic-color-text-warning",
		"--semantic-color-text-code-keyword",
		"--semantic-color-text-code-string",
		"--semantic-color-text-code-function",
		"--semantic-color-text-code-type",
		"--semantic-color-text-code-number",
		"--u-amber",
		"--u-news",
	];
	const grounds = [
		"--semantic-color-background-canvas",
		"--semantic-color-background-surface",
		"--semantic-color-background-fill-secondary",
		"--semantic-color-background-fill-secondary-hover",
	];
	const fills = [
		"primary",
		"primary-hover",
		"primary-active",
		"primary-negative",
		"primary-positive",
		"primary-neutral",
		"selected",
	];
	const poor: string[] = [];
	for (let pattern = 1; pattern <= PATTERNS.length; pattern++)
		for (const scheme of ["light", "dark"] as const satisfies readonly Scheme[]) {
			const { page, sidebar, parts } = lookOf(hexes(pattern), scheme);
			assert.equal(parts.length, Math.min(5, hexes(pattern).length - 2), "a part for each colour more");
			for (const [place, values] of [
				["page", page] as const,
				["sidebar", sidebar.values] as const,
				...parts.map(([part, { values }]) => [part, values] as const),
			]) {
				const check = (word: string, ground: string) => {
					const reads = contrast(values[word]!, values[ground]!);
					if (!(reads >= 4.5))
						poor.push(`${pattern} ${scheme} ${place}: ${word} on ${ground} ${reads.toFixed(2)}`);
				};
				for (const word of words) for (const ground of grounds) check(word, ground);
				for (const fill of fills)
					check("--semantic-color-text-on-primary-fill", `--semantic-color-background-fill-${fill}`);
			}
		}
	assert.deepEqual(poor.slice(0, 20), [], `${poor.length} too faint`);
});

it("reads in every hue a project of Ultimate's can have", () => {
	const poor: string[] = [];
	for (let pattern = 1; pattern <= PATTERNS.length; pattern++)
		for (const scheme of ["light", "dark"] as const satisfies readonly Scheme[]) {
			const { values, projects } = lookOf(hexes(pattern), scheme).sidebar;
			for (const [which, { name, tile }] of Object.entries(projects))
				for (let h = 0; h < 360; h += 10) {
					const check = (what: string, color: string, ground: string) => {
						const reads = contrast(color, values[ground]!);
						if (!(reads >= 4.5))
							poor.push(`${pattern} ${scheme} ${which} ${what} hue ${h} on ${ground} ${reads}`);
					};
					check("name", hex({ ...name, h }), "--u-sidebar");
					check("name", hex({ ...name, h }), "--u-accent");
					check("tile", hex({ ...tile, h }), "--u-sidebar");
				}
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
		const homes = homesOf(hexes(pattern));
		assert.equal(homes.length, hexes(pattern).length);
		// One pattern has a colour more than there are parts: it goes over the page, too.
		assert.equal(new Set(homes).size, Math.min(7, homes.length), `${pattern}: ${homes}`);
		assert.ok(homes.includes("page") && homes.includes("sidebar"), String(pattern));
		const dressed = lookOf(hexes(pattern), "light").parts.map(([part]) => part);
		assert.deepEqual(new Set(homes), new Set(["page", "sidebar", ...dressed]), String(pattern));
	}
});

it("prints each colour on its page as a chip that is pressed with it", () => {
	for (const [at] of OPENINGS.entries())
		for (const side of ["left", "right"] as const) {
			const spot = spotOf(at, side);
			if (spot === undefined) continue;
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
		for (const [at] of OPENINGS.entries())
			for (const side of ["left", "right"] as const) {
				const spot = spotOf(at, side);
				if (spot === undefined) continue;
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
