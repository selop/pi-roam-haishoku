import assert from "node:assert/strict";
import { it } from "node:test";
import { contrast, hex } from "../color.ts";
import { COLORS, PATTERNS } from "../data.ts";
import { COLUMNS, curveOf, LEAF, THICK } from "../leaf.ts";
import { PAGE, spotOf } from "../pages.ts";
import { drawPreview } from "../preview.ts";
import PLAIN from "../scene/plain.ts";
import ULTIMATE from "../scene/ultimate.ts";
import { SCENES, sceneOf } from "../scenes.ts";
import { OPENINGS, openingOf } from "../sections.ts";
import { lookOf, type Scheme } from "../theme.ts";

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

it("shows every pattern once, in order", () => {
	const shown = OPENINGS.flatMap((opening) => (opening.kind === "patterns" ? opening.patterns : []));
	assert.deepEqual(
		shown,
		PATTERNS.map((_, at) => at + 1),
	);
	assert.equal(openingOf(0), 1, "nothing worn: January");
	assert.equal(openingOf(999), 1, "a pattern the book doesn't have");
});

it("has every pattern on one page, where a press wears it", () => {
	const spots = OPENINGS.flatMap((_, at) => [spotOf(at, "left"), spotOf(at, "right")]).filter(
		(spot) => spot !== undefined,
	);
	assert.deepEqual(
		spots.map(({ pattern }) => pattern),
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
			drawPreview(pen, sceneOf(pattern, hexes(pattern).length), hexes(pattern), scheme, 0, 0, 88);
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
