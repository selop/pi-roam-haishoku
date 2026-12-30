// Records the Pi Roam page it runs in as a scene the booklet's pages show (scene/ultimate.ts, scene/plain.ts): its markup without what
// isn't seen, and the style rules that match in it. Run it in the page of a throwaway Pi whose projects, chats and people
// are made up, at least 768 px wide, wearing no pattern; it answers the file's text. See README.md, "The scene".

/** The text of every `url()` in `text` that is a file, put in its place. */
async function inlined(text, base) {
	let whole = text;
	for (const [url, , path] of text.matchAll(/url\((["']?)([^"')]+)\1\)/g)) {
		if (/^(data:|#)/.test(path)) continue;
		const file = await (await fetch(new URL(path, base))).text();
		whole = whole.replaceAll(url, `url("data:image/svg+xml,${encodeURIComponent(file.replace(/\s+/g, " "))}")`);
	}
	return whole;
}

function matches(selector) {
	const plain = selector.replace(/::[a-z-]+(\([^)]*\))?/g, "") || "*";
	try {
		return document.querySelector(plain) !== null;
	} catch {
		return true;
	}
}

/** Those of `rules` that do something in this page. */
async function used(rules, base) {
	let text = "";
	for (const rule of rules) {
		if (rule instanceof CSSStyleRule) {
			if (matches(rule.selectorText)) text += await inlined(rule.cssText, base);
		} else if (rule instanceof CSSImportRule) text += await used(rule.styleSheet.cssRules, rule.styleSheet.href);
		else if (rule instanceof CSSMediaRule) {
			if (matchMedia(rule.conditionText).matches) text += await used(rule.cssRules, base);
		} else if (rule instanceof CSSSupportsRule) {
			if (CSS.supports(rule.conditionText)) text += await used(rule.cssRules, base);
		} else if (rule instanceof CSSContainerRule || rule instanceof CSSLayerBlockRule) {
			const inner = await used(rule.cssRules, base);
			if (inner !== "") text += `${rule.cssText.slice(0, rule.cssText.indexOf("{") + 1)}${inner}}`;
		} else if ([CSSLayerStatementRule, CSSPropertyRule, CSSScopeRule].some((kind) => rule instanceof kind))
			// Whole: a scope's selectors start from it, not from the page.
			text += rule.cssText;
	}
	return text;
}

/** `css` without the custom properties nothing reads, `more` read too. */
function pruned(css, more) {
	for (let text = css; ; ) {
		const read = new Set([...(text + more).matchAll(/var\(\s*(--[\w-]+)/g)].map(([, name]) => name));
		const next = text.replace(/(?<=[{;]\s*)(--[\w-]+)\s*:[^;{}]*;/g, (whole, name) => (read.has(name) ? whole : ""));
		if (next === text) return text;
		text = next;
	}
}

// biome-ignore lint/correctness/noUnusedVariables: whoever runs the file calls it
async function record() {
	let css = "";
	const pattern = globalThis["selop.color-combinations.style"];
	for (const sheet of [...document.styleSheets, ...document.adoptedStyleSheets])
		if (sheet !== pattern) css += await used(sheet.cssRules, sheet.href ?? location.href);

	const body = document.body.cloneNode(true);
	const live = document.body.querySelectorAll("*");
	const copies = [...body.querySelectorAll("*")];
	for (const [at, copy] of copies.entries())
		if (getComputedStyle(live[at]).display === "none") copy.remove();
		else {
			// Nothing scrolls in a picture: no bars.
			const { overflowX, overflowY } = getComputedStyle(live[at]);
			if (/auto|scroll/.test(overflowX + overflowY)) copy.style.overflow = "hidden";
			// What names or leads to something of that Pi, or is only for who works the page.
			for (const { name } of [...copy.attributes])
				if (
					/^(href|id|for|title|name|tabindex|nonce|aria-(?!hidden|current|pressed|selected|expanded|placeholder).*)$/.test(
						name,
					)
				)
					copy.removeAttribute(name);
		}
	const notes = document.createTreeWalker(body, NodeFilter.SHOW_COMMENT);
	const found = [];
	while (notes.nextNode()) found.push(notes.currentNode);
	for (const note of found) note.remove();
	// The booklet's own swatch shows the pattern of the page the scene is on.
	const swatch = body.querySelector('[class*="book_swatch"]');
	if (swatch !== null) swatch.textContent = "SWATCH";

	// Ids say nothing to a rule but that they are there.
	const markup = new XMLSerializer()
		.serializeToString(body)
		.replace(/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/g, "0");
	const attributes = [...document.documentElement.attributes]
		.filter(({ name }) => name !== "data-color-scheme")
		.map(({ name, value }) => `${name}="${value.replaceAll("&", "&amp;").replaceAll('"', "&quot;")}"`)
		.join(" ");
	// A browser writes a rule's attribute names small; in a picture, which is XML, they are as the markup has them.
	const fonts = new Set(
		[...live].map((element) => getComputedStyle(element).fontFamily.split(",")[0].replaceAll('"', "")),
	);
	const scene = { attributes, fonts: [...fonts], css: pruned(css.replaceAll("[viewbox", "[viewBox"), markup), markup };
	return [
		"// A throwaway Pi Roam's page, all it shows made up: recorded by scene/record.js, not edited.",
		"",
		"// biome-ignore format: a line for each part",
		"export default {",
		...Object.entries(scene).map(([name, text]) => `\t${name}: ${JSON.stringify(text)},`),
		"};",
		"",
	].join("\n");
}
