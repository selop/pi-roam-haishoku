// A pattern on its way from the booklet onto the page: each colour lifts off as the chip it is printed as, flies over as a
// drop, and runs over the part of the page it dresses (`homesOf`), with the page's new dress behind it. The new dress is
// the live side of a view transition (wearing.ts); what shows of it is always bounded by a colour that hides the edge.

import {
	type Box,
	type Circle,
	clamp,
	type Flooded,
	farOf,
	glide,
	middleOf,
	type Point,
	sharedOf,
	uncovered,
} from "./flood.ts";
import { type Home, homesOf, PLACES } from "./theme.ts";

/** A colour as it lies in the booklet: its corners in the window. */
export type Chip = readonly Point[];

/** A pattern's chips, and the booklet's canvases they fly on: the ink runs below the book, the drops fly above it. */
export type Throw = {
	readonly chips: readonly Chip[];
	readonly ink: HTMLCanvasElement;
	readonly drops: HTMLCanvasElement;
	/** They are in the air: what they lay on may move. */
	readonly onLift: () => void;
};

/** In ms: a chip after the other rises from the page, a chip after the other sets off, up and over. */
const RISE = 14;
const AFTER = 65;
const LIFT = 170;
const FLY = 620;
/** How long after the colour's front its new dress follows, and how long after that the last of the colour is gone. */
const FOLLOW = 130;
const DRY = 220;
/** The longest step of the clock: a frame that took long holds the drops up and doesn't make them jump. */
const STEP = 34;
/** The most places one colour flies to: of many messages the largest. */
const PLACED = 3;
/** The corners a drop is drawn with. */
const ROUND = 48;

/** A part of the page with a ground of its own, in the window. */
type Part = { readonly box: Box; readonly corner: number; readonly drops: Drop[] };

type Drop = {
	readonly color: string;
	readonly chip: Chip;
	readonly to: Point;
	/** Where its way bends to. */
	readonly over: Point;
	/** When it leaves the page, and when it sets off from above it. */
	readonly rise: number;
	readonly start: number;
	readonly size: number;
	/** How far it runs, and for how long. */
	readonly far: number;
	readonly time: number;
	readonly seed: number;
};

/** What is seen of `element`: not what the window or a scrolled box around it cuts off. */
function seenOf(element: Element, view: Box): Box | undefined {
	const { x, y, width: w, height: h } = element.getBoundingClientRect();
	let box = sharedOf({ x, y, w, h }, view);
	for (let around = element.parentElement; box !== undefined && around !== null; around = around.parentElement) {
		if (around === document.body) break;
		if (getComputedStyle(around).overflow === "visible") continue;
		const outer = around.getBoundingClientRect();
		box = sharedOf(box, { x: outer.x, y: outer.y, w: outer.width, h: outer.height });
	}
	return box;
}

/** What holds others comes first, and what is inside of it runs with it. A terminal is also what is beside a chat. */
const LARGEST = ["sidebar", "terminals", "files", "beside", "write", "messages"] as const satisfies readonly Home[];

/** The parts of the page each home has in sight, the `most` largest first; none lies in another. */
function partsOf(homes: readonly Home[], view: Box, most = PLACED): ReadonlyMap<Home, readonly Part[]> {
	const found = new Map<Home, Part[]>();
	const taken: Box[] = [];
	for (const home of LARGEST) {
		if (!homes.includes(home)) continue;
		const parts: Part[] = [];
		const seen = [...document.querySelectorAll(PLACES[home])]
			.flatMap((element) => {
				const box = element.checkVisibility() ? seenOf(element, view) : undefined;
				return box === undefined || box.w < 12 || box.h < 12 ? [] : [{ element, box }];
			})
			.toSorted((a, b) => b.box.w * b.box.h - a.box.w * a.box.h);
		for (const { element, box } of seen) {
			if (parts.length === most) break;
			if (taken.some((other) => sharedOf(box, other) !== undefined)) continue;
			taken.push(box);
			const corner = Number.parseFloat(getComputedStyle(element).borderTopLeftRadius) || 0;
			parts.push({ box, corner: Math.min(corner, box.w / 2, box.h / 2), drops: [] });
		}
		found.set(home, parts);
	}
	return found;
}

