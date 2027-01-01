// A pattern's colours as the page's: which colour does what, in light and in dark, as values for Pi Roam's design tokens
// (`--semantic-*`) and Ultimate's (`--u-*`, its look's own; without Ultimate they go nowhere). The buttons are the
// pattern's strongest colour as printed. What is read, a word or a line of code, keeps its hue and moves in lightness until
// it reads on every ground it stands on (WCAG AA), and so do the names of Ultimate's projects, each in a hue of its own.
// What says a state stays green, amber, red or blue.

import { contrast, hex, inkOn, type Lch, lch, readable } from "./color.ts";

export type Scheme = "light" | "dark";

/** A pattern's colours by what they do on the page. */
type Roles = {
	/** The strongest: buttons, links, focus. */
	readonly lead: Lch;
	readonly leadHex: string;
	/** The one most unlike it: the sidebar. */
	readonly second: Lch;
	/** The page's tint: the palest in light, the deepest in dark. */
	readonly paper: Lch;
	readonly ink: Lch;
	/** What code is written in. */
	readonly hues: readonly Lch[];
	/** What neither the buttons nor the sidebar took: the grounds of further parts of the page. */
	readonly parts: Readonly<Partial<Record<Part, Lch>>>;
};

/** What stands on a ground of its own once the pattern has a colour for it. A later one wins over an earlier. */
const PARTS = {
	/** What people wrote in a chat: in a pattern of three colours. */
	messages: "[data-transcript-user]>[class*=bubble]",
	/** What is open beside a chat: with four. */
	beside: '[data-coding-view^="side:"]',
	/** Of that, the terminals: with five. */
	terminals: '[data-coding-view^="side:pi.terminals"]',
	/** The files: with six. */
	files: '[data-coding-view^="side:pi.files"]',
	/** The message box: with seven. */
	write: "[data-composer-field]",
} as const;

export type Part = keyof typeof PARTS;

/** What a colour of a pattern dresses: a part of the page, or as the strongest one the page itself. */
export type Home = "page" | "sidebar" | Part;

/** The sidebar, on a desktop and in a phone's drawer, and what else has its ground: Ultimate's status bar. */
const SIDEBAR = ":is([data-coding-sidebar],[data-coding-drawer-kept])";
const BESIDE = `:is(${SIDEBAR},[data-ultimate-bar])`;

/** Where each is on the page. */
export const PLACES: Readonly<Record<Exclude<Home, "page">, string>> = { sidebar: BESIDE, ...PARTS };

/**
 * A pattern as it is worn: its colours, in its order, and what each of them does. The rest are places in `colors`: what
 * tints a light page and a dark one, and what code is written in.
 */
export type Outfit = {
	readonly colors: readonly string[];
	readonly homes: readonly Home[];
	readonly paper: number;
	readonly ink: number;
	readonly hues: readonly number[];
};

/** Below this chroma a colour is a grey, a white or a black. */
const GREY = 0.03;

/** A pattern of the book: its colours take their parts by strength. */
export function printed(colors: readonly string[]): Outfit {
	const all = colors.map((color) => lch(color));
	const byLight = all.toSorted((a, b) => b.l - a.l);
	const byChroma = all.toSorted((a, b) => b.c - a.c);
	const lead = byChroma[0]!;
	const apart = (one: Lch) => 1 - Math.cos(((one.h - lead.h) * Math.PI) / 180);
	const second = byChroma.slice(1).toSorted((a, b) => b.c * (0.35 + apart(b)) - a.c * (0.35 + apart(a)))[0] ?? lead;
	const hues = byChroma.filter(({ c }) => c >= GREY);
	const tinted = (sorted: typeof all) => sorted.find(({ c }) => c >= 0.012) ?? second;
	const parts = partsOf(byChroma.filter((color) => color !== lead && color !== second));
	const partOf = (color: Lch) => (Object.keys(parts) as Part[]).find((part) => parts[part] === color);
	return {
		colors,
		homes: all.map((color) => (color === lead ? "page" : color === second ? "sidebar" : (partOf(color) ?? "page"))),
		paper: all.indexOf(tinted(byLight)),
		ink: all.indexOf(tinted(byLight.toReversed())),
		hues: (hues.length > 0 ? hues : [lead]).map((color) => all.indexOf(color)),
	};
}

