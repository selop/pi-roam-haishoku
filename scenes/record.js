// Records pages of a Pi Roam as the scenes the booklet shows (scenes/plain.ts, scenes/ultimate.ts): the markup of each
// without what isn't seen, and the style rules that match in any of them. Run it in the page of a throwaway Pi whose
// projects, chats and people are made up, at least 768 px wide, wearing no pattern. See
// docs/development.md, "The scenes".

/** The page shown now: call it once for each scene, and keep what it answers. */
// biome-ignore lint/correctness/noUnusedVariables: whoever runs the file calls it
function page() {
	const root = document.documentElement;
	const body = document.body.cloneNode(true);
	const live = document.body.querySelectorAll("*");
	const fonts = new Set();
	for (const [at, copy] of [...body.querySelectorAll("*")].entries()) {
		const style = getComputedStyle(live[at]);
		if (style.display === "none") {
			copy.remove();
			continue;
		}
		fonts.add(style.fontFamily.split(",")[0].replaceAll('"', ""));
		// A terminal's own colours are worked out when it is shown: here they are the pattern's.
		if (copy.style.getPropertyValue("--term-bg") !== "") {
			copy.style.setProperty("--term-fg", "var(--semantic-color-text-primary)");
			copy.style.setProperty("--term-bg", "var(--semantic-color-background-canvas)");
			// Of the colours programs print in, the scenes have git's red alone.
			for (const printed of copy.querySelectorAll('[style*="color:"]'))
				if (printed.style.color !== "") printed.style.color = "var(--semantic-color-text-negative)";
		}
		// Nothing scrolls in a picture: no bars.
		if (/auto|scroll/.test(style.overflowX + style.overflowY)) copy.style.overflow = "hidden";
		// What names or leads to something of that Pi, or is only for who works the page.
		for (const { name, value } of [...copy.attributes])
			if (
				/^(href|id|for|title|name|tabindex|nonce|aria-(?!hidden|current|pressed|selected|expanded|placeholder).*)$/.test(
					name,
				)
			)
				copy.removeAttribute(name);
			// An id with what follows it, and a path: to a rule they only are there.
			else copy.setAttribute(name, value.replace(/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}.*|^\/.*/, "0"));
	}
	const notes = document.createTreeWalker(body, NodeFilter.SHOW_COMMENT);
	const found = [];
	while (notes.nextNode()) found.push(notes.currentNode);
	for (const note of found) note.remove();
	// The booklet's own swatch shows the pattern of the page the scene is on.
	const swatch = body.querySelector('[class*="book_swatch"]');
	if (swatch !== null) swatch.textContent = "SWATCH";
	return {
		attributes: [...root.attributes]
			.filter(({ name }) => name !== "data-color-scheme")
			.map(({ name, value }) => `${name}="${value.replaceAll("&", "&amp;").replaceAll('"', "&quot;")}"`)
			.join(" "),
		fonts: [...fonts],
		markup: new XMLSerializer().serializeToString(body),
	};
}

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

/** A browser writes a rule's attribute names small; in a picture, which is XML, they are as the markup has them. */
const cased = (text) => text.replaceAll("[viewbox", "[viewBox");

/** Those of `rules` that match in one of `pages`. */
async function used(rules, base, pages) {
	const matches = (selector) => {
		const plain = cased(selector).replace(/::[a-z-]+(\([^)]*\))?/g, "") || "*";
		try {
			return pages.some((shown) => shown.querySelector(plain) !== null);
		} catch {
			return true;
		}
	};
	let text = "";
	for (const rule of rules) {
		if (rule instanceof CSSStyleRule) {
			if (matches(rule.selectorText)) text += await inlined(cased(rule.cssText), base);
		} else if (rule instanceof CSSImportRule)
			text += await used(rule.styleSheet.cssRules, rule.styleSheet.href, pages);
		else if (rule instanceof CSSMediaRule) {
			if (matchMedia(rule.conditionText).matches) text += await used(rule.cssRules, base, pages);
		} else if (rule instanceof CSSSupportsRule) {
			if (CSS.supports(rule.conditionText)) text += await used(rule.cssRules, base, pages);
		} else if (rule instanceof CSSContainerRule || rule instanceof CSSLayerBlockRule) {
			const inner = await used(rule.cssRules, base, pages);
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

/** What a pattern's own rules (theme.ts) go by, whether or not the page's do. */
const DRESSED = /^data-(coding|ultimate|transcript|composer)-/;

/** The markup of `page` without the classes and marks no rule in `css` names. */
function bare(page, css) {
	const body = page.querySelector("body");
	for (const element of body.querySelectorAll("*")) {
		for (const name of [...element.classList])
			if (!css.includes(`.${name}`) && !name.includes("bubble")) element.classList.remove(name);
		if (element.classList.length === 0) element.removeAttribute("class");
		for (const { name } of [...element.attributes])
			if (/^(data-|aria-|role$)/.test(name) && !css.includes(name) && !DRESSED.test(name))
				element.removeAttribute(name);
	}
	return new XMLSerializer().serializeToString(body);
}

/** The file for `pages`, what `page()` answered by the scenes' names. */
// biome-ignore lint/correctness/noUnusedVariables: whoever runs the file calls it
async function scenes(pages) {
	const all = Object.values(pages);
	const { attributes } = all[0];
	// Each in light and in dark: the page is in one of them, a picture is asked for in both.
	const [light, dark] = ["light", "dark"].map((scheme) =>
		all.map(({ markup }) =>
			new DOMParser().parseFromString(
				`<html xmlns="http://www.w3.org/1999/xhtml" ${attributes} data-color-scheme="${scheme}">${markup}</html>`,
				"application/xhtml+xml",
			),
		),
	);
	let css = "";
	const pattern = globalThis["selop.color-combinations.style"];
	for (const sheet of [...document.styleSheets, ...document.adoptedStyleSheets])
		if (sheet !== pattern) css += await used(sheet.cssRules, sheet.href ?? location.href, [...light, ...dark]);
	const markups = Object.keys(pages).map((name, at) => [name, bare(light[at], css)]);
	const parts = {
		attributes,
		fonts: [...new Set(all.flatMap(({ fonts }) => fonts))],
		css: pruned(css, markups.map(([, markup]) => markup).join("")),
	};
	return [
		"// Pages of a throwaway Pi Roam, all they show made up: recorded by scenes/record.js, not edited.",
		"",
		"// biome-ignore format: a line for each part",
		"export default {",
		...Object.entries(parts).map(([name, part]) => `\t${name}: ${JSON.stringify(part)},`),
		"\tpages: {",
		...markups.map(([name, markup]) => `\t\t${name}: ${JSON.stringify(markup)},`),
		"\t},",
		"};",
		"",
	].join("\n");
}