/** What colour `at` of `colors` dresses of the page in sight: its parts, or the page without all of these. */
export function areasOf(
	colors: readonly string[],
	at: number,
	view: Box,
): { readonly areas: readonly Omit<Part, "drops">[]; readonly holes: readonly Omit<Part, "drops">[] } | undefined {
	const homes = homesOf(colors);
	const parts = partsOf(homes, view, Number.POSITIVE_INFINITY);
	const home = homes[at];
	if (home === undefined) return undefined;
	if (home === "page") return { areas: [{ box: view, corner: 0 }], holes: [...parts.values()].flat() };
	const areas = parts.get(home) ?? [];
	return areas.length === 0 ? undefined : { areas, holes: [] };
}

/** Where drops of the page itself land, in shares of it: around the book, the strongest colour first. */
const SHORES: readonly Point[] = [
	{ x: 0.87, y: 0.3 },
	{ x: 0.12, y: 0.62 },
	{ x: 0.9, y: 0.72 },
	{ x: 0.14, y: 0.18 },
	{ x: 0.5, y: 0.09 },
	{ x: 0.72, y: 0.12 },
	{ x: 0.3, y: 0.8 },
];

/** Where in `box` a drop lands: its middle, or the point nearest to it that the book doesn't cover. */
function shoreOf(box: Box, view: Box): Point {
	const middle = middleOf(box);
	const [halfW, halfH] = [Math.min(view.w * 0.27, view.h * 0.5), view.h * 0.36];
	const center = { x: view.w / 2, y: view.h * 0.46 };
	const covered = ({ x, y }: Point) => Math.abs(x - center.x) < halfW && Math.abs(y - center.y) < halfH;
	const points = [0.5, 0.3, 0.7, 0.12, 0.88].flatMap((x) =>
		[0.5, 0.3, 0.7, 0.12, 0.88].map((y) => ({ x: box.x + box.w * x, y: box.y + box.h * y })),
	);
	const away = (point: Point) => Math.hypot(point.x - middle.x, point.y - middle.y);
	return points.filter((point) => !covered(point)).toSorted((a, b) => away(a) - away(b))[0] ?? middle;
}

/** The page as the drops find it, and which lands where. */
function planOf(colors: readonly string[], chips: readonly Chip[], view: Box) {
	const homes = homesOf(colors);
	const parts = partsOf(homes, view);
	const page: Drop[] = [];
	const sidebar = parts.get("sidebar")?.toSorted((a, b) => b.box.h - a.box.h)[0]?.box;
	// The page beside the sidebar, whichever side that is on.
	const room =
		sidebar === undefined || sidebar.w > view.w / 2
			? view
			: { ...view, x: sidebar.x < view.w / 2 ? sidebar.x + sidebar.w : 0, w: view.w - sidebar.w };
	let shore = 1;
	for (const [at, home] of homes.entries()) {
		const chip = chips[at];
		if (chip === undefined) continue;
		const from = middle(chip);
		const drop = (to: Point, box: Box, late: number): Drop => {
			const far = farOf(to, box);
			const [dx, dy] = [to.x - from.x, to.y - from.y];
			const side = dx < 0 ? 1 : -1;
			return {
				color: colors[at]!,
				chip,
				to,
				// Up and over: aside of the straight way, as thrown.
				over: {
					x: from.x + dx * 0.42 - dy * 0.22 * side,
					y: Math.max(24, from.y + dy * 0.42 + dx * 0.22 * side - view.h * 0.08),
				},
				rise: at * RISE,
				start: at * AFTER + late,
				size: Math.min(30, Math.max(11, Math.min(box.w, box.h) * 0.2)),
				far: far * 1.08,
				time: Math.min(1050, 480 + far * 0.55),
				seed: at * 1.7 + late,
			};
		};
		const own = parts.get(home) ?? [];
		for (const [copy, part] of own.entries()) part.drops.push(drop(shoreOf(part.box, view), part.box, copy * 45));
		if (own.length > 0) continue;
		// What dresses the page, and what has no part of its own in sight.
		const { x, y } = SHORES[home === "page" ? 0 : shore++ % SHORES.length]!;
		page.push(drop({ x: room.x + room.w * x, y: room.y + room.h * y }, view, 0));
	}
	return { page, parts: [...parts.values()].flat() };
}

const middle = (chip: Chip): Point => ({
	x: chip.reduce((sum, { x }) => sum + x, 0) / chip.length,
	y: chip.reduce((sum, { y }) => sum + y, 0) / chip.length,
});