/** What the colours of a person's own pattern dress, in their order, whatever they are. */
export const ORDER = ["page", "sidebar", "messages", "beside", "terminals", "files", "write"] as const satisfies Home[];

/** Which colour is the buttons': a pattern of the book with more colours than there are parts has weak ones left over for the page. */
const leadOf = ({ colors, homes }: Pick<Outfit, "colors" | "homes">): number =>
	homes.reduce(
		(best, home, at) => (home === "page" && lch(colors[at]!).c > lch(colors[best]!).c ? at : best),
		homes.indexOf("page"),
	);

/** Where each colour of `outfit` goes in a person's own pattern: places in its colours, by `ORDER`. */
export const ordered = (outfit: Outfit): readonly number[] =>
	ORDER.map((home) => (home === "page" ? leadOf(outfit) : outfit.homes.indexOf(home))).filter((at) => at >= 0);

/**
 * A person's own pattern: each colour has its part by its place alone, so that changing one never moves another. One made
 * from a page of the book (`like`) keeps the places that tint that page, and so looks like it.
 */
export function own(colors: readonly string[], like?: Outfit): Outfit {
	const places = like === undefined ? [] : ordered(like);
	const tint = (at: number | undefined) => {
		const place = at === undefined ? -1 : places.indexOf(at);
		return place < 0 || place >= colors.length ? 0 : place;
	};
	const copied = (like?.hues ?? []).map((at) => places.indexOf(at)).filter((at) => at >= 0 && at < colors.length);
	// What was added to the copy since; a page of two colours got its third as it was copied.
	const added = colors.map((_, at) => at).slice(like === undefined ? 0 : Math.max(3, places.length));
	const hues = [...copied, ...added];
	return {
		colors,
		homes: colors.map((_, at) => ORDER[at] ?? "page"),
		paper: tint(like?.paper),
		ink: tint(like?.ink),
		hues: hues.length > 0 ? hues : [0],
	};
}

function rolesOf({ colors, homes, paper, ink, hues }: Outfit): Roles {
	const all = colors.map((color) => lch(color));
	const lead = leadOf({ colors, homes });
	const of = (home: Home) => all[homes.indexOf(home)];
	return {
		lead: all[lead]!,
		leadHex: colors[lead]!,
		second: of("sidebar") ?? all[lead]!,
		paper: all[paper]!,
		ink: all[ink]!,
		hues: hues.map((at) => all[at]!),
		parts: Object.fromEntries((Object.keys(PARTS) as Part[]).map((part) => [part, of(part)])),
	};
}

/** Who gets which of `rest`, the strongest first: what is read long is pale, the terminal deep, what is small strong. */
function partsOf(rest: readonly Lch[]): Roles["parts"] {
	const left = [...rest];
	const take = (better: (a: Lch, b: Lch) => number): Lch | undefined => {
		const best = left.toSorted(better)[0];
		if (best !== undefined) left.splice(left.indexOf(best), 1);
		return best;
	};
	const strong = () => 0;
	const beside = rest.length > 1 ? take((a, b) => b.l - a.l) : undefined;
	const terminals = rest.length > 2 ? take((a, b) => a.l - b.l) : undefined;
	const files = rest.length > 3 ? take((a, b) => b.l - a.l) : undefined;
	return { messages: take(strong), beside, terminals, files, write: take(strong) };
}

type Values = Readonly<Record<string, string>>;

/** What a state is said in, whatever the pattern. */
const STATES = { success: 155, warning: 70, error: 25, amber: 60, news: 256 } as const;

const mixed = (color: string, share: number, into = "transparent"): string =>
	`color-mix(in oklab, ${color} ${share}%, ${into})`;

