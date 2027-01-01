// A person's own patterns, kept by the server for them alone (own.server.ts): each its colours by the part they dress
// (`ORDER` in theme.ts), and the page of the book it was copied from.

import { arr, int, method, obj, PersonId, Server, type Static, str } from "@earendil-works/pi-roam/v1";
import { colorsPlugin } from "./plugin.ts";

/** How many colours one has: the first three parts are always dressed, and there are seven. */
export const FEWEST = 3;
export const MOST = 7;

/** How many a person can keep. */
export const LIMIT = 20;

const Colors = arr(str({ pattern: "^#[0-9a-f]{6}$" }), { min: FEWEST, max: MOST });

export const OwnPattern = obj({
	/** Its number, never given twice: when it was made, in ms, so far above every number of the book (`Worn` has either). */
	pattern: int(),
	colors: Colors,
	/** The pattern of the book it began as, whose page it goes on looking like; 0 is none. */
	like: int(),
});
export type OwnPattern = Static<typeof OwnPattern>;

/** The signed-in person's own patterns, the oldest first. */
export const OwnPatterns = colorsPlugin.remote("own", {
	version: 1,
	params: {},
	hostAddress: () => Server(),
	admission: obj({ person: PersonId }),
	state: { patterns: arr(OwnPattern) },
	methods: {
		/** Keeps a new one and answers its number; refused at `LIMIT`. */
		make: method(obj({ colors: Colors, like: int({ min: 0 }) }), int()),
		/** Gives one other colours; nothing for one that is gone, so that no late change brings it back. */
		change: method(obj({ pattern: int(), colors: Colors })),
		remove: method(obj({ pattern: int() })),
	},
});
