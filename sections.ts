// How the book is laid out: its sections, and which patterns each opening shows.

import { PATTERNS } from "./data.ts";

export type Section = {
	/** What it is called on the page, in the page's language (`messages.ts`). */
	readonly key:
		| `month${1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12}`
		| "kimono"
		| "clothes"
		| "carpets"
		| "lacquer"
		| "posters"
		| "others";
	/** Its first pattern. */
	readonly first: number;
	/** Its tab on the edge of the page: a place in the pattern's own first page. */
	readonly tab: string;
};

const MONTH_TABS =
	"#d8dfe6 #c23b3a #f2b7bd #f4a9b8 #7fae4a #5d8fc4 #1f9bb5 #1d3f73 #d9a441 #c4622d #8a4b2a #3b4650".split(" ");

// The publisher's pictures show 150 and 151 among the carpets; where exactly that section begins isn't checked.
export const SECTIONS: readonly Section[] = [
	...MONTH_TABS.map((tab, at) => ({
		key: `month${at + 1}` as Section["key"],
		first: at * 6 + 1,
		tab,
	})),
	{ key: "kimono", first: 73, tab: "#7a2f5d" },
	{ key: "clothes", first: 105, tab: "#008c86" },
	{ key: "carpets", first: 150, tab: "#b5482c" },
	{ key: "lacquer", first: 165, tab: "#2f5d50" },
	{ key: "posters", first: 186, tab: "#e0a100" },
	{ key: "others", first: 208, tab: "#6d6a75" },
];

/** An opening of the book: its patterns, one or two of one section, or its first or last pages. */
export type Opening =
	| { readonly kind: "title" }
	| { readonly kind: "patterns"; readonly section: Section; readonly patterns: readonly number[] }
	| { readonly kind: "end" };

export const OPENINGS: readonly Opening[] = [
	{ kind: "title" },
	...SECTIONS.flatMap((section, at) => {
		const end = SECTIONS[at + 1]?.first ?? PATTERNS.length + 1;
		const openings: Opening[] = [];
		for (let first = section.first; first < end; first += 2)
			openings.push({ kind: "patterns", section, patterns: first + 1 < end ? [first, first + 1] : [first] });
		return openings;
	}),
	{ kind: "end" },
];

/** The opening that shows `pattern`; the first one with patterns for one the book doesn't have. */
export function openingOf(pattern: number): number {
	const at = OPENINGS.findIndex((opening) => opening.kind === "patterns" && opening.patterns.includes(pattern));
	return at < 0 ? 1 : at;
}

/** The section shown at `opening`, by its place in `SECTIONS`: the first or last at the book's ends. */
export function sectionAt(opening: number): number {
	const shown = OPENINGS[opening];
	if (shown?.kind === "patterns") return SECTIONS.indexOf(shown.section);
	return shown?.kind === "end" ? SECTIONS.length - 1 : 0;
}