/** Every value on `ground`, whose words are dark in the light scheme and light in the dark one. */
function valuesOn(ground: string, scheme: Scheme, { ink, lead, leadHex, hues }: Roles): Values {
	const base = lch(ground);
	const dark = scheme === "dark";
	/** The ground, `by` nearer to its words. */
	const step = (by: number) => hex({ ...base, l: base.l + (dark ? by : -by), c: base.c * (1 + by * 2) });
	const raised = hex({ ...base, l: dark ? base.l + 0.025 : Math.min(1, base.l + 0.015), c: base.c * 0.8 });
	const secondary = step(0.05);
	const hover = step(0.075);
	const grounds = [ground, raised, step(0.02), secondary, hover];
	const reads = (color: Lch, least = 4.5) => readable(hex(color), grounds, least);
	const words = reads({ l: dark ? 0.93 : 0.24, c: Math.min(ink.c, dark ? 0.02 : 0.045), h: ink.h }, 8);
	const muted = reads({ l: dark ? 0.72 : 0.46, c: Math.min(base.c, 0.03), h: base.h });
	const brand = reads(lead);
	const state = (hue: number) => reads({ l: dark ? 0.78 : 0.5, c: 0.14, h: hue });
	const states = {
		success: state(STATES.success),
		warning: state(STATES.warning),
		error: state(STATES.error),
		amber: state(STATES.amber),
		news: state(STATES.news),
	};
	// The button is the colour as printed, unless it would vanish in the page: then a step out of it.
	const fill = contrast(leadHex, ground) >= 1.45 ? leadHex : readable(leadHex, [ground], 1.45);
	const label = inkOn(fill);
	/** A button's colour `by` further from its label. */
	const pressed = (by: number, button = fill) => {
		const filled = lch(button);
		return hex({ ...filled, l: filled.l + (label === "#ffffff" ? -by : by) });
	};
	/** A button that says a state shares its label's colour with the others. */
	const said = (hue: number) => readable(hex({ l: 0.55, c: 0.16, h: hue }), [label], 4.5);
	const line = step(dark ? 0.09 : 0.08);
	const code = (at: number) => reads(hues[at % hues.length]!);
	return {
		"--u-background": ground,
		"--u-foreground": words,
		"--u-card": step(0.02),
		"--u-popover": raised,
		"--u-secondary": secondary,
		"--u-muted": muted,
		"--u-faint": muted,
		"--u-accent": hover,
		"--u-line": line,
		"--u-input": step(0.12),
		"--u-brand": brand,
		"--u-success": states.success,
		"--u-warning": states.warning,
		"--u-error": states.error,
		"--u-amber": states.amber,
		"--u-news": states.news,
		"--u-diff-add": states.success,
		"--u-diff-del": states.error,
		"--u-terminal": step(0.02),
		"--u-key-edge": step(0.15),
		"--u-key-foot": pressed(0.13),

		"--semantic-color-background-canvas": ground,
		"--semantic-color-background-surface": raised,
		"--semantic-color-background-skeleton": secondary,
		"--semantic-color-background-fill-secondary": secondary,
		"--semantic-color-background-fill-secondary-hover": hover,
		"--semantic-color-background-fill-secondary-active": step(0.12),
		"--semantic-color-background-fill-ghost-neutral-hover": mixed(hover, 60),
		"--semantic-color-background-fill-ghost-neutral-active": hover,
		"--semantic-color-background-fill-ghost-hover": mixed(brand, 10),
		"--semantic-color-background-fill-ghost-active": mixed(brand, 16),
		"--semantic-color-background-fill-primary": fill,
		"--semantic-color-background-fill-primary-hover": pressed(0.035),
		"--semantic-color-background-fill-primary-active": pressed(0.07),
		"--semantic-color-background-fill-primary-information": fill,
		"--semantic-color-background-fill-primary-information-hover": pressed(0.035),
		"--semantic-color-background-fill-primary-information-active": pressed(0.07),
		...Object.fromEntries(
			Object.entries({
				negative: said(STATES.error),
				positive: said(STATES.success),
				warning: said(STATES.warning),
				neutral: readable(hex({ ...base, l: 0.55 }), [label], 4.5),
			}).flatMap(([name, color]) => [
				[`--semantic-color-background-fill-primary-${name}`, color],
				[`--semantic-color-background-fill-primary-${name}-hover`, pressed(0.035, color)],
				[`--semantic-color-background-fill-primary-${name}-active`, pressed(0.07, color)],
			]),
		),
		"--semantic-color-background-fill-selected": fill,
		"--semantic-color-background-fill-selected-hover": pressed(0.035),
		"--semantic-color-background-fill-selected-active": pressed(0.07),
		...Object.fromEntries(
			Object.entries({
				information: brand,
				positive: states.success,
				negative: states.error,
				warning: states.warning,
			}).flatMap(([name, color]) => [
				[`--semantic-color-background-fill-secondary-${name}`, mixed(color, 10, ground)],
				[`--semantic-color-background-fill-secondary-${name}-hover`, mixed(color, 14, ground)],
				// Behind the changed words of a changed line, too.
				[`--semantic-color-background-fill-secondary-${name}-active`, mixed(color, 20, ground)],
				[`--semantic-color-background-fill-ghost-${name}-hover`, mixed(color, 10)],
				[`--semantic-color-background-fill-ghost-${name}-active`, mixed(color, 16)],
				[`--semantic-color-border-${name}`, color],
				[`--semantic-color-text-on-secondary-fill-${name}`, color],
				[`--semantic-color-icon-on-secondary-fill-${name}`, color],
				[`--semantic-color-icon-${name}`, color],
			]),
		),
		"--semantic-color-text-on-primary-fill": label,
		"--semantic-color-icon-on-selected-fill": label,
		"--semantic-color-icon-on-primary-fill": label,

		// Pi Roam says these by the ones above, but at the page's root, where those of a part of the page aren't known.
		"--semantic-color-icon-primary": words,
		"--semantic-color-icon-secondary": muted,
		"--semantic-color-icon-link": brand,
		"--semantic-color-icon-on-secondary-fill": words,
		"--semantic-color-background-activity": mixed(words, 4),
		...Object.fromEntries(
			["checkbox", "radio"].flatMap((name) => [
				[`--semantic-color-background-${name}-hover`, mixed(words, 8)],
				[`--semantic-color-background-${name}-active`, mixed(words, 14)],
				[`--semantic-color-background-${name}-selected`, fill],
				[`--semantic-color-background-${name}-selected-hover`, pressed(0.035)],
				[`--semantic-color-background-${name}-selected-active`, pressed(0.07)],
				[`--semantic-color-icon-${name}-indicator`, label],
			]),
		),
		"--semantic-color-background-switch": muted,
		"--semantic-color-background-switch-selected": fill,

		"--semantic-color-border-primary": reads({ ...base, l: dark ? 0.6 : 0.55 }, 3),
		"--semantic-color-border-secondary": line,
		"--semantic-color-border-edge": line,
		"--semantic-color-focus-ring": brand,
		"--semantic-color-focus-halo": mixed(brand, 45),

		"--semantic-color-text-primary": words,
		"--semantic-color-text-secondary": muted,
		"--semantic-color-text-link": brand,
		"--semantic-color-text-information": brand,
		"--semantic-color-text-positive": states.success,
		"--semantic-color-text-negative": states.error,
		"--semantic-color-text-warning": states.warning,
		"--semantic-color-text-on-secondary-fill": words,
		"--semantic-color-text-code": words,
		"--semantic-color-text-code-variable": words,
		"--semantic-color-text-code-comment": muted,
		"--semantic-color-text-code-punctuation": muted,
		"--semantic-color-text-code-keyword": code(0),
		"--semantic-color-text-code-string": code(1),
		"--semantic-color-text-code-function": code(2),
		"--semantic-color-text-code-type": code(3),
		"--semantic-color-text-code-number": code(4),
	};
}

