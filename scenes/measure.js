// Where the parts a pattern dresses are on the recorded scenes, for scenes/places.ts: run it in a browser's console with
// what a scene file exports, the style sheet of any pattern of seven colours (`styleOf`), the widths of the scenes
// (`SCENES`), their height for that (`TALL`) and the selectors of the parts (`PLACES`). See
// docs/development.md, "The scenes".

// biome-ignore lint/correctness/noUnusedVariables: whoever runs the file calls it
async function places({ attributes, css, pages }, dress, widths, tall, selectors) {
	const found = {};
	for (const [scene, markup] of Object.entries(pages)) {
		const width = widths[scene];
		const frame = document.createElement("iframe");
		frame.style.cssText = `position:fixed;inset:0 auto auto 0;border:0;width:${width}px;height:${width * tall}px`;
		document.body.append(frame);
		const page = frame.contentDocument;
		const parsed = new DOMParser().parseFromString(
			`<html xmlns="http://www.w3.org/1999/xhtml" ${attributes} data-color-scheme="light">${markup}</html>`,
			"application/xhtml+xml",
		);
		page.replaceChild(page.importNode(parsed.documentElement, true), page.documentElement);
		const sheet = new frame.contentWindow.CSSStyleSheet();
		sheet.replaceSync(css + dress);
		page.adoptedStyleSheets = [sheet];
		for (const face of document.fonts) page.fonts.add(face);
		await page.fonts.ready;
		await new Promise((done) => setTimeout(done, 300));
		const share = (value) => Math.round((value / width) * 1e4) / 1e4;
		found[scene] = {};
		for (const [part, selector] of Object.entries(selectors)) {
			const boxes = [...page.querySelectorAll(selector)]
				// A terminal and a file are also what is beside a chat, but dressed as themselves.
				.filter((element) => part !== "beside" || !/^side:pi\.(terminals|files)/.test(element.dataset.codingView))
				.map((element) => ({
					box: element.getBoundingClientRect(),
					corner: Number.parseFloat(frame.contentWindow.getComputedStyle(element).borderTopLeftRadius) || 0,
				}))
				.filter(({ box }) => box.width > 0 && box.height > 0 && box.top < width * tall);
			if (boxes.length === 0) continue;
			found[scene][part] = boxes.map(({ box, corner }) =>
				[box.x, box.y, box.width, Math.min(box.height, width * tall - box.y), corner].map(share),
			);
		}
		frame.remove();
	}
	return found;
}
