// The pages of Pi Roam the booklet shows, and which pattern is shown on which: the more colours, the more parts the
// page has to wear them (theme.ts). They were recorded (scene/record.js); the server keeps them, and a page asks for one
// as the booklet needs it.

import { arr, method, obj, oneOf, Server, str } from "@earendil-works/pi-roam/v1";
import { colorsPlugin } from "./plugin.ts";
import { OPENINGS, openingOf } from "./sections.ts";

/** Every scene, and how wide its window is laid out: a page of many parts needs room, one of few has larger words. */
export const SCENES = {
	/** A project's start page. */
	start: 620,
	chat: 620,
	/** A chat with the changes to the right of it, or below. */
	beside: 720,
	below: 700,
	/** With a terminal too: below the chat, or below the changes. */
	bench: 800,
	stack: 800,
	/** With a file too: four parts, two ways. */
	studio: 860,
	wall: 860,
} as const;

export type SceneName = keyof typeof SCENES;

/** A window's height for its width: a page's room for it. */
export const TALL = 1.284;

const BY_COLORS: readonly (readonly [SceneName, SceneName])[] = [
	["start", "chat"],
	["beside", "below"],
	["bench", "stack"],
	["studio", "wall"],
];

/** The scene for `pattern` of `count` colours: never the one on the page across, and the other way round overleaf. */
export function sceneOf(pattern: number, count: number): SceneName {
	const opening = openingOf(pattern);
	const shown = OPENINGS[opening];
	const side = shown?.kind === "patterns" ? shown.patterns.indexOf(pattern) : 0;
	return BY_COLORS[Math.min(BY_COLORS.length - 1, Math.max(0, count - 3))]![(opening + side) % 2]!;
}

/** The two looks a page can have: Pi Roam's own, and Ultimate's. */
export const LookName = oneOf("plain", "ultimate");

/** The recorded scenes, for whoever is signed in: nothing in them is of this Pi. */
export const Scenes = colorsPlugin.remote("scenes", {
	version: 1,
	params: {},
	hostAddress: () => Server(),
	admission: obj({}),
	methods: {
		/** What the scenes of a look share: the root's attributes, the fonts and the style rules. */
		shared: method(obj({ look: LookName }), obj({ attributes: str(), fonts: arr(str()), css: str() })),
		/** A scene's markup. */
		page: method(
			obj({ look: LookName, scene: oneOf(...(Object.keys(SCENES) as [SceneName, ...SceneName[]])) }),
			str(),
		),
	},
});
