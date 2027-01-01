// How ink runs over a page: circles that grow from where drops landed, each kept to its own part of the page. The part of
// the new dress that shows is one path for `clip-path`, wound so that a part of the page is only ever uncovered by its own
// drops, however far those of the page around it have run.

export type Point = { readonly x: number; readonly y: number };

export type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number };

export type Circle = { readonly at: Point; readonly r: number };

export const clamp = (t: number): number => Math.min(1, Math.max(0, t));

/** Off softly, fastest after a third of the way, and a long landing. */
export const glide = (t: number): number => t * t * (6 - 8 * t + 3 * t * t);

/** The corners a circle is drawn with. */
const CORNERS = 72;

export const middleOf = ({ x, y, w, h }: Box): Point => ({ x: x + w / 2, y: y + h / 2 });

/** The farthest any point of `box` is from `at`. */
export const farOf = (at: Point, { x, y, w, h }: Box): number =>
	Math.hypot(Math.max(at.x - x, x + w - at.x), Math.max(at.y - y, y + h - at.y));

/** What two boxes share; nothing where they only touch. */
export function sharedOf(one: Box, other: Box): Box | undefined {
	const x = Math.max(one.x, other.x);
	const y = Math.max(one.y, other.y);
	const w = Math.min(one.x + one.w, other.x + other.w) - x;
	const h = Math.min(one.y + one.h, other.y + other.h) - y;
	return w > 0 && h > 0 ? { x, y, w, h } : undefined;
}

export const polygonOf = ({ at, r }: Circle): readonly Point[] =>
	Array.from({ length: CORNERS }, (_, corner) => {
		const angle = (corner / CORNERS) * Math.PI * 2;
		return { x: at.x + Math.cos(angle) * r, y: at.y + Math.sin(angle) * r };
	});

/** What of `polygon` lies in `box`, wound as before: cut along one edge after the other. */
export function cutTo(polygon: readonly Point[], { x, y, w, h }: Box): readonly Point[] {
	const edges = [
		["x", x, 1],
		["x", x + w, -1],
		["y", y, 1],
		["y", y + h, -1],
	] as const;
	let left = polygon;
	for (const [axis, edge, sign] of edges) {
		const inside = (point: Point) => (point[axis] - edge) * sign >= 0;
		left = left.flatMap((point, at) => {
			const before = left.at(at - 1)!;
			const kept = inside(point) ? [point] : [];
			if (inside(before) === inside(point)) return kept;
			const share = (edge - before[axis]) / (point[axis] - before[axis]);
			const crossing = {
				x: before.x + (point.x - before.x) * share,
				y: before.y + (point.y - before.y) * share,
				[axis]: edge,
			};
			return [crossing, ...kept];
		});
	}
	return left;
}

const lineOf = (polygon: readonly Point[]): string =>
	polygon.length < 3 ? "" : `M${polygon.map(({ x, y }) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}Z`;

/** A part of the page with its own drops. */
export type Flooded = { readonly box: Box; readonly circles: readonly Circle[] };

/** The path of all that is uncovered: `page`'s circles outside of `parts`, and in each of these its own. */
export function uncovered(page: readonly Circle[], parts: readonly Flooded[]): string {
	const open = (circles: readonly Circle[]) => circles.filter(({ r }) => r > 0).map(polygonOf);
	const around = open(page);
	return [
		...around,
		// Wound the other way, a circle of the page takes itself back out of a part.
		...parts.flatMap(({ box }) => around.map((polygon) => cutTo(polygon, box).toReversed())),
		...parts.flatMap(({ box, circles }) => open(circles).map((polygon) => cutTo(polygon, box))),
	]
		.map(lineOf)
		.join("");
}