/** A colour for any hue. */
type Tone = Omit<Lch, "h">;

/** A project of Ultimate's in the sidebar: its name, and the tile that has its initials in the sidebar's colour. */
type ProjectTones = { readonly name: Tone; readonly tile: Tone };

/** Ultimate's own tones: the open project's, and the dimmer ones of the others. */
const PROJECT: Readonly<Record<Scheme, Readonly<Record<"open" | "other", ProjectTones>>>> = {
	light: {
		open: { name: { l: 0.45, c: 0.12 }, tile: { l: 0.48, c: 0.12 } },
		other: { name: { l: 0.5, c: 0.1 }, tile: { l: 0.54, c: 0.1 } },
	},
	dark: {
		open: { name: { l: 0.8, c: 0.1 }, tile: { l: 0.72, c: 0.1 } },
		other: { name: { l: 0.72, c: 0.08 }, tile: { l: 0.59, c: 0.075 } },
	},
};

const HUES = Array.from({ length: 24 }, (_, at) => at * 15);

/** `tone` as near to itself as it reads in every hue with `least` contrast on each of `grounds`. */
function toneOn(tone: Tone, grounds: readonly string[], scheme: Scheme, least: number): Tone {
	let { l } = tone;
	const reads = (h: number) => grounds.every((ground) => contrast(hex({ ...tone, l, h }), ground) >= least);
	while (l > 0 && l < 1 && !HUES.every(reads)) l += scheme === "dark" ? 0.01 : -0.01;
	return { ...tone, l };
}

