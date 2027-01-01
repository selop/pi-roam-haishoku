// The person's own patterns as the page has them: what the server keeps, with the changes made here on top until those are
// saved. A colour being picked changes many times a second: each change shows at once, and is saved when it rests.

import { BACKGROUND_CONTEXT, type Ctx } from "@earendil-works/pi-roam/v1";
import { useAction, useHeld, useHost } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useLayoutEffect, useMemo, useSyncExternalStore } from "react";
import { bookOutfit, ownOutfit, type Start } from "./outfits.ts";
import { type OwnPattern, OwnPatterns } from "./own.ts";
import type { Outfit } from "./theme.ts";

/** How long a colour has to rest before it is saved, in ms. */
const RESTS = 500;

/** What the server keeps; none until it is known. */
let kept: readonly OwnPattern[] | undefined;
/** The colours changed here and not saved yet, by pattern. */
const changed = new Map<number, readonly string[]>();
let shown: readonly OwnPattern[] | undefined;
const readers = new Set<() => void>();

function show(): void {
	shown = kept?.map((one) => {
		const colors = changed.get(one.pattern);
		if (colors === undefined) return one;
		// The same as long as it has the same colours: what is made of one is kept by it.
		const before = shown?.find(({ pattern }) => pattern === one.pattern);
		return before !== undefined && `${before.colors}` === `${colors}` ? before : { ...one, colors: [...colors] };
	});
	for (const reader of readers) reader();
}

function onChange(reader: () => void) {
	readers.add(reader);
	return () => {
		readers.delete(reader);
	};
}

/** The person's own patterns, the oldest first; none until they are known. */
export const useMine = (): readonly OwnPattern[] | undefined => useSyncExternalStore(onChange, () => shown);

/** What `pattern` is as it is worn, one of the book's or the person's; none for 0 and for one that is gone. */
export function outfitOf(pattern: number): Outfit | undefined {
	const own = shown?.find((one) => one.pattern === pattern);
	return own === undefined ? bookOutfit(pattern) : ownOutfit(own);
}

const PATTERNS = ["patterns"] as const;

/** For the page's life: follows what the server keeps. */
export function useKept(): void {
	const hold = useHeld(OwnPatterns, {}, PATTERNS);
	const patterns = hold.kind === "ready" ? hold.held.data.patterns : undefined;
	useLayoutEffect(() => {
		if (patterns === undefined) return;
		kept = patterns;
		show();
	}, [patterns]);
}

/** Makes, changes and removes the person's own patterns. */
export function useMaking() {
	const host = useHost();
	const { overlap, error } = useAction();
	const making = useMemo(() => {
		type Own = Awaited<ReturnType<typeof ownIn>>;
		const ownIn = (ctx: Ctx) => ctx.get(OwnPatterns, {});
		const call = <T>(work: (own: Own, ctx: Ctx) => Promise<T>) =>
			overlap(() => host.root(async (ctx) => work(await ownIn(ctx), ctx), BACKGROUND_CONTEXT));
		let makes = false;
		let resting: { readonly pattern: number; readonly timer: ReturnType<typeof setTimeout> } | undefined;

		const save = async () => {
			if (resting === undefined) return;
			const { pattern, timer } = resting;
			clearTimeout(timer);
			resting = undefined;
			const colors = changed.get(pattern);
			if (colors === undefined) return;
			await call((own, ctx) => own.change({ pattern, colors: [...colors] }, ctx));
			// Saved, or refused and as it was. Changed again meanwhile, the next time decides.
			if (changed.get(pattern) !== colors) return;
			changed.delete(pattern);
			show();
		};
		return {
			/** Keeps a new one; answers its number, or none where it was refused or pressed twice. */
			make: async ({ colors, like }: Start): Promise<number | undefined> => {
				if (makes) return undefined;
				makes = true;
				const made = await call((own, ctx) => own.make({ colors: [...colors], like }, ctx));
				makes = false;
				return made.kind === "done" ? made.value : undefined;
			},
			/** Gives `pattern` other colours, here at once. */
			change: (pattern: number, colors: readonly string[]) => {
				if (resting !== undefined && resting.pattern !== pattern) void save();
				clearTimeout(resting?.timer);
				changed.set(pattern, colors);
				resting = { pattern, timer: setTimeout(() => void save(), RESTS) };
				show();
			},
			save,
			remove: (pattern: number) => call((own, ctx) => own.remove({ pattern }, ctx)),
		};
	}, [host, overlap]);
	// Closed before a colour came to rest, or the page put away on a phone: it is saved now.
	useEffect(() => {
		const leave = () => void making.save();
		addEventListener("pagehide", leave);
		return () => {
			removeEventListener("pagehide", leave);
			leave();
		};
	}, [making]);
	return { ...making, error };
}
