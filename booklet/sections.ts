// How the book is laid out: its sections, and which patterns each opening shows. Behind the printed ones come the person's
// own, and an empty page for one more.

import { PATTERNS } from "../patterns/data.ts";
import { bookOutfit, ownOutfit } from "../patterns/outfits.ts";
import type { OwnPattern } from "../patterns/own.ts";
import type { Outfit } from "../patterns/theme.ts";
import { type SceneName, sceneOf } from "../scenes/scenes.ts";

export type Section = {
	/** What it is called on the page, in the page's language (`messages.ts`). */
	readonly key:
		| `month${1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12}`
		| "dawn"
		| "morning"
		| "noon"
		| "sunset"
		| "dusk"
		| "night"
		| "custom";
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

/** In place of a pattern's number: the page that waits for one. */
export const EMPTY = -1;

/** A page that shows a pattern. */
export type Page = {
	readonly pattern: number;
	/** What it is called on the page and beside it: a printed one's number, or a letter for one's own. */
	readonly label: string;
	/** Only the empty page has none. */
	readonly outfit: Outfit | undefined;
	readonly scene: SceneName;
};

/** An opening of the book: its patterns, one or two of one section, or its first or last pages. */
export type Opening =
	| { readonly kind: "title" }
	| { readonly kind: "patterns"; readonly section: Section; readonly pages: readonly Page[] }
	| { readonly kind: "end" };

/** Whether `pattern` is one of the book's. */
export const isPrinted = (pattern: number): boolean => pattern >= 1 && pattern <= PATTERNS.length;

/** The openings of `section`, the first of them the book's `from`-th. */
function openingsOf(
	section: Section,
	from: number,
	pageOf: (pattern: number, turn: number) => Page,
): readonly Opening[] {
	return Array.from({ length: Math.ceil(section.patterns.length / 2) }, (_, at) => ({
		kind: "patterns",
		section,
		pages: section.patterns.slice(at * 2, at * 2 + 2).map((pattern, side) => pageOf(pattern, from + at + side)),
	}));
}

let printed: readonly Opening[] | undefined;

/** The title and the book's own patterns. */
function printedOpenings(): readonly Opening[] {
	if (printed !== undefined) return printed;
	const openings: Opening[] = [{ kind: "title" }];
	for (const section of SECTIONS)
		openings.push(
			...openingsOf(section, openings.length, (pattern, turn) => {
				const outfit = bookOutfit(pattern)!;
				const label = String(pattern).padStart(3, "0");
				return { pattern, label, outfit, scene: sceneOf(outfit.colors.length, turn) };
			}),
		);
	printed = openings;
	return openings;
}

/** The book with a person's own patterns in it. What is added comes before its last opening, and moves no other. */
export class Layout {
	readonly sections: readonly Section[];
	readonly openings: readonly Opening[];

	constructor(own: readonly OwnPattern[]) {
		const custom: Section = {
			key: "custom",
			tab: "#b9b3a6",
			patterns: [...own.map(({ pattern }) => pattern), EMPTY],
		};
		this.sections = [...SECTIONS, custom];
		const before = printedOpenings();
		const pageOf = (pattern: number, turn: number): Page => {
			const at = own.findIndex((one) => one.pattern === pattern);
			const outfit = at < 0 ? undefined : ownOutfit(own[at]!);
			const count = outfit?.colors.length ?? 0;
			// With three colours the messages have one: a start page wouldn't show it.
			return { pattern, label: letterOf(at), outfit, scene: count === 3 ? "chat" : sceneOf(count, turn) };
		};
		this.openings = [...before, ...openingsOf(custom, before.length, pageOf), { kind: "end" }];
	}

	get last(): number {
		return this.openings.length - 1;
	}

	/** The pages with patterns `opening` shows. */
	pagesOf(opening: number): readonly Page[] {
		const shown = this.openings[opening];
		return shown?.kind === "patterns" ? shown.pages : [];
	}

	/** The page that shows `pattern`, if the book has it. */
	pageOf(pattern: number): Page | undefined {
		for (const at of this.openings.keys()) {
			const page = this.pagesOf(at).find((one) => one.pattern === pattern);
			if (page !== undefined) return page;
		}
		return undefined;
	}

	/** The opening that shows `pattern`; the first one with patterns for one the book doesn't have. */
	openingOf(pattern: number): number {
		const at = this.openings.findIndex((_, opening) =>
			this.pagesOf(opening).some((page) => page.pattern === pattern),
		);
		return at < 0 ? 1 : at;
	}

	/** Where a book open at `opening` is open after it was laid out as `before`: on the same pages, if they are still there. */
	openingAfter(before: Layout, opening: number): number {
		const there = before
			.pagesOf(opening)
			.find(({ pattern }) => pattern !== EMPTY && this.pageOf(pattern) !== undefined);
		if (there !== undefined) return this.openingOf(there.pattern);
		return opening === before.last ? this.last : Math.min(opening, this.last - 1);
	}

	/** The section shown at `opening`, by its place in `sections`: the first or last at the book's ends. */
	sectionAt(opening: number): number {
		const shown = this.openings[opening];
		if (shown?.kind === "patterns") return this.sections.indexOf(shown.section);
		return shown?.kind === "end" ? this.sections.length - 1 : 0;
	}
}

/** What one's own pattern is called, by its place among them: letters, as the book has the numbers. */
export const letterOf = (at: number): string => (at < 0 ? "" : String.fromCharCode(65 + at));
