// Whether words read on a look: every text and icon on every ground a part of the page has, as WCAG AA asks of them.

import { contrast, hex } from "../patterns/color.ts";
import { lookOf, type Outfit, type Scheme } from "../patterns/theme.ts";

const WORDS = [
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
const GROUNDS = [
	"--semantic-color-background-canvas",
	"--semantic-color-background-surface",
	"--semantic-color-background-fill-secondary",
	"--semantic-color-background-fill-secondary-hover",
];
const FILLS = [
	"primary",
	"primary-information",
	"primary-negative",
	"primary-positive",
	"primary-warning",
	"primary-neutral",
	"selected",
].flatMap((fill) => [fill, `${fill}-hover`, `${fill}-active`]);

/** What is too faint to read in `outfit`, a line each. */
export function faintIn(outfit: Outfit, scheme: Scheme): readonly string[] {
	const poor: string[] = [];
	const { page, sidebar, parts } = lookOf(outfit, scheme);
	const check = (place: string, what: string, color: string, ground: string) => {
		const reads = contrast(color, ground);
		// Also what is no number.
		if (!(reads >= 4.5)) poor.push(`${outfit.colors} ${scheme} ${place}: ${what} ${reads.toFixed(2)}`);
	};
	for (const [place, values] of [
		["page", page] as const,
		["sidebar", sidebar.values] as const,
		...parts.map(([part, { values }]) => [part, values] as const),
	]) {
		for (const word of WORDS)
			for (const ground of GROUNDS) check(place, `${word} on ${ground}`, values[word]!, values[ground]!);
		for (const fill of FILLS) {
			const ground = `--semantic-color-background-fill-${fill}`;
			check(place, ground, values["--semantic-color-text-on-primary-fill"]!, values[ground]!);
		}
	}
	// The names and tiles of Ultimate's projects, in every hue one can have.
	for (const [which, { name, tile }] of Object.entries(sidebar.projects))
		for (let h = 0; h < 360; h += 10)
			for (const [what, color, ground] of [
				["name", hex({ ...name, h }), "--u-sidebar"],
				["name", hex({ ...name, h }), "--u-accent"],
				["tile", hex({ ...tile, h }), "--u-sidebar"],
			] as const)
				check("sidebar", `${which} ${what} hue ${h} on ${ground}`, color, sidebar.values[ground]!);
	return poor;
}
