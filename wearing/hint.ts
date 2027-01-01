// What a colour dresses, shown while a pointer is on it: the colour runs over that part, stays on it as a breathing tint
// within an edge of its own, and what is around it steps back. Drawn alike on a page of the booklet (booklet.ts) and on
// Pi Roam behind it (`PageHint`).

import type { Outfit } from "../patterns/theme.ts";
import { areasOf } from "./flight.ts";
import { type Box, clamp, farOf, glide, type Point } from "./flood.ts";

export type Area = { readonly box: Box; readonly corner: number };

/** A colour, where it goes, what of that it leaves out, and the point it comes from. */
export type Hint = {
	readonly color: string;
	readonly areas: readonly Area[];
	readonly holes: readonly Area[];
	readonly from: Point;
};

/** In ms: how long a colour runs, how long it takes to go, how long the rest steps back, and one breath. */
const RUN = 760;
const GO = 260;
const BACK = 240;
const BREATH = 2600;
/** How strong the colour is at its front, and where it stays. */
const FRONT = 0.92;
const STAYS = 0.34;

const alpha = (share: number): string =>
	Math.round(clamp(share) * 255)
		.toString(16)
		.padStart(2, "0");

type Pen = CanvasRenderingContext2D;

const shapeOf = (areas: readonly Area[]): Path2D => {
	const shape = new Path2D();
	for (const { box, corner } of areas) shape.roundRect(box.x, box.y, box.w, box.h, corner);
	return shape;
};

/** The colours shown on one surface: the one pointed at, and those before it on their way out. */
export class Glow {
	/** What the edge is wide, and how dark the rest gets, on this surface. */
	readonly #edge: number;
	readonly #dark: number;
	readonly #still: boolean;
	#shown: { readonly hint: Hint; age: number; left: number; readonly shape: Path2D }[] = [];
	#dim = 0;

	constructor(edge: number, dark: number, still: boolean) {
		this.#edge = edge;
		this.#dark = dark;
		this.#still = still;
	}