/** How far the edge of `chip` is from its `center` in the direction of `angle`. */
function edgeOf(chip: Chip, center: Point, angle: number): number {
	const [dx, dy] = [Math.cos(angle), Math.sin(angle)];
	for (const [at, corner] of chip.entries()) {
		const next = chip[(at + 1) % chip.length]!;
		const [ex, ey] = [next.x - corner.x, next.y - corner.y];
		const [cx, cy] = [corner.x - center.x, corner.y - center.y];
		const across = dx * ey - dy * ex;
		if (Math.abs(across) < 1e-6) continue;
		const far = (cx * ey - cy * ex) / across;
		const along = (cx * dy - cy * dx) / across;
		if (far > 0 && along >= -1e-6 && along <= 1 + 1e-6) return far;
	}
	return 0;
}

const landed = ({ start }: Drop): number => start + LIFT + FLY;

/** How far a drop has run `after` ms from its landing, from the size it has there. */
const runOf = ({ size, far, time }: Drop, after: number): number => size + (far - size) * glide(clamp(after / time));

/** How far what follows its front is, `after` ms from when that set off. */
const behindOf = ({ far, time }: Drop, after: number): number => far * glide(clamp(after / time));

const dryAt = (drop: Drop): number => landed(drop) + drop.time + FOLLOW + DRY;

type Pen = CanvasRenderingContext2D;

/** A drop on its way at `now`: a chip that rises, rounds itself, and is drawn long by how fast it goes. */
function drawDrop(pen: Pen, drop: Drop, now: number) {
	const age = now - drop.start;
	if (age >= LIFT + FLY) return;
	const from = middle(drop.chip);
	const up = glide(clamp((now - drop.rise) / LIFT));
	const t = clamp((age - LIFT * 0.6) / (FLY + LIFT * 0.4));
	// It lands while it still moves.
	const along = (at: number) => at * at * (2.1 - 1.1 * at);
	const placeAt = (at: number): Point => {
		const u = along(at);
		const [a, b, c] = [(1 - u) ** 2, 2 * u * (1 - u), u * u];
		return {
			x: a * from.x + b * drop.over.x + c * drop.to.x,
			y: a * from.y + b * drop.over.y + c * drop.to.y - 10 * up * (1 - u),
		};
	};
	const at = placeAt(t);
	const before = placeAt(Math.max(0, t - 0.03));
	const [vx, vy] = [at.x - before.x, at.y - before.y];
	const heading = Math.atan2(vy, vx);
	const fast = clamp(Math.hypot(vx, vy) / 46) * clamp(t * 4);
	const round = clamp(t * 2.6) ** 2 * (3 - 2 * clamp(t * 2.6));
	const size = drop.size * (1 + 0.35 * Math.sin(Math.PI * t));
	const rises = 1 + 0.22 * up;

	pen.beginPath();
	for (let corner = 0; corner < ROUND; corner++) {
		const angle = (corner / ROUND) * Math.PI * 2;
		const flat = edgeOf(drop.chip, from, angle) * rises;
		let far = flat + (size - flat) * round;
		// Its tail stays behind, its sides give what the tail takes.
		const behind = Math.max(0, -Math.cos(angle - heading));
		far *= 1 + fast * (1.7 * behind ** 5 - 0.18 * Math.abs(Math.sin(angle - heading)));
		const [x, y] = [at.x + Math.cos(angle) * far, at.y + Math.sin(angle) * far];
		if (corner === 0) pen.moveTo(x, y);
		else pen.lineTo(x, y);
	}
	pen.closePath();
	const high = up * Math.sin(Math.PI * (0.2 + 0.8 * t));
	pen.shadowColor = `rgb(20 16 30 / ${0.3 * high})`;
	pen.shadowBlur = 26 * high * pen.getTransform().a;
	pen.shadowOffsetY = 14 * high * pen.getTransform().a;
	pen.fillStyle = drop.color;
	pen.fill();
	pen.shadowColor = "transparent";
}