/** A part of the page on a ground of its own, which may be dark in a light page. */
type Dressed = { readonly scheme: Scheme; readonly values: Values };

export type Look = {
	readonly page: Values;
	readonly sidebar: Dressed & { readonly projects: Readonly<Record<"open" | "other", ProjectTones>> };
	/** The further parts the pattern has a colour for. */
	readonly parts: readonly (readonly [part: Part, dressed: Dressed])[];
};

/** `color` as a ground in `scheme`, brought to a lightness that words read on. */
function dressed(color: Lch, scheme: Scheme, roles: Roles): Dressed & { readonly ground: string } {
	const deep = scheme === "dark" || color.l < 0.62;
	const ground = hex(
		deep
			? { ...color, l: Math.min(scheme === "dark" ? 0.3 : 0.38, Math.max(0.24, color.l)), c: color.c * 0.85 }
			: { ...color, l: Math.max(0.885, color.l) },
	);
	const own = deep ? "dark" : "light";
	return { ground, scheme: own, values: valuesOn(ground, own, roles) };
}

/** The looks of the outfits about: each takes a few ms to work out, and is asked for by page, field and style sheet. */
const looks = new WeakMap<Outfit, Partial<Record<Scheme, Look>>>();

/** How the page looks in `scheme`, wearing `outfit`. */
export function lookOf(outfit: Outfit, scheme: Scheme): Look {
	const known = looks.get(outfit);
	const look = known?.[scheme] ?? made(outfit, scheme);
	looks.set(outfit, { ...known, [scheme]: look });
	return look;
}

function made(outfit: Outfit, scheme: Scheme): Look {
	const roles = rolesOf(outfit);
	const { paper, second, ink } = roles;
	const page =
		scheme === "light"
			? hex({ l: 0.975, c: Math.min(paper.c, 0.016), h: paper.h })
			: hex({ l: 0.205, c: Math.min(ink.c, 0.022), h: ink.h });
	const { ground, scheme: sidebar, values } = dressed(second, scheme, roles);
	// A row's fill, hovered, open or pressed, lies between these two.
	const rows = [ground, values["--u-accent"]!];
	const tones = ({ name, tile }: ProjectTones, least: number): ProjectTones => ({
		name: toneOn(name, rows, sidebar, least),
		tile: toneOn(tile, [ground], sidebar, least),
	});
	const { open, other } = PROJECT[sidebar];
	return {
		page: { ...valuesOn(page, scheme, roles), "--u-sidebar": ground },
		sidebar: {
			scheme: sidebar,
			values: { ...values, "--u-sidebar": ground },
			// The open one stands out from the others in every pattern.
			projects: { open: tones(open, 5), other: tones(other, 4.7) },
		},
		parts: Object.entries(roles.parts).flatMap(([part, color]) =>
			color === undefined ? [] : [[part as Part, dressed(color, scheme, roles)] as const],
		),
	};
}

