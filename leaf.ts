// How a leaf of the booklet lies and turns, seen along its foot: a curve from the spine to the fore edge, as slopes that
// add up. At rest it climbs out of the gutter onto its stack; turning, the slope near the spine goes first and the outer
// edge trails, as paper does in the air. In centimetres.

export const LEAF = { width: 10.5, height: 14.8 } as const;

/** The thickness of all pages together. */
export const THICK = 1.5;

/** The columns a leaf bends at. */
export const COLUMNS = 44;

/** How far from the spine a page still climbs. */
const GUTTER = 1.35;

/** The climb out of the gutter that ends `height` above the table. */
function climbTo(height: number): number {
	let [low, high] = [0, Math.PI / 2];
	for (let step = 0; step < 20; step++) {
		const middle = (low + high) / 2;
		let reached = 0;
		for (let at = 0; at < COLUMNS; at++) reached += Math.sin(middle * fade(at)) * (LEAF.width / COLUMNS);
		if (reached < height) low = middle;
		else high = middle;
	}
	return low;
}

const fade = (column: number): number => Math.exp((-(column + 0.5) * LEAF.width) / COLUMNS / GUTTER);

const smooth = (value: number): number => {
	const v = Math.min(1, Math.max(0, value));
	return v * v * (3 - 2 * v);
};

/** Points along a leaf from the spine out: `x` to the right of the spine, `z` above the table. */
export type Curve = { readonly x: Float32Array; readonly z: Float32Array };

/**
 * The leaf `turned` from lying on the right (0) to lying on the left (1), the stacks `right` and `left` high. `stiff`, a
 * cover, turns as a board.
 */
export function curveOf(turned: number, right: number, left: number, stiff = false): Curve {
	const x = new Float32Array(COLUMNS + 1);
	const z = new Float32Array(COLUMNS + 1);
	const from = climbTo(right);
	const to = climbTo(left);
	const trail = stiff ? 0 : 0.55;
	const step = LEAF.width / COLUMNS;
	for (let at = 0; at < COLUMNS; at++) {
		const out = (at + 0.5) / COLUMNS;
		const start = from * fade(at);
		const end = Math.PI - to * fade(at);
		const slope = start + (end - start) * smooth(turned * (1 + trail) - trail * out);
		x[at + 1] = x[at]! + Math.cos(slope) * step;
		z[at + 1] = z[at]! + Math.sin(slope) * step;
	}
	return { x, z };
}
