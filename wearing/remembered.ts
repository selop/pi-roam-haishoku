// The style sheet this browser wore last, kept so that a page starts in it: the head script puts it on before the first
// paint, long before the person's preference is known. A hint only; the preference replaces it (wearing.ts). The sheet is
// a constructed one, as Pi Roam's content security policy refuses a `<style>` made by a script.

import { colorsPlugin } from "../plugin.ts";

/** Where its text is kept in the browser's storage, and the page's one sheet on `globalThis`. */
export const REMEMBERED = colorsPlugin.id("style");

export const HEAD_SCRIPT = `(() => {
	try {
		const css = localStorage.getItem(${JSON.stringify(REMEMBERED)});
		if (!css) return;
		const sheet = new CSSStyleSheet();
		sheet.replaceSync(css);
		document.adoptedStyleSheets.push(sheet);
		globalThis[${JSON.stringify(REMEMBERED)}] = sheet;
	} catch {
		// No storage: the page starts undressed.
	}
})();`;
