// The booklet and what it does to the page, as a person meets them: the real plugin on a real server, in a real browser.
// Full pages, as the cases are about a reload, about the page around the booklet and about presses while that changes.

import assert from "node:assert/strict";
import { chmod, cp, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { after, it, type TestContext } from "node:test";
import { setTimeout } from "node:timers/promises";
import { type Ctx, BACKGROUND_CONTEXT as context, type PiRoamPrincipal, until } from "@earendil-works/pi-roam/v1";
import { MyPreferences } from "@earendil-works/pi-roam/v1/preferences";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { Layout } from "../booklet/sections.ts";
import { bookOutfit } from "../patterns/outfits.ts";
import { OwnPatterns } from "../patterns/own.ts";
import { groundsOf, lookOf, PLACES } from "../patterns/theme.ts";
import { Worn } from "../wearing/preferences.ts";

const ROOT = join(import.meta.dirname, "..");
const made = await mkdtemp(join(tmpdir(), "color-combinations-"));

// A copy without Pi Roam in its node_modules: Pi Roam 1.12.0 takes its own files for the plugin's when they lie in the
// plugin's folder, and builds nothing that imports them.
const PLUGIN = join(made, "plugin");
const LEFT_OUT = new Set([".git", "docs", "node_modules", "test"]);
await cp(ROOT, PLUGIN, { recursive: true, filter: (path) => path === ROOT || !LEFT_OUT.has(basename(path)) });
for (const part of ["package.json", "build"])
	await cp(join(ROOT, "node_modules/three", part), join(PLUGIN, "node_modules/three", part), { recursive: true });

// Pi Roam starts its Chromium without a GPU, and so without WebGL: the same one, told to draw that by itself. Without any
// it is Pi Roam that fails each case, saying so. What it starts is read as its testing API loads.
const API = import.meta.resolve("@earendil-works/pi-roam/v1/testing");
const { chromiumPath } = await import(new URL("./testing/chromium-path.js", API).href);
const chromium: string | undefined = chromiumPath();
if (chromium !== undefined) {
	process.env.CHROMIUM_BIN = join(made, "chromium");
	const start = `exec '${chromium}' --use-angle=swiftshader --enable-unsafe-swiftshader "$@"`;
	await writeFile(process.env.CHROMIUM_BIN, `#!/bin/sh\n${start}\n`);
	await chmod(process.env.CHROMIUM_BIN, 0o755);
}
const { openPage, owner, targetPath, TEST_MODEL_PROVIDER, testModelProvider, thingsStore } = await import(
	"@earendil-works/pi-roam/v1/testing"
);
after(() => rm(made, { recursive: true, force: true }));

/** A case takes ten seconds: one that hangs ends before the whole run is cut off, and says what it waits for. */
const LIMIT = { timeout: 60_000 };

/** What tells a pattern worn from every other: the page's strongest color. */
const LEAD = "--semantic-color-background-fill-primary";

/**
 * What the page runs before its own scripts. `frames` and `saves`, of preferences, can be held back, so that what flies
 * stays in the air and what is saved stays under way for as long as a case needs; all else goes on, as a link that says
 * nothing is closed after a while. `wears` is every color the page wore, in order;
 * `presses` are all presses, those the plugin hands on too.
 */
const WATCH = `{
	const gate = (on, name, held, meant = () => true) => {
		const go = on[name];
		const gate = { holds: false, held };
		on[name] = function (...args) {
			return gate.holds && meant(...args) ? held.push(() => go.apply(this, args)) : go.apply(this, args);
		};
		// The first \`count\`, or all, and from then on those that come.
		gate.release = (count) => {
			if (count === undefined) gate.holds = false;
			for (const each of held.splice(0, count ?? held.length)) each();
		};
		return gate;
	};
	const frame = requestAnimationFrame;
	window.frames = gate(window, "requestAnimationFrame", []);
	// Those asked for before come once more.
	frames.hold = () => {
		frames.holds = true;
		return new Promise((done) => frame(done));
	};
	const text = (data) => (typeof data === "string" ? data : new TextDecoder().decode(data));
	window.saves = gate(WebSocket.prototype, "send", [], (data) => text(data).includes('"value":'));
	window.wears = [];
	new MutationObserver(() => {
		const color = getComputedStyle(document.documentElement).getPropertyValue("${LEAD}");
		if (color !== wears.at(-1)) wears.push(color);
	}).observe(document, { attributeFilter: ["data-color-scheme"], subtree: true });
	window.presses = [];
	for (const type of ["pointerdown", "pointerup", "click"])
		addEventListener(type, ({ target }) => void presses.push(type + " on " + target.localName), true);
	addEventListener("pointermove", () => { window.pointed = true; });
}`;

type Point = { readonly x: number; readonly y: number };

/** The button under the book that wears `pattern`. */
const button = (pattern: number) => `[aria-label^="Wear pattern ${String(pattern).padStart(3, "0")}"]`;
const leadOf = (pattern: number): string => lookOf(bookOutfit(pattern)!, "light").page[LEAD]!;
/** The patterns on the pages of `opening`. */
const pagesAt = (opening: number) => new Layout([]).pagesOf(opening).map(({ pattern }) => pattern);

// What a page is asked: the patterns of the opening its book is at, whether the person's pattern is known to be this one,
// whether the button that deletes one of their own asks if they are sure, and whether nothing flies any more.
const SHOWN = `[...document.querySelectorAll('[aria-label^="Wear pattern"]')].map((one) => parseInt(one.ariaLabel.slice(13)))`;
const wornIs = (pattern: number) => `document.querySelector('${button(pattern)}')?.ariaPressed === "true"`;
const SURE = `document.querySelector("dialog [data-sure]")?.dataset.sure === "true"`;
const LANDED = "document.documentElement.dataset.wearing === undefined";

/** A page with the plugin and some more; for one who wants it `still` nothing flies. */
async function opened(t: TestContext, { still = false, plugins = [] as readonly string[] } = {}) {
	const viewport = { width: 1000, height: 700, phone: false };
	const page = await openPage({ plugins: [PLUGIN, ...plugins], as: owner, viewport }, context);
	const { browser, server } = page;
	// Also after a case that failed: what is left open would keep the run from ending.
	t.after(async () => {
		await page.close(context);
		assert.deepEqual([...browser.errors, ...server.errors], []);
	});
	const client = await server.client(page.as, context);
	const features = [
		{ name: "prefers-color-scheme", value: "light" },
		{ name: "prefers-reduced-motion", value: still ? "reduce" : "no-preference" },
	];
	await browser.call("Emulation.setEmulatedMedia", { features });
	await browser.call("Page.addScriptToEvaluateOnNewDocument", { source: WATCH });
	const mouse = (type: string, { x, y }: Point, buttons = 0) =>
		browser.call("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons, clickCount: 1 });
	const hold = async (from: Point, to: Point) => {
		await mouse("mouseMoved", from);
		await mouse("mousePressed", from, 1);
		for (const share of [0.1, 0.4, 0.7, 1])
			await mouse("mouseMoved", { x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share }, 1);
	};
	/** Runs `work` as the person on another device. */
	const elsewhere = <T>(work: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>): Promise<T> => client.root(work, context);
	let moves = 0;
	return {
		...page,
		elsewhere,
		wear: (pattern: number) =>
			elsewhere(async (ctx) =>
				(await ctx.get(MyPreferences, { key: Worn.name })).set({ version: 1, value: pattern }, ctx),
			),
		/** Opens the booklet, and waits until its buttons lie where they stay. */
		openBook: async () => {
			await page.open("/?modal=selop.color-combinations.book");
			await browser.settled("dialog");
		},
		/** Asks again and again, where nothing tells. */
		until: async (is: () => Promise<boolean>) => {
			while (!(await is())) await setTimeout(20, undefined, { signal: t.signal });
		},
		middleOf: async (selector: string): Promise<Point> => {
			const { x, y, width, height } = await browser.box(selector);
			return { x: Math.round(x + width / 2), y: Math.round(y + height / 2) };
		},
		press: async (point: Point) => {
			await mouse("mouseMoved", point);
			await mouse("mousePressed", point, 1);
			await mouse("mouseReleased", point);
		},
		/** Presses at `from` and moves to `to`, where the button stays down until `release`. */
		hold,
		release: (at: Point) => mouse("mouseReleased", at),
		drag: async (from: Point, to: Point) => {
			await hold(from, to);
			await mouse("mouseReleased", to);
		},
		/** Fingers that came or moved, each at its place in the list; none: all are lifted. */
		fingers: (type: "touchStart" | "touchMove" | "touchEnd", ...points: readonly Point[]) =>
			browser.call("Input.dispatchTouchEvent", { type, touchPoints: points.map((point, id) => ({ ...point, id })) }),
		/** How the book shows the pointer at `point`: "pointer" on a pattern, "grab" where a press turns the leaf. */
		cursorAt: async ({ x, y }: Point): Promise<string> => {
			await browser.evaluate("void (window.pointed = false)");
			// Never where it is already: that would be no move.
			await mouse("mouseMoved", { x: x + (moves++ % 2), y });
			await browser.wait("pointed");
			return browser.evaluate(`document.querySelector("dialog > canvas + canvas").style.cursor`);
		},
		/** The patterns of the opening the book goes to from `before`. */
		turnedFrom: async (before: number): Promise<readonly number[]> => {
			await browser.wait(`${SHOWN}.join() !== "${pagesAt(before)}"`);
			return browser.evaluate(SHOWN);
		},
	};
}

it("keeps each change of a color, and deletes a pattern at the second press only", LIMIT, async (t) => {
	const page = await opened(t, { still: true });
	const { browser, elsewhere } = page;
	const pattern = await elsewhere(async (ctx) =>
		(await ctx.get(OwnPatterns, {})).make({ colors: ["#c65f10", "#006c92", "#f9b900"], like: 0 }, ctx),
	);
	await page.wear(pattern);
	await page.openBook();
	const FIELD = `document.querySelector('dialog input[type="color"]')`;
	const value = () => browser.evaluate<string>(`${FIELD}.value`);

	// Right before a reload.
	await browser.type('dialog input[type="text"]', "#12c48b");
	assert.equal(await value(), "#12c48b");
	await browser.reload();
	await browser.wait(FIELD);
	assert.equal(await value(), "#12c48b");

	// In one go: the first is still being saved as the second comes.
	await browser.evaluate(`{
		const pick = (color) => {
			Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(${FIELD}, color);
			${FIELD}.dispatchEvent(new Event("input", { bubbles: true }));
		};
		pick("#aa1122");
		${FIELD}.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
		pick("#2211aa");
	}`);
	const kept = () =>
		elsewhere(async (ctx) => {
			const { patterns } = await ctx.get(OwnPatterns, {});
			return until(patterns, () => true, ctx);
		});
	// A page that lost the second shows the first again.
	await page.until(async () => (await value()) !== "#2211aa" || (await kept())[0]!.colors[0] === "#2211aa");
	assert.equal(await value(), "#2211aa");

	await page.press(await page.middleOf("dialog [data-sure]"));
	await page.until(async () => (await kept()).length === 0 || (await browser.evaluate(SURE)));
	assert.equal((await kept()).length, 1, "the first press only asks");
	await page.press(await page.middleOf("dialog [data-sure]"));
	await page.until(async () => (await kept()).length === 0);
});

it("wears the later of two patterns picked quickly, also when the first is saved after that", LIMIT, async (t) => {
	const page = await opened(t);
	const { browser } = page;
	await page.openBook();
	await browser.wait(`document.querySelector('${button(2)}')`);
	const [first, second] = [await page.middleOf(button(1)), await page.middleOf(button(2))];
	await browser.evaluate("void (saves.holds = true)");
	await page.press(first);
	await browser.wait("saves.held.length === 1");
	await page.press(second);
	await browser.wait(`wears.at(-1) === "${leadOf(2)}" && ${LANDED}`);

	await browser.evaluate("saves.release(1)");
	await browser.wait(wornIs(1));
	await browser.evaluate("saves.release()");
	await browser.wait(wornIs(2));
	const wears = await browser.evaluate<string[]>("wears");
	assert.deepEqual(wears.slice(wears.indexOf(leadOf(2))), [leadOf(2)], "worn from the second on");
	await browser.reload();
	await browser.wait(wornIs(2));
});

/** Where the open book lies, once it does: a pattern on each page, and the paper below the right one. */
async function lying(page: Awaited<ReturnType<typeof opened>>) {
	// Each page has its button right below it.
	await page.browser.settled('[aria-label^="Make pattern 002"]');
	const left = await page.middleOf('[aria-label^="Make pattern 001"]');
	const right = await page.middleOf('[aria-label^="Make pattern 002"]');
	const wide = right.x - left.x;
	const y = Math.round(right.y - wide * 0.7);
	const pattern = { x: right.x, y };
	const over = (point: Point, cursor: string) => page.until(async () => (await page.cursorAt(point)) === cursor);
	await over(pattern, "pointer");
	return {
		...{ wide, pattern, over, other: { x: left.x, y } },
		paper: { x: right.x, y: Math.round(right.y - wide * 0.15) },
	};
}

it("turns a page pressed or dragged, and wears a pattern pressed in the book", LIMIT, async (t) => {
	const page = await opened(t);
	const { browser } = page;
	await page.openBook();
	const { wide, pattern, paper, over } = await lying(page);
	await page.drag(pattern, { x: pattern.x - wide * 1.6, y: pattern.y });
	assert.deepEqual(await page.turnedFrom(1), pagesAt(2), "dragged");
	await over(pattern, "pointer");
	await over(paper, "grab");
	await page.press(paper);
	assert.deepEqual(await page.turnedFrom(2), pagesAt(3), "pressed beside the pattern");

	// A section pressed twice is turned to once: the leaves on their way there stay in the air.
	const march = await page.middleOf("nav > :nth-child(3)");
	await browser.evaluate("frames.hold()");
	await page.press(march);
	assert.deepEqual(await page.turnedFrom(3), pagesAt(7));
	await page.press(march);
	assert.equal(await page.cursorAt(pattern), "grab", "no pattern can be pressed under leaves in the air");
	await browser.evaluate("frames.release()");

	// While its colors fly the page is a picture, and the presses on it are handed on.
	await over(pattern, "pointer");
	await page.press(pattern);
	await browser.wait(`document.documentElement.dataset.wearing === "flies"`);
	await browser.evaluate("frames.hold()");
	await browser.evaluate("void (window.presses = [])");
	await page.press(await page.middleOf('[aria-label="Page on"]'));
	assert.deepEqual(await page.turnedFrom(7), pagesAt(8), "a button pressed");
	await page.press(pattern);
	assert.deepEqual(await page.turnedFrom(8), pagesAt(9), "the book pressed");
	assert.deepEqual(await browser.evaluate("presses"), [
		...["pointerdown on html", "pointerup on html", "click on html", "click on button"],
		// From there on the book holds the pointer.
		...["pointerdown on html", "pointerdown on canvas", "pointerup on canvas", "click on canvas"],
	]);
	await browser.evaluate("frames.release()");
	await browser.wait(`wears.at(-1) === "${leadOf(pagesAt(7)[1]!)}" && ${LANDED}`);
});

it("hears of a release outside the book, and turns a page with one finger", LIMIT, async (t) => {
	const page = await opened(t);
	const { browser } = page;
	await page.openBook();
	const { wide, pattern, other, over } = await lying(page);
	// Straight down, as a leaf would come along otherwise.
	await page.drag(pattern, { ...pattern, y: (await page.middleOf("nav")).y });
	assert.equal(await page.cursorAt(other), "pointer", "nothing is held any more");

	const half = { x: pattern.x - wide * 0.5, y: pattern.y };
	await page.fingers("touchStart", pattern);
	await page.fingers("touchMove", half);
	await page.fingers("touchStart", half, other);
	await page.fingers("touchMove", { x: pattern.x - wide * 1.4, y: pattern.y }, other);
	await page.fingers("touchEnd");
	assert.deepEqual(await page.turnedFrom(1), pagesAt(2));

	// A leaf half turned lies down as the book is turned the other way: letting go of it turns nothing.
	await over(pattern, "pointer");
	// Far enough that it would fall over.
	const far = { x: pattern.x - wide, y: pattern.y };
	await page.hold(pattern, far);
	await browser.call("Input.dispatchKeyEvent", { type: "keyDown", key: "ArrowLeft", code: "ArrowLeft" });
	assert.deepEqual(await page.turnedFrom(2), pagesAt(1));
	await page.release(far);
	await over(pattern, "pointer");
	assert.deepEqual(await browser.evaluate(SHOWN), pagesAt(1), "the buttons are those of the pages open");
});

it("shows a picture of Pi Roam on a page, in place of the shapes", LIMIT, async (t) => {
	const page = await opened(t, { still: true });
	const { browser } = page;
	// The pictures wait, so that the page is seen without one first.
	await browser.call("Page.addScriptToEvaluateOnNewDocument", {
		source: `{
			const { decode } = HTMLImageElement.prototype;
			window.pictures = [];
			window.held = new Promise((go) => { window.showPictures = go; });
			HTMLImageElement.prototype.decode = function () {
				pictures.push(this);
				return held.then(() => decode.call(this));
			};
		}`,
	});
	await page.openBook();
	const { wide, pattern } = await lying(page);
	// Aside, where the pointer raises no colors.
	await page.cursorAt({ x: 5, y: 5 });
	const clip = { x: pattern.x - wide / 4, y: pattern.y - wide / 4, width: wide / 2, height: wide / 2, scale: 1 };
	const seen = async () => ((await browser.call("Page.captureScreenshot", { clip })) as { data: string }).data;
	let shapes = await seen();
	await page.until(async () => {
		const before = shapes;
		await setTimeout(200);
		shapes = await seen();
		return shapes === before;
	});
	await browser.wait("pictures.length > 0");
	assert.equal(await seen(), shapes, "nothing else changes the page");
	await browser.evaluate("showPictures()");
	await page.until(async () => (await seen()) !== shapes);
});

it("finds each part of Pi Roam that a color is for, in a chat with its panes open", LIMIT, async (t) => {
	const page = await opened(t, { still: true, plugins: [TEST_MODEL_PROVIDER] });
	const { browser, server, as } = page;
	const things = await thingsStore(server.host, context);
	const provider = await testModelProvider(server, { workspace: things.pi, by: as, script: ["Understood."] }, context);
	const workspace = await things.makeWorkspace(
		{
			kind: SessionWorkspace.name,
			workspace: things.pi,
			name: "Chat",
			input: { model: { provider, model: "faux-1", thinking: "off" }, location: null },
			by: { kind: "person", person: as.person },
		},
		context,
	);
	// Of seven colors, one for each part.
	const outfit = bookOutfit(2)!;
	await page.wear(2);
	const says = (words: string) => browser.wait(`document.body.innerText.includes(${JSON.stringify(words)})`);
	const openBeside = (pane: string) =>
		page.open(targetPath([things.pi, workspace], { kind: "workspace", workspace }, undefined, ["~side", pane]));
	/** The ground each part has on the page: the first in sight. */
	const grounds = () =>
		browser.evaluate<Record<string, string | undefined>>(`Object.fromEntries(
			Object.entries(${JSON.stringify(PLACES)}).map(([part, place]) => {
				const seen = [...document.querySelectorAll(place)].find((one) => one.checkVisibility());
				const ground = seen && getComputedStyle(seen).getPropertyValue("--semantic-color-background-canvas");
				return [part, ground ?? "nothing is at " + place];
			}))`);

	browser.allowWarnings("Pi Roam's own Changes pane reads `comments` and never uses it");
	await openBeside("pi.vcs.changes");
	await browser.type('[contenteditable][aria-label="Message"]', "Hello");
	await browser.enter();
	await says("Understood.");
	const chat = await grounds();
	await openBeside("pi.terminals.pane");
	await says("No terminals in this session");
	const { terminals } = await grounds();
	await openBeside("pi.files.pane");
	await says("This folder is empty.");
	const { files } = await grounds();
	const dressed = Object.fromEntries(outfit.homes.map((home, at) => [home, groundsOf(outfit, "light")[at]]));
	assert.deepEqual({ ...chat, terminals, files, page: dressed.page }, dressed);
});
