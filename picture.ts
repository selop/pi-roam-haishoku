// A page of a throwaway Pi Roam as a picture: its recorded markup and rules (scene/), dressed by the very style
// sheet the page around the booklet would wear, laid out and drawn by the browser. An SVG picture is a document of its
// own: it runs no script, asks for nothing, and shares no style with the page. So its fonts have to be in it.

import { WINDOW } from "./preview.ts";
import PLAIN from "./scene/plain.ts";
import ULTIMATE from "./scene/ultimate.ts";
import { type Scheme, styleOf } from "./theme.ts";

const escaped = (text: string): string => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;");

function base64(bytes: Uint8Array): string {
	let text = "";
	for (const byte of bytes) text += String.fromCharCode(byte);
	return btoa(text);
}

type Scene = typeof PLAIN;

/** The font faces `scene` is set in, as the page has them, their files within. */
async function facesOf(scene: Scene): Promise<string> {
	const faces: Promise<string>[] = [];
	for (const sheet of document.styleSheets)
		for (const rule of sheet.cssRules) {
			if (!(rule instanceof CSSFontFaceRule)) continue;
			const said = (name: string) => rule.style.getPropertyValue(name);
			const file = /url\(["']?([^"')]+)/.exec(said("src"))?.[1];
			if (file === undefined || !scene.fonts.includes(said("font-family").replaceAll(/["']/g, ""))) continue;
			// Of a family's files only the one with the letters in it: the scene has no others, and nothing slanted.
			if (said("font-style") === "italic" || !/^$|\bU\+20-7E\b/i.test(said("unicode-range"))) continue;
			faces.push(
				fetch(new URL(file, sheet.href ?? location.href))
					.then((answer) => answer.arrayBuffer())
					.then((font) => {
						const source = `src:url(data:font/woff2;base64,${base64(new Uint8Array(font))});`;
						return rule.cssText.replace(/src:[^;]+;/, source);
					}),
			);
		}
	return (await Promise.all(faces)).join("");
}

/** The scene that looks like the page around the booklet, set in its fonts: Ultimate's look has a measure of its own. */
async function choose(): Promise<{ readonly scene: Scene; readonly faces: string }> {
	const ultimate = getComputedStyle(document.documentElement).getPropertyValue("--u-cell") !== "";
	const scene: Scene = ultimate ? ULTIMATE : PLAIN;
	return { scene, faces: await facesOf(scene) };
}

let chosen: ReturnType<typeof choose> | undefined;

/** Pi Roam's page dressed in `colors`, `width` pixels wide. */
export async function pictureOf(colors: readonly string[], scheme: Scheme, width: number): Promise<HTMLCanvasElement> {
	chosen ??= choose();
	const { scene, faces } = await chosen;
	const { attributes, css, markup } = scene;
	// Safari leaves out what waits to be scrolled to (`content-visibility`), also where it is in sight.
	// Laid out larger, not scaled: Safari leaves what is positioned behind when a picture's content is scaled.
	const height = Math.round((width * WINDOW.height) / WINDOW.width);
	const zoom = width / WINDOW.width;
	const high = `${WINDOW.height}px`;
	const style =
		faces +
		css.replaceAll(/100[dsl]?vh/g, high) +
		`:root{color-scheme:${scheme}}*{animation:none!important;transition:none!important;content-visibility:visible!important}` +
		`html{display:block;zoom:${zoom};height:${high};background:var(--semantic-color-background-canvas)}` +
		styleOf(colors);
	const swatch = colors.map((color) => `<span style="background:${color}"></span>`).join("");
	const svg =
		`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" ${attributes} data-color-scheme="${scheme}">` +
		`<style>${escaped(style)}</style><foreignObject width="100%" height="100%">` +
		`<html xmlns="http://www.w3.org/1999/xhtml">${markup.replace("SWATCH", swatch)}</html></foreignObject></svg>`;
	const image = new Image();
	image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
	await image.decode();
	const canvas = document.createElement("canvas");
	canvas.width = width;
	canvas.height = height;
	canvas.getContext("2d")!.drawImage(image, 0, 0);
	return canvas;
}