const block = (selector: string, values: Values, more = ""): string =>
	`${selector}{${more}${Object.entries(values)
		.map(([name, value]) => `${name}:${value}`)
		.join(";")}}`;

/** The root, more specific than any look's own rule for it, so that the order of the style sheets doesn't matter. */
const ROOT = ":root:root:root:root";

const toned = ({ l, c }: Tone): string => `oklch(${l.toFixed(2)} ${c} var(--hue))`;

/** Ultimate's list of projects in the sidebar at `place`, which declares colours of its own within. */
function projectsIn(place: string, { open, other }: Look["sidebar"]["projects"]): string {
	const colours = (project: string, sign: string, { name, tile }: ProjectTones) =>
		`${place} ${project}>:first-child [data-coding-row-name]{color:${toned(name)}}` +
		`${place} ${sign}{--colour:${toned(tile)}}`;
	return (
		// Its purple, amber and red give way to the pattern's.
		`${place} [data-ultimate-rail] *{--u-brand:inherit;--u-amber:inherit;--semantic-color-text-negative:inherit}` +
		colours("[data-ultimate-project]", "[data-ultimate-project-sign]", other) +
		colours("[data-ultimate-project][data-ultimate-here]", "[data-ultimate-project-sign]:not([data-quiet])", open)
	);
}

/** What the page has of each colour of `outfit`, in its order: as picked, or brought to where words read on it. */
export function groundsOf(outfit: Outfit, scheme: Scheme): readonly string[] {
	const { page, sidebar, parts } = lookOf(outfit, scheme);
	const dressed = new Map<Home, Values>([
		["sidebar", sidebar.values],
		...parts.map(([part, { values }]) => [part, values] as const),
	]);
	return outfit.homes.map(
		(home) =>
			dressed.get(home)?.["--semantic-color-background-canvas"] ?? page["--semantic-color-background-fill-primary"]!,
	);
}

/** The style sheet that dresses the page in `outfit`: light and dark, by the person's theme, else the device's. */
export function styleOf(outfit: Outfit): string {
	const { colors } = outfit;
	const share = 100 / colors.length;
	const bands = colors.map((color, at) => `${color} ${at * share}% ${(at + 1) * share}%`).join(",");
	const rules = (scheme: Scheme, root: string): string => {
		const { page, sidebar, parts } = lookOf(outfit, scheme);
		const own = (selector: string, { scheme: said, values }: Dressed, more = "") =>
			block(`${root} ${selector}`, values, `color-scheme:${said};color:var(--semantic-color-text-primary);${more}`);
		return (
			block(root, page) +
			own(BESIDE, sidebar) +
			parts
				.map(([part, it]) => own(PARTS[part], it, "background:var(--semantic-color-background-canvas);"))
				.join("") +
			// The pattern as printed, a band down the sidebar's edge as on the fore edge of the book. It is the border, so no
			// row covers it, it doesn't scroll, and nothing is pressed there. On a desktop its last pixel is under the splitter.
			`${root} ${SIDEBAR}{background:${sidebar.values["--u-sidebar"]};border:0 solid;border-inline-end-width:5px;border-image:linear-gradient(${bands}) 0 1}` +
			projectsIn(`${root} ${SIDEBAR}`, sidebar.projects)
		);
	};
	return `${rules("light", ROOT)}${rules("dark", `${ROOT}[data-color-scheme="dark"]`)}@media (prefers-color-scheme:dark){${rules("dark", `${ROOT}:not([data-color-scheme])`)}}`;
}