	/** Shows `hint` in place of the one before; none lets that go. */
	show(hint: Hint | undefined) {
		if (this.#still) this.#shown = [];
		for (const one of this.#shown) one.left = Math.min(one.left, GO - 1);
		if (hint !== undefined) this.#shown.push({ hint, age: 0, left: GO, shape: shapeOf(hint.areas) });
	}

	/** Whether nothing of it is seen any more. */
	get gone(): boolean {
		return this.#shown.length === 0 && (this.#dim === 0 || this.#still);
	}

	/** Whether it changes from frame to frame. */
	get moves(): boolean {
		return !this.#still && !this.gone;
	}

	/** Draws it on over `view`, `step` ms after the last time. */
	draw(pen: Pen, view: Box, step: number) {
		const shows = this.#shown.some(({ left }) => left === GO);
		const back = this.#still ? 1 : step / BACK;
		this.#dim = shows ? Math.min(1, this.#dim + back) : Math.max(0, this.#dim - back);
		for (const one of this.#shown) {
			one.age += step;
			if (one.left < GO) one.left -= step;
		}
		this.#shown = this.#shown.filter(({ left }) => left > 0);

		if (this.#dim > 0) {
			pen.fillStyle = `rgb(14 12 20 / ${this.#dark * glide(this.#dim)})`;
			pen.fillRect(view.x, view.y, view.w, view.h);
		}
		for (const { hint, age, left, shape } of this.#shown) {
			const { color, holes, areas, from } = hint;
			const strong = left / GO;
			const run = this.#still ? 1 : clamp(age / RUN);
			pen.save();
			if (holes.length > 0) {
				const around = new Path2D(shape);
				around.addPath(shapeOf(holes));
				pen.clip(around, "evenodd");
			} else pen.clip(shape);
			// Here the page isn't dimmed.
			pen.globalCompositeOperation = "destination-out";
			pen.fillStyle = `rgb(0 0 0 / ${strong * glide(this.#dim)})`;
			pen.fill(shape);
			pen.globalCompositeOperation = "source-over";
			const breath = this.#still ? 0 : 0.09 * Math.sin((Math.max(0, age - RUN) / BREATH) * Math.PI * 2);
			const stays = (STAYS + breath) * strong;
			for (const { box } of areas) {
				const far = farOf(from, box);
				if (run === 1) pen.fillStyle = color + alpha(stays);
				else {
					// It runs on until its front is past the farthest corner and only what stays is left.
					const front = Math.max(0.01, far * 1.7 * glide(run));
					const ink = pen.createRadialGradient(
						from.x,
						from.y,
						Math.max(0, front - far * 0.7),
						from.x,
						from.y,
						front,
					);
					ink.addColorStop(0, color + alpha(STAYS * strong));
					ink.addColorStop(0.96, color + alpha(FRONT * strong));
					ink.addColorStop(1, `${color}00`);
					pen.fillStyle = ink;
				}
				pen.fillRect(box.x, box.y, box.w, box.h);
			}
			// Half of the edge is cut off by the clip.
			pen.strokeStyle = color + alpha(strong * run);
			pen.lineWidth = this.#edge * 2;
			pen.stroke(shape);
			pen.restore();
		}
	}
}

/** The point of `box` that is nearest to `point`. */
export const nearestIn = ({ x, y, w, h }: Box, point: Point): Point => ({
	x: Math.min(x + w, Math.max(x, point.x)),
	y: Math.min(y + h, Math.max(y, point.y)),
});

/** The longest step of the clock, in ms. */
const STEP = 34;

/** What a colour of the booklet dresses of the page behind it, on a canvas over that page. */
export class PageHint {
	readonly #canvas: HTMLCanvasElement;
	readonly #glow: Glow;
	#frame = 0;
	#last: number | undefined;

	constructor(canvas: HTMLCanvasElement, still: boolean) {
		this.#canvas = canvas;
		this.#glow = new Glow(3, 0.26, still);
	}

	/** Shows where colour `at` of `outfit` goes, running there from `from`; none: nothing any more. */
	show(outfit: Outfit | undefined, at: number, from: Point) {
		// While a pattern comes over the page the canvas is its.
		if (document.documentElement.dataset.wearing !== undefined) return;
		const view: Box = { x: 0, y: 0, w: innerWidth, h: innerHeight };
		const color = outfit?.colors[at];
		const found = outfit && areasOf(outfit, at, view);
		if (found === undefined || color === undefined) {
			this.#glow.show(undefined);
			if (this.#frame === 0 && this.#canvas.width > 0) this.#wake();
			return;
		}
		const nearest = found.areas
			.map(({ box }) => nearestIn(box, from))
			.toSorted((a, b) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y))[0]!;
		this.#glow.show({ ...found, color, from: nearest });
		this.#wake();
	}

	/** Gives the canvas free at once. */
	stop() {
		cancelAnimationFrame(this.#frame);
		this.#frame = 0;
		this.#last = undefined;
		this.#glow.show(undefined);
		if (this.#canvas.width > 0) this.#canvas.width = 0;
	}

	#wake() {
		if (this.#frame === 0) this.#frame = requestAnimationFrame(this.#draw);
	}

	readonly #draw = (now: number) => {
		this.#frame = 0;
		const step = this.#last === undefined ? 0 : Math.min(STEP, now - this.#last);
		this.#last = now;
		const { innerWidth: w, innerHeight: h } = window;
		const sharp = Math.min(1.5, devicePixelRatio);
		const [width, height] = [Math.round(w * sharp), Math.round(h * sharp)];
		if (this.#canvas.width !== width || this.#canvas.height !== height) {
			this.#canvas.width = width;
			this.#canvas.height = height;
		}
		const pen = this.#canvas.getContext("2d")!;
		pen.setTransform(width / w, 0, 0, height / h, 0, 0);
		pen.clearRect(0, 0, w, h);
		this.#glow.draw(pen, { x: 0, y: 0, w, h }, step);
		if (this.#glow.gone) {
			this.#canvas.width = 0;
			this.#last = undefined;
		} else if (this.#glow.moves) this.#wake();
		else this.#last = undefined;
	};
}
