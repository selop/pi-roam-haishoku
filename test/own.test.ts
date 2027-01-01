import assert from "node:assert/strict";
import { it } from "node:test";
import { PATTERNS } from "../patterns/data.ts";
import { bookOutfit, copyOf, fitting, hexOf, ownOutfit, startOf } from "../patterns/outfits.ts";
import { FEWEST, MOST } from "../patterns/own.ts";
import { groundsOf, lookOf, ORDER, type Outfit } from "../patterns/theme.ts";
import { faintIn } from "./reads.ts";

/** The same numbers every time. */
function dice(seed: number) {
	let state = seed;
	return (below: number) => {
		state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
		return Math.floor((state / 2 ** 32) * below);
	};
}

const NASTY = [
	"#ffffff",
	"#000000",
	"#808080",
	"#777777",
	"#00ff00",
	"#ffff00",
	"#0000ff",
	"#ff00ff",
	"#00ffff",
	"#ff0000",
];

/** Sets of colours nobody would print. */
function sets(): readonly (readonly string[])[] {
	const roll = dice(7);
	const any = () =>
		`#${roll(2 ** 24)
			.toString(16)
			.padStart(6, "0")}`;
	const grey = () => `#${roll(256).toString(16).padStart(2, "0").repeat(3)}`;
	const size = () => FEWEST + roll(MOST - FEWEST + 1);
	const of = (color: () => string) => Array.from({ length: size() }, color);
	return [
		...NASTY.map((color) => Array.from({ length: MOST }, () => color)),
		...Array.from({ length: 120 }, () => of(() => NASTY[roll(NASTY.length)]!)),
		...Array.from({ length: 40 }, () => of(grey)),
		...Array.from({ length: 200 }, () => of(any)),
	];
}

it("reads in any colours a person picks, light and dark, on every part of the page", () => {
	const poor = sets().flatMap((colors) =>
		(["light", "dark"] as const).flatMap((scheme) =>
			// Tinted by its first colour, and by the places a page of the book has.
			[0, 86].flatMap((like) => faintIn(ownOutfit({ colors, like }), scheme)),
		),
	);
	assert.deepEqual(poor.slice(0, 20), [], `${poor.length} too faint`);
});

it("gives each colour its part by its place, whatever the colours are", () => {
	const all = (outfit: Outfit) => (["light", "dark"] as const).map((scheme) => groundsOf(outfit, scheme));
	const roll = dice(3);
	for (const colors of sets()) {
		const outfit = ownOutfit({ colors, like: 0 });
		assert.deepEqual(outfit.homes, ORDER.slice(0, colors.length));
		const at = 1 + roll(colors.length - 1);
		const changed = ownOutfit({ colors: colors.with(at, "#12c48b"), like: 0 });
		for (const [scheme, grounds] of all(outfit).entries())
			assert.deepEqual(all(changed)[scheme]!.toSpliced(at, 1), grounds.toSpliced(at, 1), `${colors}: ${at}`);
	}
});

it("copies a page of the book so that it looks the same", () => {
	for (const [index, { length }] of PATTERNS.entries()) {
		const number = index + 1;
		const book = bookOutfit(number)!;
		const copy = copyOf(number);
		const mine = ownOutfit(copy);
		assert.equal(copy.colors.length, Math.min(MOST, Math.max(FEWEST, length)), String(number));
		for (const scheme of ["light", "dark"] as const) {
			const [one, other] = [lookOf(book, scheme), lookOf(mine, scheme)];
			// One of more colours than parts leaves some out, which may have tinted the page or written its code.
			if (length > MOST)
				assert.equal(groundsOf(mine, scheme)[0], one.page["--semantic-color-background-fill-primary"]);
			else assert.deepEqual(other.page, one.page, String(number));
			if (length > MOST) continue;
			assert.deepEqual(other.sidebar, one.sidebar, String(number));
			if (length >= FEWEST) assert.deepEqual(other.parts, one.parts, String(number));
			else {
				const [[part, { values }]] = other.parts as [(typeof other.parts)[0]];
				assert.equal(part, "messages");
				assert.match(values["--semantic-color-background-canvas"]!, /^#[0-9a-f]{6}$/);
			}
		}
	}
});

it("offers a colour that isn't there yet, and starts with three", () => {
	for (const colors of sets()) {
		const offered = fitting(colors);
		assert.match(offered, /^#[0-9a-f]{6}$/);
		assert.ok(!colors.includes(offered), `${colors}: ${offered}`);
	}
	assert.equal(startOf(undefined).colors.length, FEWEST);
	assert.deepEqual(startOf(copyOf(150)), { colors: copyOf(150).colors.slice(0, FEWEST), like: 150 });
});

it("takes the value of a colour as people write it", () => {
	assert.deepEqual(["#1E90FF", "1e90ff", " #1e90ff\n", "#abc", "abc", "", "#12", "#1e90ff00", "red"].map(hexOf), [
		"#1e90ff",
		"#1e90ff",
		"#1e90ff",
		"#aabbcc",
		"#aabbcc",
		undefined,
		undefined,
		undefined,
		undefined,
	]);
});
