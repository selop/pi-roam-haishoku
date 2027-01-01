// What the page wears: one style sheet, made from a pattern's colours. A pattern picked in the booklet flies over colour
// by colour (flight.ts), or spreads from where it was pressed, and is kept as the person's preference meanwhile; every
// other page they have open follows that preference.

import type { Context } from "@earendil-works/pi-roam/v1";
import { MyPreferences } from "@earendil-works/pi-roam/v1/preferences";
import { useAction, useHeld } from "@earendil-works/pi-roam/v1/web";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { useCallback, useLayoutEffect, useSyncExternalStore } from "react";
import { flightOf, type Throw } from "./flight.ts";
import type { Point } from "./flood.ts";
import { hexesOf } from "./pages.ts";
import { Worn } from "./preferences.ts";
import { REMEMBERED } from "./remembered.ts";
import "./reveal.css";
import { type Scheme, styleOf } from "./theme.ts";

export const lessMotion = (): boolean => matchMedia("(prefers-reduced-motion: reduce)").matches;

const DARK = "(prefers-color-scheme: dark)";

function onScheme(changed: () => void) {
	const device = matchMedia(DARK);
	const chosen = new MutationObserver(changed);
	device.addEventListener("change", changed);
	chosen.observe(document.documentElement, { attributeFilter: ["data-color-scheme"] });
	return () => {
		device.removeEventListener("change", changed);
		chosen.disconnect();
	};
}

/** The scheme the page is in, as the style sheet has it: the person's theme, else the device's. */
export const useScheme = (): Scheme =>
	useSyncExternalStore(onScheme, () => {
		const chosen = document.documentElement.dataset.colorScheme;
		return (chosen === undefined ? matchMedia(DARK).matches : chosen === "dark") ? "dark" : "light";
	});

/** The page's one sheet: the head script's, else a new one. */
function sheet(): CSSStyleSheet {
	const page = globalThis as { [REMEMBERED]?: CSSStyleSheet };
	const known = page[REMEMBERED];
	if (known !== undefined) return known;
	const made = new CSSStyleSheet();
	document.adoptedStyleSheets.push(made);
	page[REMEMBERED] = made;
	return made;
}

/** What is in the sheet, once the page itself put it there. */
let dressed: string | undefined;

function dress(pattern: number): void {
	const colors = hexesOf(pattern);
	const css = colors.length === 0 ? "" : styleOf(colors);
	// The preference comes back while a pattern is on its way: the same again would hold it up.
	if (css === dressed) return;
	dressed = css;
	sheet().replaceSync(css);
	try {
		localStorage.setItem(REMEMBERED, css);
	} catch {
		// Refused or full: the next page starts undressed until the preference is known.
	}
	// Terminals read the page's colours again when its colour scheme is written, whatever is written.
	const root = document.documentElement;
	const scheme = root.dataset.colorScheme;
	root.dataset.colorScheme = scheme ?? "light";
	if (scheme === undefined) delete root.dataset.colorScheme;
}

/** The dressing under way: a later one ends it. */
let latest = 0;
let underway: Promise<unknown> = Promise.resolve();
/** The pattern the page is to be dressed in once the browser has its picture of the old dress. */
let awaited: number | undefined;

/** When the page is dressed and nothing of that moves any more. */
export const settled = (): Promise<unknown> => underway;

/** The new colours spreading from `from` over the old ones. */
function spread(from: Point): void {
	const far = Math.hypot(Math.max(from.x, innerWidth - from.x), Math.max(from.y, innerHeight - from.y));
	document.documentElement.animate(
		{ clipPath: [`circle(0 at ${from.x}px ${from.y}px)`, `circle(${far}px at ${from.x}px ${from.y}px)`] },
		{ duration: 700, easing: "cubic-bezier(0.3, 0, 0.2, 1)", pseudoElement: "::view-transition-new(root)" },
	);
}

/** Dresses the page in `pattern`, whose colours fly over from the booklet or spread from a point of the window. */
async function dressFrom(pattern: number, from: Point | Throw): Promise<void> {
	if (lessMotion() || document.startViewTransition === undefined) {
		dress(pattern);
		return;
	}
	const mine = ++latest;
	const root = document.documentElement;
	const flies = "chips" in from;
	root.dataset.wearing = flies ? "flies" : "spreads";
	const fly = flies ? flightOf(hexesOf(pattern), from) : undefined;
	awaited = pattern;
	const transition = document.startViewTransition(() => {
		if (awaited === pattern) awaited = undefined;
		dress(pattern);
	});
	let over = false;
	const finished = transition.finished
		.catch(() => {})
		.then(() => {
			over = true;
			if (mine === latest) delete root.dataset.wearing;
		});
	try {
		await transition.ready;
		if (fly === undefined) spread(from as Point);
		else await fly(() => over || mine !== latest);
	} catch {
		// A second pick cuts the first one's way short, and a hidden page has none: neither is a failure.
	}
	await finished;
}

const CURRENT = ["current"] as const;

/** Whether the person's pattern is known yet; until then it reads as none. */
export const useWornKnown = (): boolean => useHeld(MyPreferences, { key: Worn.name }, CURRENT).kind === "ready";

/** For the page's life: it wears the person's pattern, once that is known. */
export function WearingHold() {
	const [worn] = usePreference(Worn);
	const known = useWornKnown();
	useLayoutEffect(() => {
		// A pattern just picked is the preference before the browser has its picture of the old dress: not yet.
		if (known && worn !== awaited) dress(worn);
	}, [known, worn]);
	return null;
}

/** The pattern worn (0: none), and how to wear another: shown at once, then saved; a refusal puts the old one back. */
export function useWearing() {
	const [worn, set] = usePreference(Worn);
	const action = useAction();
	const { run } = action;
	const wear = useCallback(
		(pattern: number, from: Point | Throw) => {
			if (pattern === worn) return;
			underway = dressFrom(pattern, from);
			run(async (ctx: Context) => {
				try {
					await set(pattern, ctx);
				} catch (error) {
					dress(worn);
					throw error;
				}
			});
		},
		[run, set, worn],
	);
	return { worn, wear, error: action.error };
}
