// Where the booklet was asked for: the book comes out of there and glides to where it lies (booklet.ts). Its links are
// followed by Pi Roam, and one of its rows takes no press handler, so the presses on them are watched on the page.

import { useEffect } from "react";
import styles from "./book.module.css";

export type Point = { readonly x: number; readonly y: number };

let pressed: Point | undefined;

function middleOf(element: Element): Point {
	const { x, y, width, height } = element.getBoundingClientRect();
	return { x: x + width / 2, y: y + height / 2 };
}

/** Keeps where a link to `route` is pressed: on its swatch, else under the pointer; a key's press is the link's middle. */
export function useOrigin(route: string): void {
	useEffect(() => {
		const press = ({ target, detail, clientX: x, clientY: y }: MouseEvent) => {
			const link = target instanceof Element ? target.closest("a") : null;
			if (link === null || !link.href.includes(route)) return;
			const swatch = link.querySelector(`.${styles.swatch}`);
			pressed = swatch === null && detail > 0 ? { x, y } : middleOf(swatch ?? link);
		};
		document.addEventListener("click", press, true);
		return () => document.removeEventListener("click", press, true);
	}, [route]);
}

/** Where the booklet now opening was pressed; without a press (a command, a reload) the swatch in sight, else the middle. */
export function takeOrigin(): Point {
	const from = pressed;
	pressed = undefined;
	if (from !== undefined) return from;
	const swatch = [...document.querySelectorAll(`.${styles.swatch}`)].find((one) => one.checkVisibility());
	return swatch === undefined ? { x: innerWidth / 2, y: innerHeight / 2 } : middleOf(swatch);
}
