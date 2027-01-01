// How the book is laid out: its sections, and which patterns each opening shows.

export type Section = {
	/** What it is called on the page, in the page's language (`messages.ts`). */
	readonly key:
		| `month${1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12}`
		| "dawn"
		| "morning"
		| "noon"
		| "sunset"
		| "dusk"
		| "night";
	/** Its tab on the edge of the page: a place in the pattern's own first page. */
	readonly tab: string;
	/** Its patterns as they follow each other, two to an opening. */
	readonly patterns: readonly number[];
};

const MONTH_TABS =
	"#d8dfe6 #c23b3a #f2b7bd #f4a9b8 #7fae4a #5d8fc4 #1f9bb5 #1d3f73 #d9a441 #c4622d #8a4b2a #3b4650".split(" ");

// The months are the printed book's. What follows them there is sorted by the time of day its colours belong to, by eye:
// pale, fresh, bright, red and orange, muted, and black with deep colours. Patterns alike stand side by side.
const DAY: readonly Section[] = [
	{
		key: "dawn",
		tab: "#f2c4cb",
		patterns: [170, 119, 190, 105, 230, 90, 207, 132, 94, 220, 221, 88, 135, 192, 85, 134, 112, 150, 162, 111],
	},
	{
		key: "morning",
		tab: "#58b899",
		patterns: [
			169, 225, 172, 174, 182, 224, 151, 226, 211, 177, 195, 168, 129, 196, 77, 216, 208, 124, 73, 116, 201, 180,
			165, 144, 202, 147,
		],
	},
	{
		key: "noon",
		tab: "#f5c400",
		patterns: [
			107, 167, 193, 113, 206, 166, 80, 104, 171, 137, 138, 136, 96, 100, 87, 89, 210, 74, 103, 115, 233, 209, 127,
			185, 102, 108, 139, 194, 130,
		],
	},
	{
		key: "sunset",
		tab: "#e2542c",
		patterns: [
			97, 158, 114, 148, 200, 183, 205, 161, 179, 159, 164, 153, 178, 198, 173, 199, 175, 181, 118, 75, 117, 122,
			191, 95, 101, 149, 146, 184, 128, 131, 76, 78,
		],
	},
	{
		key: "dusk",
		tab: "#8a7590",
		patterns: [
			91, 98, 86, 84, 99, 79, 203, 227, 213, 145, 152, 176, 163, 140, 231, 218, 222, 228, 212, 83, 187, 93, 125, 126,
			232, 156, 155, 92,
		],
	},
	{
		key: "night",
		tab: "#2b3266",
		patterns: [
			120, 160, 106, 204, 142, 121, 123, 109, 143, 133, 215, 154, 81, 82, 197, 189, 219, 229, 188, 186, 214, 223,
			217, 110, 157, 141,
		],
	},
];

export const SECTIONS: readonly Section[] = [
	...MONTH_TABS.map((tab, at) => ({
		key: `month${at + 1}` as Section["key"],
		tab,
		patterns: [1, 2, 3, 4, 5, 6].map((place) => at * 6 + place),
	})),
	...DAY,
];

/** An opening of the book: its patterns, one or two of one section, or its first or last pages. */
export type Opening =
	| { readonly kind: "title" }
	| { readonly kind: "patterns"; readonly section: Section; readonly patterns: readonly number[] }
	| { readonly kind: "end" };

export const OPENINGS: readonly Opening[] = [
	{ kind: "title" },
	...SECTIONS.flatMap((section) => {
		const openings: Opening[] = [];
		for (let at = 0; at < section.patterns.length; at += 2)
			openings.push({ kind: "patterns", section, patterns: section.patterns.slice(at, at + 2) });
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
