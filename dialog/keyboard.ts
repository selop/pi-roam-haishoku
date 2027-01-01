// A phone's keyboard lies over the page without making it shorter, and so over the foot of the booklet with the fields of
// one's own patterns. While it is up these go above it, and the book stays as it is under both.

/** What is missing at least of the window's height, in pixels, to be a keyboard. */
const KEYBOARD = 120;
/** With less than this left above it, in pixels, the fields go in one row, next to × (dialog.module.css). */
const TIGHT = 288;
/** How high that row is. What is said to be left can be less: Safari leaves room for a bar of its own. */
const ROW = 54;

/** Tells `dialog`'s style how much of its foot the keyboard covers, for as long as it is open. */
export function keepAboveKeyboard(dialog: HTMLDialogElement): () => void {
	const seen = window.visualViewport;
	// Older WebViews have none.
	if (!seen) return () => {};
	const place = () => {
		const high = dialog.clientHeight;
		// Zoomed in by two fingers it shows less of the page, with no keyboard.
		const left = seen.height * seen.scale;
		const up = high - left > KEYBOARD;
		dialog.style.setProperty("--covered", up ? `${high - Math.max(left, ROW)}px` : "0px");
		dialog.toggleAttribute("data-tight", up && left < TIGHT);
	};
	place();
	seen.addEventListener("resize", place);
	return () => seen.removeEventListener("resize", place);
}