/** The colour of a landed drop: full at its front, gone where the new dress has dried behind it. */
function drawInk(pen: Pen, drop: Drop, now: number) {
	const age = now - landed(drop);
	if (age < 0 || now >= dryAt(drop)) return;
	const { x, y } = drop.to;
	const out = runOf(drop, age);
	// A little ahead of what it hides the edge of (`uncovered`).
	const full = Math.max(0, behindOf(drop, age - FOLLOW) - 3);
	const gone = Math.max(0, Math.min(full - 1, behindOf(drop, age - FOLLOW - DRY)));
	if (full > 1) {
		const ink = pen.createRadialGradient(x, y, gone, x, y, full);
		// Clear in its own colour: from no colour it would dry grey.
		ink.addColorStop(0, `${drop.color}00`);
		ink.addColorStop(0.55, `${drop.color}66`);
		ink.addColorStop(1, drop.color);
		pen.fillStyle = ink;
	} else pen.fillStyle = drop.color;
	pen.beginPath();
	for (let corner = 0; corner <= ROUND * 2; corner++) {
		const angle = (corner / (ROUND * 2)) * Math.PI * 2;
		const wave =
			Math.sin(3 * angle + drop.seed + age / 340) * 0.03 + Math.sin(5 * angle - drop.seed - age / 260) * 0.018;
		// Only ever outwards, so that the front stays ahead of the dress.
		const far = out * (1.048 + wave);
		pen.lineTo(x + Math.cos(angle) * far, y + Math.sin(angle) * far);
	}
	pen.fill();
}

function penOn(canvas: HTMLCanvasElement, sharp: number): Pen {
	canvas.width = Math.round(innerWidth * sharp);
	canvas.height = Math.round(innerHeight * sharp);
	const pen = canvas.getContext("2d")!;
	pen.scale(canvas.width / innerWidth, canvas.height / innerHeight);
	return pen;
}

/** Where the drops of `colors` go on the page as it is now, and how to let them: ask before the page is dressed anew. */
export function flightOf(colors: readonly string[], { chips, ink, drops, onLift }: Throw) {
	const view: Box = { x: 0, y: 0, w: innerWidth, h: innerHeight };
	const plan = planOf(colors, chips, view);
	const all = [...plan.page, ...plan.parts.flatMap((part) => part.drops)];
	const end = Math.max(...all.map(dryAt));

	const pathOf = ({ box, corner }: Part): Path2D => {
		const path = new Path2D();
		path.roundRect(box.x, box.y, box.w, box.h, corner);
		return path;
	};
	const shapes = plan.parts.map(pathOf);
	const around = new Path2D();
	around.rect(0, 0, view.w, view.h);
	for (const shape of shapes) around.addPath(shape);

	const openOf = (drop: Drop, now: number): Circle => ({
		at: drop.to,
		r: behindOf(drop, now - landed(drop) - FOLLOW),
	});

	/** Lets them fly over the new dress; `stopped` says that another one is on its way. Resolves once all is dry. */
	return (stopped: () => boolean): Promise<void> =>
		new Promise((resolve) => {
			// Ink is soft: it needs no more than the window's own pixels.
			const below = penOn(ink, 1);
			const above = penOn(drops, Math.min(2, devicePixelRatio));
			const nothing = 'path("M0 0Z")';
			const reveal = document.documentElement.animate(
				{ clipPath: [nothing, nothing] },
				{ duration: 60_000, fill: "both", pseudoElement: "::view-transition-new(root)" },
			);
			let now = 0;
			let last: number | undefined;
			const draw = (at: number) => {
				now += last === undefined ? 0 : Math.min(STEP, at - last);
				last = at;
				if (stopped() || now >= end) {
					ink.width = 0;
					drops.width = 0;
					reveal.cancel();
					resolve();
					return;
				}
				below.clearRect(0, 0, view.w, view.h);
				below.save();
				below.clip(around, "evenodd");
				for (const drop of plan.page) drawInk(below, drop, now);
				below.restore();
				for (const [index, part] of plan.parts.entries()) {
					below.save();
					below.clip(shapes[index]!);
					for (const drop of part.drops) drawInk(below, drop, now);
					below.restore();
				}
				above.clearRect(0, 0, view.w, view.h);
				for (const drop of all) drawDrop(above, drop, now);
				const parts: Flooded[] = plan.parts.map(({ box, drops: own }) => ({
					box,
					circles: own.map((drop) => openOf(drop, now)),
				}));
				const shape = uncovered(
					plan.page.map((drop) => openOf(drop, now)),
					parts,
				);
				const clip = shape === "" ? nothing : `path("${shape}")`;
				(reveal.effect as KeyframeEffect).setKeyframes({ clipPath: [clip, clip] });
				requestAnimationFrame(draw);
			};
			requestAnimationFrame(draw);
			onLift();
		});
}
