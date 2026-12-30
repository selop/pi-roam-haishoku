// What the page wears: one style sheet, made from a pattern's colours. A pattern picked in the booklet shows
// at once, spreading from where it was pressed, and is then kept as the person's preference; every other page they have
// open follows that preference.

import type { Context } from "@earendil-works/pi-roam/v1";
import { MyPreferences } from "@earendil-works/pi-roam/v1/preferences";
import { useAction, useHeld } from "@earendil-works/pi-roam/v1/web";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { useCallback, useLayoutEffect, useSyncExternalStore } from "react";
import { hexesOf } from "./pages.ts";
import { Worn } from "./preferences.ts";
import { REMEMBERED } from "./remembered.ts";
import "./reveal.css";
import { type Scheme, styleOf } from "./theme.ts";

type Point = { readonly x: number; readonly y: number };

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

function dress(pattern: number): void {
	const colors = hexesOf(pattern);
	const css = colors.length === 0 ? "" : styleOf(colors);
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

/** Dresses the page in `pattern`, the new colours spreading from `from` over the old ones. */
function dressFrom(pattern: number, from: Point): void {
	if (lessMotion() || document.startViewTransition === undefined) {
		dress(pattern);
		return;
	}
	const root = document.documentElement;
	root.dataset.wearing = "";
	const transition = document.startViewTransition(() => dress(pattern));
	// A second pick cuts the first one's spreading short, which is no failure.
	transition.ready.then(
		() => {
			const far = Math.hypot(Math.max(from.x, innerWidth - from.x), Math.max(from.y, innerHeight - from.y));
			root.animate(
				{ clipPath: [`circle(0 at ${from.x}px ${from.y}px)`, `circle(${far}px at ${from.x}px ${from.y}px)`] },
				{ duration: 700, easing: "cubic-bezier(0.3, 0, 0.2, 1)", pseudoElement: "::view-transition-new(root)" },
			);
		},
		() => {},
	);
	transition.finished.finally(() => delete root.dataset.wearing);
}

const CURRENT = ["current"] as const;

/** Whether the person's pattern is known yet; until then it reads as none. */
export const useWornKnown = (): boolean => useHeld(MyPreferences, { key: Worn.name }, CURRENT).kind === "ready";

/** For the page's life: it wears the person's pattern, once that is known. */
export function WearingHold() {
	const [worn] = usePreference(Worn);
	const known = useWornKnown();
	useLayoutEffect(() => {
		if (known) dress(worn);
	}, [known, worn]);
	return null;
}

/** The pattern worn (0: none), and how to wear another: shown at once, then saved; a refusal puts the old one back. */
export function useWearing() {
	const [worn, set] = usePreference(Worn);
	const action = useAction();
	const { run } = action;
	const wear = useCallback(
		(pattern: number, from: Point) => {
			if (pattern === worn) return;
			dressFrom(pattern, from);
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
