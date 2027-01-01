// What a person's own pattern starts with: the colours of a page of the book, or those worn, and which colour fits next.

import { lch } from "./color.ts";
import { COLORS, PATTERNS } from "./data.ts";
import { FEWEST, MOST } from "./own.ts";
import { lookOf, type Outfit, ordered, own, printed } from "./theme.ts";

const printedHexes: readonly (readonly string[])[] = PATTERNS.map((colors) => colors.map((color) => COLORS[color]![0]));

/** The English names of the colours of pattern `number` of the book. */
export const namesOf = (number: number): readonly string[] =>
	(PATTERNS[number - 1] ?? []).map((color) => COLORS[color]![3]);

const outfits = new Map<number, Outfit>();

/** Pattern `number` of the book as it is worn; none for a number the book doesn't have. */
export function bookOutfit(number: number): Outfit | undefined {
	const colors = printedHexes[number - 1];
	if (colors === undefined) return undefined;
	const known = outfits.get(number) ?? printed(colors);
	outfits.set(number, known);
	return known;
}

/** What a new pattern of one's own is made from. */
export type Start = { readonly colors: readonly string[]; readonly like: number };

const ownOutfits = new WeakMap<Start, Outfit>();

/** One's own pattern as it is worn. */
export function ownOutfit(start: Start): Outfit {
	const outfit = ownOutfits.get(start) ?? own(start.colors, bookOutfit(start.like));
	ownOutfits.set(start, outfit);
	return outfit;
}

/** The colours of pattern `number` of the book, each at the part it dresses there. */
export function copyOf(number: number): Start {
	const outfit = bookOutfit(number)!;
	const colors = ordered(outfit).map((at) => outfit.colors[at]!);
	// A pattern of two leaves the messages to the page: their colour there is the third.
	if (colors.length < FEWEST) colors.push(lookOf(outfit, "light").page["--u-secondary"]!);
	return { colors, like: number };
}

/** Three colours to begin with: of `worn`, else the cover's. */
export const startOf = (worn: Start | undefined): Start => ({
	colors: worn?.colors.slice(0, FEWEST) ?? ["#c65f10", "#006c92", "#f9b900"],
	like: worn?.like ?? 0,
});

type Lab = readonly [l: number, a: number, b: number];

function labOf(color: string): Lab {
	const { l, c, h } = lch(color);
	return [l, c * Math.cos((h * Math.PI) / 180), c * Math.sin((h * Math.PI) / 180)];
}

const printedLabs: ReadonlyMap<string, Lab> = new Map(COLORS.map(([hex]) => [hex, labOf(hex)]));

/** How far apart two colours look, in OKLab: about 0.02 is just seen. */
export function apart(one: string, other: string): number {
	const [a, b] = [printedLabs.get(one) ?? labOf(one), printedLabs.get(other) ?? labOf(other)];
	return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

/** A colour that goes with `colors`: one of Wada's own, out of the pattern of the book that comes nearest to them. */
export function fitting(colors: readonly string[]): string {
	let best = { far: Number.POSITIVE_INFINITY, color: printedHexes[0]![0]! };
	for (const pattern of printedHexes) {
		const fresh = pattern.toSorted((a, b) => alone(b, colors) - alone(a, colors))[0]!;
		// What can't be told from one that is there is no new colour.
		if (pattern.length <= FEWEST || alone(fresh, colors) < 0.12) continue;
		const far = colors.reduce((sum, color) => sum + alone(color, pattern), 0);
		if (far < best.far) best = { far, color: fresh };
	}
	return best.color;
}

/** How far `color` is from the nearest of `others`. */
const alone = (color: string, others: readonly string[]): number =>
	Math.min(...others.map((other) => apart(color, other)));

/** `text` as the value of a colour, if it is one: with or without `#`, of six digits or three. */
export function hexOf(text: string): string | undefined {
	const digits = /^\s*#?([0-9a-f]{6}|[0-9a-f]{3})\s*$/i.exec(text)?.[1]?.toLowerCase();
	if (digits === undefined) return undefined;
	return `#${digits.length === 3 ? digits.replace(/./g, "$&$&") : digits}`;
}

export const roomFor = (colors: readonly string[]): boolean => colors.length < MOST;
