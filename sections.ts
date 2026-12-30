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
	/** As the book's pages head it: on the left in Japanese, on the right in English. */
	readonly ja: string;
	readonly en: string;
	/** Its first pattern. */
	readonly first: number;
	/** A month's patterns have a page each; the others stand two to a page, across from what they were made for. */
	readonly month: boolean;
	/** Its tab on the edge of the page: a place in the pattern's own first page. */
	readonly tab: string;
};

const MONTHS = "January February March April May June July August September October November December".split(" ");
const MONTH_TABS =
	"#d8dfe6 #c23b3a #f2b7bd #f4a9b8 #7fae4a #5d8fc4 #1f9bb5 #1d3f73 #d9a441 #c4622d #8a4b2a #3b4650".split(" ");

// The publisher's pictures show 150 and 151 among the carpets; where exactly that section begins isn't checked.
export const SECTIONS: readonly Section[] = [
	...MONTHS.map((en, at) => ({
		key: `month${at + 1}` as Section["key"],
		ja: `${at + 1}月の配色`,
		en,
		first: at * 6 + 1,
		month: true,
		tab: MONTH_TABS[at]!,
	})),
	{ key: "kimono", ja: "着物", en: "Kimono", first: 73, month: false, tab: "#7a2f5d" },
	{ key: "clothes", ja: "洋服地、小物", en: "Clothes, Accessories", first: 105, month: false, tab: "#008c86" },
	{ key: "carpets", ja: "壁掛、絨毯", en: "Tapestry, Carpets", first: 150, month: false, tab: "#b5482c" },
	{ key: "lacquer", ja: "陶器、漆器", en: "Earthenware, Lacquerware", first: 165, month: false, tab: "#2f5d50" },
	{
		key: "posters",
		ja: "装丁、ポスター、包装紙",
		en: "Book Design, Poster, Wrapping Paper",
		first: 186,
		month: false,
		tab: "#e0a100",
	},
	{ key: "others", ja: "その他", en: "Others", first: 208, month: false, tab: "#6d6a75" },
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
