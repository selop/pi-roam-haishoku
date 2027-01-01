// A page of a throwaway Pi Roam as a picture: its recorded markup and rules (scenes.ts), dressed by the very style
// sheet the page around the booklet would wear, laid out and drawn by the browser. An SVG picture is a document of its
// own: it runs no script, asks for nothing, and shares no style with the page. So its fonts have to be in it.

import type { Ctx } from "@earendil-works/pi-roam/v1";
import { type Outfit, type Scheme, styleOf } from "../patterns/theme.ts";
import { SCENES, type SceneName, Scenes, TALL } from "../scenes/scenes.ts";

const escaped = (text: string): string => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;");

function base64(bytes: Uint8Array): string {
	let text = "";
	for (const byte of bytes) text += String.fromCharCode(byte);
	return btoa(text);
}

/** Runs a call on the server's objects, and throws what it refuses. */
export type Ask = <T>(call: (ctx: Ctx) => Promise<T>) => Promise<T>;

/** The faces of `fonts` as the page has them, their files within. */
async function facesOf(fonts: readonly string[]): Promise<string> {
	const faces: Promise<string>[] = [];
	let left = false;
	addEventListener("pagehide", () => {
		left = true;
	});
	for (const sheet of document.styleSheets)
		for (const rule of sheet.cssRules) {
			if (!(rule instanceof CSSFontFaceRule)) continue;
			const said = (name: string) => rule.style.getPropertyValue(name);
			const file = /url\(["']?([^"')]+)/.exec(said("src"))?.[1];
			if (file === undefined || !fonts.includes(said("font-family").replaceAll(/["']/g, ""))) continue;
			// Of a family's files only the one with the letters in it: the scenes have no others, and nothing slanted.
			if (said("font-style") === "italic" || !/^$|\bU\+20-7E\b/i.test(said("unicode-range"))) continue;
			faces.push(
				fetch(new URL(file, sheet.href ?? location.href))
					.then((answer) => answer.arrayBuffer())
					.catch((error) => {
						// A page that is left, as by a reload, has its fetches cut off: no failure, and nobody waits any more.
						if (left) return new Promise<never>(() => {});
						throw error;
					})
					.then((font) => {
						const source = `src:url(data:font/woff2;base64,${base64(new Uint8Array(font))});`;
						return rule.cssText.replace(/src:[^;]+;/, source);
					}),
			);
		}
	return (await Promise.all(faces)).join("");
}

const kept = new Map<string, Promise<unknown>>();

/** What `make` answers, asked for once in the page's life; again only after it failed. */
function once<T>(name: string, make: () => Promise<T>): Promise<T> {
	const known = kept.get(name) as Promise<T> | undefined;
	if (known !== undefined) return known;
	const made = make();
	kept.set(name, made);
	made.catch(() => kept.delete(name));
	return made;
}

/** The scenes that look like the page around the booklet: Ultimate's look has a measure of its own. */
export const lookHere = () =>
	getComputedStyle(document.documentElement).getPropertyValue("--u-cell") === "" ? "plain" : "ultimate";

/** What `scene` is made of, from the server; asked for ahead, its picture needn't wait for it. */
export function partsOf(ask: Ask, scene: SceneName) {
	const look = lookHere();
	return Promise.all([
		once(look, async () => {
			const shared = await ask(async (ctx) => (await ctx.get(Scenes, {})).shared({ look }, ctx));
			return { ...shared, faces: await facesOf(shared.fonts) };
		}),
		once(`${look} ${scene}`, () => ask(async (ctx) => (await ctx.get(Scenes, {})).page({ look, scene }, ctx))),
	]);
}

/** The next frame: what took long before it and what does after it hold up one each, not one together. */
export const frame = () => new Promise(requestAnimationFrame);

/** The page `scene` dressed in `outfit`, `width` pixels wide. */
export async function pictureOf(
	ask: Ask,
	scene: SceneName,
	outfit: Outfit,
	scheme: Scheme,
	width: number,
): Promise<HTMLCanvasElement> {
	const [{ attributes, css, faces }, markup] = await partsOf(ask, scene);
	// Safari leaves out what waits to be scrolled to (`content-visibility`), also where it is in sight.
	// Laid out larger, not scaled: Safari leaves what is positioned behind when a picture's content is scaled.
	const height = Math.round(width * TALL);
	const zoom = width / SCENES[scene];
	const high = `${height / zoom}px`;
	const style =
		faces +
		css.replaceAll(/100[dsl]?vh/g, high) +
		`:root{color-scheme:${scheme}}*{animation:none!important;transition:none!important;content-visibility:visible!important}` +
		`html{display:block;zoom:${zoom};height:${high};background:var(--semantic-color-background-canvas)}` +
		styleOf(outfit);
	const swatch = outfit.colors.map((color) => `<span style="background:${color}"></span>`).join("");
	const svg =
		`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" ${attributes} data-color-scheme="${scheme}">` +
		`<style>${escaped(style)}</style><foreignObject width="100%" height="100%">` +
		`<html xmlns="http://www.w3.org/1999/xhtml">${markup.replace("SWATCH", swatch)}</html></foreignObject></svg>`;
	const image = new Image();
	image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
	await image.decode();
	await frame();
	const canvas = document.createElement("canvas");
	canvas.width = width;
	canvas.height = height;
	canvas.getContext("2d")!.drawImage(image, 0, 0);
	return canvas;
}
