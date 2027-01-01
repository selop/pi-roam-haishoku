// Presses on the booklet while a pattern comes over the page. As long as a view transition shows pictures of the page, no
// press reaches what has a name in it, nor anything inside of that: here these are the page's root and each piece of the
// booklet, which has to be a piece of its own to lie over the page alive (reveal.css). Such a press goes to the root, in
// Firefox to the dialog, and is handed on from there to what it was meant for.

const takes = (element: Element | null): element is HTMLElement =>
	element instanceof HTMLButtonElement || element instanceof HTMLInputElement;

/** Hands such presses in `dialog` on to its buttons, its fields and the book's canvas, for as long as it is open. */
export function handPressesOn(dialog: HTMLDialogElement, book: () => HTMLCanvasElement | null): () => void {
	const strays = ({ target }: Event) => target === document.documentElement || target === dialog;
	/** Where the press began: the page's pictures may come or go before it ends. */
	let pressed: Element | null = null;

	const meant = (event: MouseEvent): Element | null => {
		if (!strays(event)) return event.target instanceof Element ? event.target.closest("button, input, canvas") : null;
		const holds = (element: Element | null) => {
			if (!element?.checkVisibility({ visibilityProperty: true })) return false;
			const { left, right, top, bottom } = element.getBoundingClientRect();
			const { clientX: x, clientY: y } = event;
			return x >= left && x < right && y >= top && y < bottom;
		};
		// What holds a button may have scrolled it out of sight.
		const buttons = [...dialog.querySelectorAll<HTMLElement>("button, input")];
		const button = buttons.find((one) => holds(one) && holds(one.parentElement));
		if (button !== undefined) return button;
		const canvas = book();
		return holds(canvas) ? canvas : null;
	};

	const hand = (event: PointerEvent | MouseEvent) => {
		// Those handed on come by here again.
		if (!event.isTrusted) return;
		if (event.type === "pointerdown") pressed = meant(event);
		if (!strays(event)) return;
		if (event.type === "mousedown") {
			// A press on the root would take the keys from the booklet.
			event.preventDefault();
			if (takes(pressed)) pressed.focus();
		} else if (event.type === "click") {
			if (takes(pressed) && meant(event) === pressed) pressed.dispatchEvent(new MouseEvent("click", event));
		} else if (pressed !== null && pressed === book()) pressed.dispatchEvent(new PointerEvent(event.type, event));
	};
	const types = ["pointerdown", "pointermove", "pointerup", "pointercancel", "mousedown", "click"] as const;
	for (const type of types) document.addEventListener(type, hand, true);
	return () => {
		for (const type of types) document.removeEventListener(type, hand, true);
	};
}
