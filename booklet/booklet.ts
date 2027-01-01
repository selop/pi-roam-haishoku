// The booklet in three.js: two stacks of pages on a cover, the leaves that turn between them, and what a pointer does
// with them. A press on a pattern wears it, one beside it turns the leaf, and a leaf can be dragged over. It draws only
// while something moves. The page around it (dialog.tsx) has the same things as buttons.

import * as THREE from "three";
import { bookOutfit } from "../patterns/outfits.ts";
import type { Chip } from "../wearing/flight.ts";
import { clamp, glide, type Point } from "../wearing/flood.ts";
import { Glow } from "../wearing/hint.ts";
import { COLUMNS, type Curve, curveOf, LEAF, THICK } from "./leaf.ts";
import {
	BOARD,
	chipAt,
	chipsOf,
	type Dress,
	drawBare,
	drawCover,
	drawPage,
	hintOf,
	onPreview,
	PAGE,
	PREVIEW,
	type Side,
	type Spot,
	type Swatch,
	seenOn,
	shownOn,
	spotOf,
} from "./pages.ts";
import { Paper, Print } from "./paper.ts";
import { type Ask, frame, lookHere, partsOf, pictureOf } from "./picture.ts";
import type { Layout, Page } from "./sections.ts";

/** Where the open book's right page has its outer edge on the canvas, in pixels, however its leaves lie. */
export type Edge = {
	readonly top: Point;
	readonly bottom: Point;
	/** The middle of each page's lower edge. */
	readonly below: Readonly<Record<Side, Point>>;
	/** The highest the page's top gets. */
	readonly head: number;
};

/** A colour of a pattern in the open book, and where it lies in the window. */
export type Pointed = { readonly pattern: number; readonly at: number; readonly from: Point };

export type BookletEvents = {
	/** The pointer is on a colour, or on none any more. */
	readonly onColor: (pointed: Pointed | undefined) => void;
	/** Asks the server for what the pages show. */
	readonly ask: Ask;
	/** The opening the book is at, or turns to. */
	readonly onOpening: (opening: number) => void;
	/** A pattern was pressed, whose colours lie here in the window. */
	readonly onPattern: (pattern: number, chips: readonly Chip[]) => void;
	/** The canvas has a new size, and the open book lies here on it. */
	readonly onFit: (edge: Edge) => void;
};

/** A leaf in the air: from one opening to a later or an earlier one (a riffle's leaf stands for several). */
type Turn = {
	readonly from: number;
	readonly to: number;
	readonly leaf: Leaf<Paper>;
	/** 0 on the right, 1 on the left. */
	at: number;
	/** Where it goes by itself, and since when; none while a hand holds it. */
	fall: { readonly from: number; readonly to: number; readonly start: number; readonly time: number } | undefined;
};

/** Pixels to the millimetre: pages to read, and leaves that only pass. */
const SHARP = 11;
const PASSING = 5;
/** The most leaves a riffle shows, how long one starts after the other, and how long before that it is printed, in ms. */
const RIFFLE = 7;
const AFTER = 75;
const AHEAD = 90;
/** Who turns on within this time, in ms, leafs through: the next pictures are wanted more than the one in sight. */
const LEAFS = 1300;
/** A page whose colours are being picked follows in rough pictures; once they rest for this long, in ms, it gets a sharp one. */
const RESTS = 300;
const ROUGH = 6;

/** How the book comes, in ms: it glides from where it was pressed to where it lies, its cover opening on the way. */
const GLIDE = 1000;
const COVER = { start: 470, time: 900 } as const;
/** How high it is where it starts, in pixels: as the swatch. */
const SMALL = 16;
/** How long the open book takes to step back and to come again, in ms, and how much smaller it is there. */
const ASIDE = { time: 620, less: 0.26 } as const;
/** How high a colour rises under the pointer, in cm; and what share of it all do while none, or another, is pointed at. */
const RISE = 0.42;
const READY = 0.42;
const BESIDE = 0.2;
/** Pixels to the millimetre of what is drawn over a page while a pointer is on it. */
const OVER = 7;
/** The longest step of its clock: what keeps a frame from being drawn holds the book up and doesn't make it jump. */
const STEP = 40;

const ease = (t: number): number => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

/** A leaf's two sides over one bending geometry. */
class Leaf<Skin extends THREE.Material> {
	readonly group = new THREE.Group();
	readonly #geometry = new THREE.PlaneGeometry(1, 1, COLUMNS, 1);
	readonly #behind = new THREE.BufferGeometry();
	readonly front: Skin;
	readonly back: Skin;

	/** `back` is a material for back sides. */
	constructor(front: Skin, back: Skin) {
		this.front = front;
		this.back = back;
		// The back shows the same surface from behind, where its picture would be mirrored.
		const uv = this.#geometry.getAttribute("uv").clone();
		for (let at = 0; at < uv.count; at++) uv.setX(at, 1 - uv.getX(at));
		this.#behind.index = this.#geometry.index;
		this.#behind.setAttribute("position", this.#geometry.getAttribute("position"));
		this.#behind.setAttribute("normal", this.#geometry.getAttribute("normal"));
		this.#behind.setAttribute("uv", uv);
		for (const [geometry, material] of [
			[this.#geometry, this.front],
			[this.#behind, this.back],
		] as const) {
			const mesh = new THREE.Mesh(geometry, material);
			mesh.castShadow = true;
			mesh.receiveShadow = true;
			this.group.add(mesh);
		}
	}

	bend({ x, z }: Curve, lift: number) {
		const at = this.#geometry.getAttribute("position") as THREE.BufferAttribute;
		for (let row = 0; row < 2; row++)
			for (let column = 0; column <= COLUMNS; column++)
				at.setXYZ(
					row * (COLUMNS + 1) + column,
					x[column]!,
					(row === 0 ? 0.5 : -0.5) * LEAF.height,
					z[column]! + lift,
				);
		at.needsUpdate = true;
		this.#geometry.computeVertexNormals();
		this.#geometry.computeBoundingSphere();
		this.#behind.boundingSphere = this.#geometry.boundingSphere;
	}

	dispose() {
		this.#geometry.dispose();
		this.#behind.dispose();
		this.front.dispose();
		this.back.dispose();
	}
}

/** A stack of pages: the page on top, and the paper's edges below it. */
class Stack {
	readonly group = new THREE.Group();
	readonly top: THREE.Mesh<THREE.PlaneGeometry, Paper>;
	readonly #edges: THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>;
	readonly #side: Side;

	constructor(side: Side, edge: THREE.Texture) {
		this.#side = side;
		this.top = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, COLUMNS, 1), new Paper());
		this.top.receiveShadow = true;
		const geometry = new THREE.BufferGeometry();
		const points = (COLUMNS + 1) * 4 + 4;
		geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(points * 3), 3));
		geometry.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(points * 2), 2));
		const index: number[] = [];
		for (let strip = 0; strip < 2; strip++)
			for (let column = 0; column < COLUMNS; column++) {
				const a = strip * (COLUMNS + 1) * 2 + column * 2;
				index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
			}
		const fore = (COLUMNS + 1) * 4;
		index.push(fore, fore + 1, fore + 2, fore + 2, fore + 1, fore + 3);
		geometry.setIndex(index);
		this.#edges = new THREE.Mesh(
			geometry,
			new THREE.MeshLambertMaterial({ map: edge, side: THREE.DoubleSide, flatShading: true }),
		);
		this.#edges.castShadow = true;
		this.group.add(this.top, this.#edges);
	}

	/** Lies `height` thick: the resting curve of the leaf on top of it. */
	lie(height: number) {
		const left = this.#side === "left";
		const { x, z } = left ? curveOf(1, 0, height) : curveOf(0, height, 0);
		const top = this.top.geometry.getAttribute("position") as THREE.BufferAttribute;
		// Its columns run from left to right, a left page's from the fore edge in.
		for (let row = 0; row < 2; row++)
			for (let column = 0; column <= COLUMNS; column++) {
				const at = left ? COLUMNS - column : column;
				top.setXYZ(row * (COLUMNS + 1) + column, x[at]!, (row === 0 ? 0.5 : -0.5) * LEAF.height, z[at]!);
			}
		top.needsUpdate = true;
		this.top.geometry.computeVertexNormals();
		this.top.geometry.computeBoundingSphere();

		const edges = this.#edges.geometry.getAttribute("position") as THREE.BufferAttribute;
		const uv = this.#edges.geometry.getAttribute("uv") as THREE.BufferAttribute;
		for (let strip = 0; strip < 2; strip++) {
			const y = (strip === 0 ? -0.5 : 0.5) * LEAF.height;
			for (let column = 0; column <= COLUMNS; column++) {
				const at = (strip * (COLUMNS + 1) + column) * 2;
				edges.setXYZ(at, x[column]!, y, z[column]!);
				edges.setXYZ(at + 1, x[column]!, y, 0);
				// The head and the foot show plain paper: the texture's first column.
				uv.setXY(at, 0.002, z[column]! / THICK);
				uv.setXY(at + 1, 0.002, 0);
			}
		}
		const fore = (COLUMNS + 1) * 4;
		for (let corner = 0; corner < 4; corner++) {
			const up = corner % 2 === 0;
			edges.setXYZ(fore + corner, x[COLUMNS]!, (corner < 2 ? -0.5 : 0.5) * LEAF.height, up ? z[COLUMNS]! : 0);
			uv.setXY(fore + corner, corner < 2 ? 0.01 : 1, up ? z[COLUMNS]! / THICK : 0);
		}
		edges.needsUpdate = true;
		uv.needsUpdate = true;
		this.#edges.geometry.computeVertexNormals();
		this.#edges.geometry.computeBoundingSphere();
		this.group.visible = height > 0;
	}

	dispose() {
		this.top.geometry.dispose();
		this.top.material.dispose();
		this.#edges.geometry.dispose();
		this.#edges.material.dispose();
	}
}

/** A pattern's colours as chips that rise off its page under a pointer: from there they fly when it is pressed. */
class Chips {
	readonly group = new THREE.Group();
	readonly side: Side;
	readonly pattern: number;
	readonly spot: Spot;
	readonly boxes: readonly Swatch[];
	/** Whether they rise, or lie down again; and the one pointed at. */
	risen = true;
	at: number | undefined;
	readonly #up: number[];
	/** Which are high enough for bare paper below: near the spine a page bends over what lies flat on it. */
	#bare: readonly boolean[] = [];
	#age = 0;
	/** What lies over their page: bare paper where they were printed, and what the colour pointed at dresses. */
	readonly #over: THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>;
	readonly #texture: THREE.CanvasTexture;
	readonly #glow: Glow;
	readonly #still: boolean;
	readonly #chips: readonly THREE.Mesh<THREE.ShapeGeometry, THREE.MeshLambertMaterial>[];

	constructor(side: Side, spot: Spot, page: THREE.BufferGeometry, still: boolean) {
		this.side = side;
		this.spot = spot;
		this.pattern = spot.pattern;
		this.boxes = chipsOf(spot);
		const colors = spot.outfit?.colors ?? [];
		this.#chips = this.boxes.map(({ w, h }, at) => {
			const [x, y, r] = [w / 20, h / 20, 0.09];
			const shape = new THREE.Shape()
				.moveTo(r - x, -y)
				.lineTo(x - r, -y)
				.quadraticCurveTo(x, -y, x, r - y)
				.lineTo(x, y - r)
				.quadraticCurveTo(x, y, x - r, y)
				.lineTo(r - x, y)
				.quadraticCurveTo(-x, y, -x, y - r)
				.lineTo(-x, r - y)
				.quadraticCurveTo(-x, -y, r - x, -y);
			const chip = new THREE.Mesh(
				new THREE.ShapeGeometry(shape),
				new THREE.MeshLambertMaterial({ color: colors[at]! }),
			);
			chip.castShadow = true;
			this.group.add(chip);
			return chip;
		});
		this.#still = still;
		this.#up = this.boxes.map(() => 0);
		this.#glow = new Glow(0.7, 0.34, still);
		const canvas = document.createElement("canvas");
		canvas.width = PAGE.width * OVER;
		canvas.height = PAGE.height * OVER;
		this.#texture = new THREE.CanvasTexture(canvas);
		this.#texture.colorSpace = THREE.SRGBColorSpace;
		// Drawn anew in every frame: smaller copies of it would cost more than they give.
		this.#texture.generateMipmaps = false;
		this.#texture.minFilter = THREE.LinearFilter;
		// It bends as the page does, being the same surface.
		this.#over = new THREE.Mesh(page, new THREE.MeshLambertMaterial({ map: this.#texture, transparent: true }));
		this.#over.position.z = 0.012;
		this.#over.receiveShadow = true;
		this.group.add(this.#over);
		this.#draw(0);
	}

	#draw(step: number) {
		const pen = (this.#texture.image as HTMLCanvasElement).getContext("2d")!;
		pen.setTransform(OVER, 0, 0, OVER, 0, 0);
		pen.clearRect(0, 0, PAGE.width, PAGE.height);
		onPreview(pen, this.spot, (view) => this.#glow.draw(pen, view, step));
		drawBare(pen, this.spot, this.#bare);
		this.#texture.needsUpdate = true;
	}

	/** Points at colour `at`, or at none. */
	point(at: number | undefined) {
		if (at === this.at) return;
		this.at = at;
		this.#glow.show(at === undefined ? undefined : hintOf(this.spot, at, lookHere()));
		this.#draw(0);
	}

	/** Whether they lie on the page and are to stay there. */
	get rests(): boolean {
		return !this.risen && this.#glow.gone && this.#up.every((up) => up === 0);
	}

	/** How high chip `at` is. */
	lift(at: number): number {
		return RISE * this.#up[at]!;
	}

	#goal(at: number): number {
		if (!this.risen || this.#still) return 0;
		return this.at === undefined ? READY : this.at === at ? 1 : BESIDE;
	}

	/** Moves them on by `step` ms; answers whether they still move. */
	move(step: number): boolean {
		this.#age += step;
		// One after the other at first; later each follows the pointer at once, fast and then ever slower.
		const share = 1 - Math.exp(-step / 75);
		for (const [at, up] of this.#up.entries()) {
			const goal = this.#goal(at);
			if (this.risen && this.at === undefined && this.#age < at * 24) continue;
			this.#up[at] = Math.abs(goal - up) < 0.004 ? goal : up + (goal - up) * share;
		}
		const glows = this.#glow.moves;
		const bare = this.#up.map((up) => up > 0.12);
		const changed = bare.some((is, at) => is !== (this.#bare[at] ?? false));
		this.#bare = bare;
		if (glows || changed) this.#draw(step);
		return glows || this.#up.some((up, at) => up !== this.#goal(at));
	}

	/** Puts them over the page, whose points `on` knows. */
	lay(on: (x: number, y: number) => THREE.Vector3) {
		for (const [at, chip] of this.#chips.entries()) {
			const { x, y, w, h } = this.boxes[at]!;
			const [left, right] = [on(x, y + h / 2), on(x + w, y + h / 2)];
			chip.position.copy(left).add(right).multiplyScalar(0.5);
			chip.position.z += 0.02 + this.lift(at);
			chip.rotation.y = -Math.atan2(right.z - left.z, right.x - left.x);
		}
	}

	dispose() {
		for (const { geometry, material } of this.#chips) {
			geometry.dispose();
			material.dispose();
		}
		// Its surface is the page's.
		this.#over.material.dispose();
		this.#texture.dispose();
	}
}

/** The fore edge: hundreds of sheets, and on the right the bands of the colour chips at the back of the book. */
function edgeTexture(bands: boolean): THREE.CanvasTexture {
	const canvas = document.createElement("canvas");
	canvas.width = 512;
	canvas.height = 256;
	const pen = canvas.getContext("2d")!;
	pen.fillStyle = "#f1efea";
	pen.fillRect(0, 0, 512, 256);
	for (let y = 0; y < 256; y += 2) {
		pen.fillStyle = `rgb(70 60 50 / ${0.05 + 0.1 * Math.abs(Math.sin(y * 12.9898))})`;
		pen.fillRect(0, y, 512, 1);
	}
	if (bands) {
		const colors = [29, 154, 76, 151, 33, 124].flatMap((pattern) => bookOutfit(pattern)!.colors);
		for (let line = 0; line < 28; line++) {
			pen.fillStyle = colors[line % colors.length]!;
			for (let chip = 0; chip < 5; chip++) pen.fillRect(16 + chip * 100, 255 - line * 2, 88, 2);
		}
	}
	const texture = new THREE.CanvasTexture(canvas);
	texture.colorSpace = THREE.SRGBColorSpace;
	return texture;
}

export class Booklet {
	readonly #canvas: HTMLCanvasElement;
	readonly #events: BookletEvents;
	readonly #still: boolean;
	readonly #renderer: THREE.WebGLRenderer;
	readonly #scene = new THREE.Scene();
	readonly #camera = new THREE.PerspectiveCamera(26, 1, 1, 200);
	readonly #book = new THREE.Group();
	readonly #left: Stack;
	readonly #right: Stack;
	readonly #front: Leaf<THREE.MeshLambertMaterial>;
	readonly #back: THREE.Mesh<THREE.BoxGeometry, THREE.MeshLambertMaterial>;
	readonly #edges = [edgeTexture(false), edgeTexture(true)] as const;
	readonly #prints = new Map<string, Print>();
	/** The pictures for the pages open and those next to them, by what they show (`shownOn`), in the scheme worn now. */
	#pictures = new Map<string, HTMLCanvasElement>();
	#picturing = false;
	/** Whether one couldn't be made: no other is tried, and the shapes stay. */
	#failed = false;
	/** Until when the colours of a page may still be changing, and what looks again then. */
	#rests = 0;
	#timer: ReturnType<typeof setTimeout> | undefined;
	/** Which way the last leaf went, when, and whether another had gone shortly before. */
	#way = { by: 1, since: Number.NEGATIVE_INFINITY, leafs: false };
	#over = false;
	readonly #resize: ResizeObserver;
	readonly #ray = new THREE.Raycaster();
	readonly #turns: Turn[] = [];

	#dress: Dress;
	/** Where the book lies open once every leaf has landed. */
	#opening = 0;
	/** How far the cover is open. */
	#cover = 0;
	/** The book on its way here: from where, for how long, and when its last frame was; none once the cover is open. */
	#coming: { readonly from: Point; time: number; last: number | undefined } | undefined;
	#then = 0;
	/** How far the open book has stepped back for the page behind it, and where that goes to since when. */
	#aside = { from: 0, to: 0, start: 0 };
	#chips: Chips | undefined;
	/** The colour last told of. */
	#told: string | undefined;
	#last = 0;
	#tilt = { x: 0, y: 0, toX: 0, toY: 0 };
	#frame = 0;
	#press:
		| { readonly x: number; readonly y: number; readonly side: Side | undefined; turn: Turn | undefined }
		| undefined;
	/** The leaf a resting pointer lifts by its corner. */
	#lifted: Turn | undefined;

	constructor(canvas: HTMLCanvasElement, dress: Dress, still: boolean, events: BookletEvents) {
		this.#canvas = canvas;
		this.#events = events;
		this.#still = still;
		this.#dress = dress;
		this.#renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
		this.#renderer.shadowMap.enabled = true;
		this.#renderer.shadowMap.type = THREE.PCFSoftShadowMap;

		// A page lying flat shows its colours as they are: the lights add up to one there, less on a slope.
		const sun = new THREE.DirectionalLight("#ffffff", Math.PI * 0.42);
		sun.position.set(-9, 13, 24);
		sun.castShadow = true;
		sun.shadow.mapSize.set(2048, 2048);
		sun.shadow.radius = 5;
		sun.shadow.bias = -0.0006;
		sun.shadow.normalBias = 0.03;
		Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 13, bottom: -13, near: 5, far: 50 });
		const slant = sun.position.clone().normalize().z;
		this.#scene.add(sun, new THREE.AmbientLight("#ffffff", Math.PI * (1 - 0.42 * slant)));

		const table = new THREE.Mesh(new THREE.PlaneGeometry(90, 70), new THREE.ShadowMaterial({ opacity: 0.24 }));
		table.position.z = -0.12;
		table.receiveShadow = true;
		this.#scene.add(table, this.#book);

		this.#left = new Stack("left", this.#edges[0]);
		this.#right = new Stack("right", this.#edges[1]);
		this.#front = new Leaf(
			new THREE.MeshLambertMaterial({ map: this.#coverTexture() }),
			new THREE.MeshLambertMaterial({ color: BOARD, side: THREE.BackSide }),
		);
		this.#back = new THREE.Mesh(
			new THREE.BoxGeometry(LEAF.width, LEAF.height, 0.05),
			new THREE.MeshLambertMaterial({ color: BOARD }),
		);
		this.#back.position.set(LEAF.width / 2, 0, -0.05);
		this.#back.castShadow = true;
		this.#book.add(this.#left.group, this.#right.group, this.#front.group, this.#back);

		this.#resize = new ResizeObserver(() => this.#fit());
		this.#resize.observe(canvas);
		canvas.addEventListener("pointerdown", this.#down);
		canvas.addEventListener("pointermove", this.#move);
		canvas.addEventListener("pointerup", this.#up);
		canvas.addEventListener("pointercancel", this.#cancel);
		canvas.addEventListener("pointerleave", this.#leave);
		// After three.js, which listens first and makes everything anew.
		canvas.addEventListener("webglcontextrestored", this.#restored);
		this.#show();
		this.#fit();
	}

	/** Comes out of `from`, a point of the window, opens the cover, then turns to `opening`. */
	open(opening: number, from: Point) {
		if (this.#still) {
			this.#cover = 1;
			this.#opening = opening;
			this.#show();
		} else {
			this.#then = opening;
			this.#coming = { from, time: 0, last: undefined };
		}
		this.#events.onOpening(opening);
		this.#wake();
		// The pictures are made once the book lies still (`#tidy`), as each holds up frames. What they need comes meanwhile;
		// if it doesn't, they say so.
		for (const { scene } of this.#near()) partsOf(this.#events.ask, scene).catch(() => {});
	}

	/** Steps back, small and low, so that the page behind is in sight, or comes again. */
	stepBack(aside: boolean) {
		const to = aside ? 1 : 0;
		if (this.#still || this.#aside.to === to) return;
		const now = performance.now();
		this.#aside = { from: this.#asideAt(now), to, start: now };
		this.#wake();
	}

	#asideAt(now: number): number {
		const { from, to, start } = this.#aside;
		return from + (to - from) * ease(clamp((now - start) / ASIDE.time));
	}

	/** Turns to `opening`: one leaf to the next one, a riffle of a few to one far off. */
	turnTo(opening: number) {
		const to = Math.min(this.#dress.layout.last, Math.max(0, opening));
		this.#dropLifted();
		if (to !== this.#opening) this.#dropChips();
		if (this.#cover < 1) {
			this.#then = to;
			this.#events.onOpening(to);
			return;
		}
		if (to === this.#opening) return;
		this.#events.onOpening(to);
		this.#turned(to);
		if (this.#still) {
			this.#opening = to;
			this.#show();
			this.#wake();
			return;
		}
		const from = this.#opening;
		const forward = to > from;
		// Leaves don't pass through each other: those still going the other way land first.
		if (this.#turns.some((turn) => turn.to > turn.from !== forward)) this.#land();
		const leaves = this.#leaves(to);
		const now = performance.now();
		const waiting = this.#turns.length;
		for (const [at, leaf] of leaves.entries()) {
			// A riffle's leaves lie under each other: each is printed shortly before the one over it lifts.
			const riffles = leaves.length > 2;
			const turn = this.#lift(leaf.from, leaf.to, riffles ? undefined : leaf.scale);
			turn.fall = {
				from: forward ? 0 : 1,
				to: forward ? 1 : 0,
				start: now + at * AFTER + (waiting > 0 ? 40 : 0),
				time: riffles ? 620 : 820,
			};
		}
		this.#opening = to;
		this.#show();
		this.#wake();
	}

	/** The leaves that take the book from where it is open to `to`. */
	#leaves(to: number): readonly { readonly from: number; readonly to: number; readonly scale: number }[] {
		const from = this.#opening;
		const leaves = Math.min(RIFFLE, Math.abs(to - from));
		const step = (index: number) => from + Math.round(((to - from) * index) / leaves);
		return Array.from({ length: leaves }, (_, at) => ({
			from: step(at),
			to: step(at + 1),
			scale: leaves > 2 ? PASSING : SHARP,
		}));
	}

	/** Takes note of a turn to `to`. */
	#turned(to: number) {
		const now = performance.now();
		this.#way = { by: Math.sign(to - this.#opening), since: now, leafs: now - this.#way.since < LEAFS };
	}

	/**
	 * Changes what the pages wear: the seal, and all previews with the theme's scheme. Those in sight keep their print
	 * until the new one is made and comes up (`#picture`).
	 */
	dress({ worn, scheme }: Pick<Dress, "worn" | "scheme">) {
		if (worn === this.#dress.worn && scheme === this.#dress.scheme) return;
		if (scheme !== this.#dress.scheme) this.#pictures = new Map();
		this.#dress = { ...this.#dress, worn, scheme };
		const shown = this.#shown();
		for (const print of this.#prints.values()) if (!shown.has(print) && this.#isOld(print)) this.#drop(print);
		// An open book never shows its cover again.
		if (this.#cover < 1) {
			this.#front.front.map?.dispose();
			this.#front.front.map = this.#coverTexture();
		}
		this.#wake();
	}

	/**
	 * Lays the book out anew: a pattern of one's own has other colours, came or went. Where it is open it stays open, also
	 * as the last opening moves.
	 */
	lay(layout: Layout, blank: readonly string[]) {
		const { layout: before, blank: said } = this.#dress;
		if (layout === before && blank === said) return;
		this.#dress = { ...this.#dress, layout, blank };
		const opening = layout.openingAfter(before, this.#opening);
		const moved = layout.last !== before.last || opening !== this.#opening;
		if (moved) {
			this.#dropLifted();
			// A leaf in the hand, too, was between openings that may be others now.
			if (this.#press?.turn !== undefined) this.#press = undefined;
			this.#canvas.style.cursor = "";
			this.#land();
			this.#then = layout.openingAfter(before, this.#then);
			this.#opening = opening;
		}
		const risen = this.#chips && layout.pageOf(this.#chips.pattern);
		if (risen === undefined || shownOn(risen) !== shownOn(this.#chips!.spot)) this.#dropChips();
		const shown = this.#shown();
		for (const print of this.#prints.values()) if (!shown.has(print) && this.#isOld(print)) this.#drop(print);
		if (moved) this.#show();
		this.#rests = performance.now() + RESTS;
		clearTimeout(this.#timer);
		this.#timer = setTimeout(() => void this.#picture(), RESTS);
		this.#wake();
		void this.#picture();
	}

	dispose() {
		this.#over = true;
		clearTimeout(this.#timer);
		cancelAnimationFrame(this.#frame);
		this.#resize.disconnect();
		this.#canvas.removeEventListener("pointerdown", this.#down);
		this.#canvas.removeEventListener("pointermove", this.#move);
		this.#canvas.removeEventListener("pointerup", this.#up);
		this.#canvas.removeEventListener("pointercancel", this.#cancel);
		this.#canvas.removeEventListener("pointerleave", this.#leave);
		this.#canvas.removeEventListener("webglcontextrestored", this.#restored);
		this.#dropChips();
		for (const turn of this.#turns) turn.leaf.dispose();
		this.#left.dispose();
		this.#right.dispose();
		this.#front.front.map?.dispose();
		this.#front.dispose();
		for (const made of [...this.#prints.values(), ...this.#edges]) made.dispose();
		this.#renderer.dispose();
	}

	#coverTexture(): THREE.CanvasTexture {
		return this.#textureOf(drawCover(this.#dress, SHARP));
	}

	#textureOf(canvas: HTMLCanvasElement): THREE.CanvasTexture {
		const texture = new THREE.CanvasTexture(canvas);
		texture.colorSpace = THREE.SRGBColorSpace;
		texture.anisotropy = this.#renderer.capabilities.getMaxAnisotropy();
		return texture;
	}

	#drawn(opening: number, side: Side, scale: number): THREE.CanvasTexture {
		return this.#textureOf(drawPage(opening, side, this.#dress, this.#pictures, scale));
	}

	/** What there is to print on a page now: another look is another print. */
	#lookOf(opening: number, side: Side): string {
		const { layout, worn, scheme, blank } = this.#dress;
		const page = seenOn(layout, opening, side);
		const kind = layout.openings[opening]?.kind;
		if (page === undefined) return `${kind}`;
		if (page.outfit === undefined) return `${kind} ${blank}`;
		const shown = shownOn(page);
		const sealed = page.pattern === worn ? "sealed" : "";
		return `${scheme} ${kind} ${page.label} ${sealed} ${shown} ${this.#pictures.has(shown) ? "picture" : "shapes"}`;
	}

	#isOld({ opening, side, look }: Print): boolean {
		return look !== this.#lookOf(opening, side);
	}

	/** A page's print; a sharp one serves where a passing one would do. */
	#page(opening: number, side: Side, scale: number): Print {
		const name = (of: number) => `${opening} ${side} ${of}`;
		const known = this.#prints.get(name(SHARP)) ?? this.#prints.get(name(scale));
		if (known !== undefined) return known;
		const print = new Print(opening, side, scale, this.#lookOf(opening, side), this.#drawn(opening, side, scale));
		this.#prints.set(name(scale), print);
		return print;
	}

	#drop(print: Print) {
		this.#prints.delete(`${print.opening} ${print.side} ${print.scale}`);
		print.dispose();
	}

	/** The prints on the stacks and the leaves in the air. */
	#shown(): ReadonlySet<Print | undefined> {
		const leaves = this.#turns.flatMap(({ leaf }) => [leaf.front.print, leaf.back.print]);
		return new Set([this.#left.top.material.print, this.#right.top.material.print, ...leaves]);
	}

	/** The patterns that need a picture: those shown first, then those the next leaves bring, more the way it goes. */
	#near(): readonly Page[] {
		const at = this.#cover < 1 ? this.#then : this.#opening;
		const { by } = this.#way;
		return [at, at + by, at - by, at + 2 * by].flatMap((opening) =>
			this.#dress.layout.pagesOf(opening).filter(({ outfit }) => outfit !== undefined),
		);
	}

	/** Whether a leaf is in the air, other than one a pointer only lifts. */
	#flies(): boolean {
		return this.#turns.some((turn) => turn !== this.#lifted);
	}

	/**
	 * Makes the pictures that are missing, one after the other, and prints the pages in sight anew. Both hold up frames:
	 * none is made while a leaf is in the air or a print comes up.
	 */
	async #picture() {
		if (this.#picturing) return;
		this.#picturing = true;
		while (!this.#over && !this.#flies()) {
			if (await this.#follow()) continue;
			if (performance.now() < this.#rests || [...this.#prints.values()].some(({ before }) => before !== undefined))
				break;
			const near = this.#near();
			const missing = this.#failed ? undefined : near.find((page) => !this.#pictures.has(shownOn(page)));
			// Whoever leafs through has turned on before a print has come up: the next pages are made first, so that they are
			// there. Else what is in sight comes before what isn't.
			const leafs = this.#way.leafs && missing !== undefined && near.indexOf(missing) < 4;
			if (!leafs && (await this.#renew())) continue;
			if (missing === undefined) break;
			const pictures = this.#pictures;
			const wide = Math.round(PREVIEW.width * SHARP);
			try {
				const picture = await pictureOf(this.#events.ask, missing.scene, missing.outfit!, this.#dress.scheme, wide);
				pictures.set(shownOn(missing), picture);
			} catch (error) {
				this.#failed = true;
				reportError(error);
			}
			await frame();
		}
		this.#picturing = false;
	}

	/** Gives a page in sight whose colours are being changed a print in the new ones, at once. Answers whether there was one. */
	async #follow(): Promise<boolean> {
		for (const print of this.#shown()) {
			if (print === undefined || this.#failed) continue;
			const { opening, side } = print;
			const page = spotOf(this.#dress.layout, opening, side);
			if (page?.outfit === undefined) continue;
			const shows = shownOn(page);
			// Only what was on this page before, in other colours: all else comes up like ink.
			if (!print.look.includes(` ${page.pattern} ${page.scene} `) || print.look.includes(` ${shows} `)) continue;
			const dress = this.#dress;
			const wide = Math.round(PREVIEW.width * ROUGH);
			try {
				const picture = await pictureOf(this.#events.ask, page.scene, page.outfit, dress.scheme, wide);
				if (this.#over || !this.#shown().has(print)) return true;
				const drawn = drawPage(opening, side, dress, new Map([[shows, picture]]), ROUGH);
				print.change(`${dress.scheme} ${shows} rough`, this.#textureOf(drawn));
			} catch (error) {
				this.#failed = true;
				reportError(error);
			}
			this.#wake();
			await frame();
			return true;
		}
		return false;
	}

	/**
	 * Prints the pages in sight anew for which there is something new, and lets them come up together. Those of an opening
	 * wait for each other. Answers whether there were any.
	 */
	async #renew(): Promise<boolean> {
		const made = (opening: number) =>
			(["left", "right"] as const).every((side) => {
				const page = seenOn(this.#dress.layout, opening, side);
				return this.#failed || page?.outfit === undefined || this.#pictures.has(shownOn(page));
			});
		const fresh: (readonly [Print, string, THREE.Texture])[] = [];
		for (const print of this.#shown()) {
			if (print === undefined || this.#over || !this.#isOld(print) || !made(print.opening)) continue;
			const { opening, side, scale } = print;
			const texture = this.#drawn(opening, side, scale);
			fresh.push([print, this.#lookOf(opening, side), texture]);
			this.#renderer.initTexture(texture);
			// So none of them holds up the first frame of what follows.
			await frame();
		}
		const shown = this.#shown();
		for (const [print, look, texture] of fresh)
			if (this.#over || !shown.has(print)) texture.dispose();
			else print.renew(look, texture, this.#still || !print.look.startsWith(this.#dress.scheme));
		if (fresh.length === 0) return false;
		if (!this.#over) this.#wake();
		return true;
	}

	/** Lets go of the pages nothing shows, once nothing moves. */
	#tidy() {
		const shown = this.#shown();
		for (const print of this.#prints.values()) if (!shown.has(print)) this.#drop(print);
		const near = new Set(this.#near().map(shownOn));
		for (const shows of this.#pictures.keys()) if (!near.has(shows)) this.#pictures.delete(shows);
		void this.#picture();
	}

	/** Paints a leaf: its right side is the earlier opening's, its left side the later one's. */
	#paint({ from, to, leaf }: Pick<Turn, "from" | "to" | "leaf">, scale: number) {
		// The side it comes to lie on the book with is there to be read.
		const scaleOf = (opening: number) => (opening === this.#opening ? SHARP : scale);
		leaf.front.print = this.#page(Math.min(from, to), "right", scaleOf(Math.min(from, to)));
		leaf.back.print = this.#page(Math.max(from, to), "left", scaleOf(Math.max(from, to)));
	}

	/** Takes a leaf up between two openings, printed at `scale`, or later. */
	#lift(from: number, to: number, scale: number | undefined): Turn {
		const leaf = new Leaf(new Paper(), new Paper({ side: THREE.BackSide }));
		const turn: Turn = { from, to, leaf, at: to > from ? 0 : 1, fall: undefined };
		if (scale !== undefined) this.#paint(turn, scale);
		this.#turns.push(turn);
		this.#book.add(leaf.group);
		return turn;
	}

	#remove(turn: Turn) {
		this.#turns.splice(this.#turns.indexOf(turn), 1);
		this.#book.remove(turn.leaf.group);
		turn.leaf.dispose();
	}

	/** Every leaf in the air lies down at once. */
	#land() {
		for (const turn of [...this.#turns]) this.#remove(turn);
	}

	/** Puts the right pages on the stacks: under leaves in the air, what they uncover and what they still cover. */
	#show() {
		const first = this.#turns[0];
		const last = this.#turns.at(-1);
		const forward = first !== undefined && first.to > first.from;
		const left = first === undefined ? this.#opening : forward ? first.from : last!.to;
		const right = first === undefined ? this.#opening : forward ? last!.to : first.from;
		// What a riffle's leaf has landed on is covered by the next one.
		const covered = (opening: number) => (opening === this.#opening ? SHARP : PASSING);
		this.#left.top.material.print = this.#page(left, "left", forward ? covered(left) : SHARP);
		this.#right.top.material.print = this.#page(
			right,
			"right",
			forward || first === undefined ? SHARP : covered(right),
		);
	}

	#fit() {
		const { clientWidth: width, clientHeight: height } = this.#canvas;
		if (width === 0 || height === 0) return;
		this.#renderer.setPixelRatio(Math.min(2, devicePixelRatio));
		this.#renderer.setSize(width, height, false);
		this.#camera.clearViewOffset();
		this.#camera.aspect = width / height;
		// Far enough that the open book fits both ways, with room for a leaf that stands up.
		const half = Math.tan((this.#camera.fov * Math.PI) / 360);
		const distance = Math.max(20.4 / 2 / half, (LEAF.width * 2 + 1.6) / 2 / half / this.#camera.aspect + 2);
		this.#camera.position.set(0, -distance * 0.34, distance * 0.94);
		this.#camera.lookAt(0, -0.1, 0.6);
		this.#camera.updateMatrixWorld();
		this.#camera.updateProjectionMatrix();
		// The right stack grows and shrinks as pages turn: its edge is taken where it is half as thick as it gets.
		this.#events.onFit({
			top: this.#seen(LEAF.width, LEAF.height / 2, THICK / 2),
			bottom: this.#seen(LEAF.width, -LEAF.height / 2, THICK / 2),
			head: this.#seen(LEAF.width, LEAF.height / 2, THICK).y,
			below: {
				left: this.#seen(-LEAF.width / 2, -LEAF.height / 2, 0),
				right: this.#seen(LEAF.width / 2, -LEAF.height / 2, 0),
			},
		});
		this.#wake();
	}

	/** Where the camera shows a point, in pixels of the canvas. */
	#seen(x: number, y: number, z: number): Point {
		const at = new THREE.Vector3(x, y, z).project(this.#camera);
		return { x: ((at.x + 1) / 2) * this.#canvas.clientWidth, y: ((1 - at.y) / 2) * this.#canvas.clientHeight };
	}

	#wake() {
		if (this.#frame === 0) this.#frame = requestAnimationFrame(this.#draw);
	}

	/** The browser took the graphics card away, and it is back. */
	readonly #restored = () => this.#wake();

	readonly #draw = (now: number) => {
		this.#frame = 0;
		let moves = false;
		const coming = this.#coming;
		if (coming !== undefined) {
			// The first frame is the slow one, so time runs from the second.
			coming.time += coming.last === undefined ? 0 : Math.min(STEP, now - coming.last);
			coming.last = now;
			this.#cover = ease(clamp((coming.time - COVER.start) / COVER.time));
			if (this.#cover === 1) {
				this.#coming = undefined;
				this.turnTo(this.#then);
			} else this.#prepare();
			moves = true;
		}
		let landed = false;
		for (const turn of [...this.#turns]) {
			const { fall } = turn;
			if (fall === undefined) continue;
			if (turn.leaf.front.print === undefined && now >= fall.start - AHEAD) this.#paint(turn, PASSING);
			const t = Math.min(1, Math.max(0, (now - fall.start) / fall.time));
			turn.at = fall.from + (fall.to - fall.from) * ease(t);
			if (t === 1) {
				this.#remove(turn);
				if (turn === this.#lifted) this.#lifted = undefined;
				landed = true;
			} else moves = true;
		}
		if (landed) this.#show();

		const step = Math.min(STEP, now - this.#last);
		this.#last = now;
		if (this.#chips?.move(step)) moves = true;
		for (const print of this.#prints.values()) if (print.move(step, this.#still)) moves = true;
		if (this.#chips?.rests) this.#dropChips();
		if (now < this.#aside.start + ASIDE.time) moves = true;

		const tilt = this.#tilt;
		tilt.x += (tilt.toX - tilt.x) * 0.12;
		tilt.y += (tilt.toY - tilt.y) * 0.12;
		if (Math.abs(tilt.toX - tilt.x) + Math.abs(tilt.toY - tilt.y) > 0.0005) moves = true;
		this.#lay(now);
		this.#renderer.render(this.#scene, this.#camera);
		if (moves) this.#wake();
		else if (!this.#flies()) this.#tidy();
	};

	/** Makes one page the riffle after the cover needs, if one is missing: all at once they would hold it up. */
	#prepare() {
		const then = this.#then;
		const pages: (readonly [number, Side, number])[] = [
			[then, "left", SHARP],
			[then, "right", SHARP],
		];
		for (const { from, to, scale } of this.#leaves(then))
			pages.push([Math.min(from, to), "right", scale], [Math.max(from, to), "left", scale]);
		const made = this.#prints.size;
		for (const page of pages) {
			const { texture } = this.#page(...page);
			if (this.#prints.size === made) continue;
			this.#renderer.initTexture(texture);
			return;
		}
	}

	/** Shows the book where it is on its way: the whole picture as small and as far aside as it is there still. */
	#place(from: Point, come: number) {
		const { clientWidth: width, clientHeight: height } = this.#canvas;
		const camera = this.#camera;
		camera.clearViewOffset();
		// In pixels: what is `y` up from the middle of the closed book, `z` above the table.
		const seen = (y: number, z: number) => this.#seen(0, y, z);
		const lies = seen(0, THICK / 2);
		const now = seen(0, THICK / 2 + this.#book.position.z);
		const small = SMALL / (seen(-LEAF.height / 2, THICK).y - seen(LEAF.height / 2, THICK).y);
		const scale = small + (1 - small) * come;
		// It can't come from under the buttons, where the picture ends.
		const start = { x: from.x, y: Math.min(from.y, height - SMALL) };
		// It grows out of there a little before it leaves.
		const way = come ** 1.35;
		camera.setViewOffset(
			width,
			height,
			now.x - (start.x + (lies.x - start.x) * way) / scale,
			now.y - (start.y + (lies.y - start.y) * way) / scale,
			width / scale,
			height / scale,
		);
	}

	/** Lays everything where it is right now. */
	#lay(now: number) {
		// The leaves in the air belong to a stack by how far they are over.
		let through = this.#turns.length === 0 ? this.#opening : this.#turns[0]!.from;
		for (const { from, to, at } of this.#turns) through += (to - from) * (to > from ? at : 1 - at);
		const left = (THICK * through) / this.#dress.layout.last;
		const right = THICK - left;
		this.#left.lie(this.#cover === 1 ? left : 0);
		this.#right.lie(right);
		for (const [index, { leaf, at, from, to }] of this.#turns.entries()) {
			const above = to > from ? this.#turns.length - index : index + 1;
			const over = 0.012 + 0.004 * (at < 0.5 ? above : this.#turns.length - above + 1);
			// Leaves keep apart in the air, and close to the page they lie on: there it would be seen to drop.
			leaf.bend(curveOf(at, right, left), over * Math.max(0.25, Math.min(1, 12 * Math.min(at, 1 - at))));
		}
		this.#front.bend(curveOf(this.#cover, THICK, 0, true), this.#cover === 1 ? -0.03 : 0.03);
		// Closed it lies in the middle, open its spine does.
		this.#book.position.x = (-LEAF.width / 2) * (1 - this.#cover);
		// On its way it faces the reader, held above the table by what that lowers its foot; it lies down as it lands.
		const come = this.#coming === undefined ? 1 : glide(clamp(this.#coming.time / GLIDE));
		this.#book.position.z = (1 - come) * 3;
		this.#book.rotation.set(this.#tilt.y + (1 - come) * 0.35, this.#tilt.x, (1 - this.#cover) * -0.12 * come);
		const aside = this.#asideAt(now);
		this.#book.scale.setScalar(1 - ASIDE.less * aside);
		this.#book.position.y = -1.1 * aside;
		const chips = this.#chips;
		if (chips !== undefined) chips.lay((x, y) => this.#onPage(chips.side, x, y));
		if (this.#coming === undefined) this.#camera.clearViewOffset();
		else this.#place(this.#coming.from, come);
	}

	/** Where a point of an open page is in the book; `x` and `y` in mm from the page's upper left. */
	#onPage(side: Side, x: number, y: number): THREE.Vector3 {
		const top = (side === "left" ? this.#left : this.#right).top.geometry.getAttribute("position");
		const along = clamp(x / PAGE.width) * COLUMNS;
		const column = Math.min(COLUMNS - 1, Math.floor(along));
		const share = along - column;
		const between = (one: number, other: number) => one + (other - one) * share;
		return new THREE.Vector3(
			between(top.getX(column), top.getX(column + 1)),
			(0.5 - y / PAGE.height) * LEAF.height,
			between(top.getZ(column), top.getZ(column + 1)),
		);
	}

	/** The corners of the colours of `spot` in the window, risen as they are. */
	#chipsOn(side: Side, spot: Spot): readonly Chip[] {
		const box = this.#canvas.getBoundingClientRect();
		const risen = this.#chips?.pattern === spot.pattern ? this.#chips : undefined;
		this.#book.updateMatrixWorld();
		return chipsOf(spot).map(({ x, y, w, h }, at) =>
			[
				[x, y],
				[x + w, y],
				[x + w, y + h],
				[x, y + h],
			].map(([left, top]) => {
				const point = this.#onPage(side, left!, top!);
				point.z += risen?.lift(at) ?? 0;
				const seen = this.#book.localToWorld(point).project(this.#camera);
				return { x: box.left + ((seen.x + 1) / 2) * box.width, y: box.top + ((1 - seen.y) / 2) * box.height };
			}),
		);
	}

	/** Lets the colours of the page on `side` rise, and those of another one lie down. */
	#raise(side: Side | undefined) {
		const spot = side === undefined ? undefined : spotOf(this.#dress.layout, this.#opening, side);
		if (this.#chips !== undefined && this.#chips.pattern === spot?.pattern) this.#chips.risen = true;
		else if (spot?.outfit === undefined) {
			if (this.#chips === undefined) return;
			this.#chips.risen = false;
			this.#chips.point(undefined);
		} else {
			this.#dropChips();
			const page = (side === "left" ? this.#left : this.#right).top.geometry;
			this.#chips = new Chips(side!, spot, page, this.#still);
			this.#book.add(this.#chips.group);
		}
		this.#wake();
	}

	/** Shows what colour `at` of `pattern` dresses on its open page; no pattern: nothing any more. */
	showColor(pattern: number | undefined, at?: number) {
		if (this.#cover < 1 || this.#turns.some((turn) => turn !== this.#lifted)) return;
		const side = (["left", "right"] as const).find(
			(one) => spotOf(this.#dress.layout, this.#opening, one)?.pattern === pattern,
		);
		this.#raise(pattern === undefined ? undefined : side);
		if (side !== undefined && pattern !== undefined) this.#chips?.point(at);
	}

	/** Tells of the colour under the pointer, once for each. */
	#tell(pointed: Omit<Pointed, "from"> | undefined, event: PointerEvent) {
		const name = pointed && `${pointed.pattern} ${pointed.at}`;
		if (name === this.#told) return;
		this.#told = name;
		this.#events.onColor(pointed && { ...pointed, from: { x: event.clientX, y: event.clientY } });
	}

	#dropChips() {
		if (this.#chips === undefined) return;
		this.#book.remove(this.#chips.group);
		this.#chips.dispose();
		this.#chips = undefined;
	}

	/** The page under a point of the window, and where on it, in mm. */
	#under(event: PointerEvent): { readonly side: Side; readonly x: number; readonly y: number } | undefined {
		const box = this.#canvas.getBoundingClientRect();
		this.#ray.setFromCamera(
			new THREE.Vector2(
				((event.clientX - box.left) / box.width) * 2 - 1,
				1 - ((event.clientY - box.top) / box.height) * 2,
			),
			this.#camera,
		);
		const [hit] = this.#ray.intersectObjects([this.#left.top, this.#right.top], false);
		if (hit?.uv === undefined) return undefined;
		return {
			side: hit.object === this.#left.top ? "left" : "right",
			x: hit.uv.x * PAGE.width,
			y: (1 - hit.uv.y) * PAGE.height,
		};
	}

	/** The pattern under a point and the page it is on, once the book lies still. */
	#patternUnder(event: PointerEvent): { readonly side: Side; readonly spot: Spot } | undefined {
		const page = this.#under(event);
		if (page === undefined || this.#cover < 1 || this.#turns.some((turn) => turn !== this.#lifted)) return undefined;
		const spot = spotOf(this.#dress.layout, this.#opening, page.side);
		if (spot === undefined) return undefined;
		const { x, y, w, h } = spot;
		return page.x >= x && page.x <= x + w && page.y >= y && page.y <= y + h ? { side: page.side, spot } : undefined;
	}

	/** Whether a leaf lies on `side` to be turned from it. */
	#has(side: Side): boolean {
		return side === "right" ? this.#opening < this.#dress.layout.last : this.#opening > 0;
	}

	#dropLifted() {
		const turn = this.#lifted;
		if (turn === undefined) return;
		this.#lifted = undefined;
		this.#remove(turn);
		this.#show();
	}

	/** Lets a leaf held or lifted at `turn.at` fall over, or back. */
	#release(turn: Turn, over: boolean) {
		const forward = turn.to > turn.from;
		const to = over === forward ? 1 : 0;
		turn.fall = { from: turn.at, to, start: performance.now(), time: 180 + 480 * Math.abs(to - turn.at) };
		if (over) {
			this.#turned(turn.to);
			this.#opening = turn.to;
			this.#events.onOpening(turn.to);
		}
		this.#wake();
	}

	readonly #down = (event: PointerEvent) => {
		// A book on its way isn't turned: a double click on the swatch would hit it.
		if (!event.isPrimary || event.button !== 0 || this.#cover < 1) return;
		this.#press = { x: event.clientX, y: event.clientY, side: this.#under(event)?.side, turn: undefined };
		// So that it hears of the release wherever that is.
		this.#canvas.setPointerCapture(event.pointerId);
	};

	readonly #move = (event: PointerEvent) => {
		if (!event.isPrimary) return;
		const box = this.#canvas.getBoundingClientRect();
		if (!this.#still && event.pointerType === "mouse") {
			this.#tilt.toX = ((event.clientX - box.left) / box.width - 0.5) * 0.09;
			this.#tilt.toY = ((event.clientY - box.top) / box.height - 0.5) * 0.06;
			this.#wake();
		}
		const press = this.#press;
		if (press === undefined) {
			this.#point(event);
			return;
		}
		const across = event.clientX - press.x;
		if (press.turn === undefined) {
			const side = press.side;
			const pulls = side === "right" ? across < -6 : across > 6;
			if (this.#still || side === undefined || !pulls || !this.#has(side) || this.#cover < 1) return;
			this.#dropLifted();
			this.#dropChips();
			this.#tell(undefined, event);
			this.#land();
			press.turn = this.#lift(this.#opening, this.#opening + (side === "right" ? 1 : -1), SHARP);
			this.#show();
			this.#canvas.style.cursor = "grabbing";
		}
		// The whole way over is the width of the open book on the screen.
		const way = (press.side === "right" ? -across : across) / Math.min(box.width * 0.8, box.height * 1.25);
		const far = Math.min(1, Math.max(0, way));
		press.turn.at = press.side === "right" ? far : 1 - far;
		this.#wake();
	};

	/** What a pointer that only passes shows: a hand over a pattern, a lifted leaf beside one. */
	#point(event: PointerEvent) {
		const page = this.#under(event);
		const pattern = this.#patternUnder(event);
		const turns = page !== undefined && pattern === undefined && this.#has(page.side);
		this.#canvas.style.cursor = pattern !== undefined ? "pointer" : turns ? "grab" : "";
		if (event.pointerType !== "mouse" || this.#cover < 1) return;
		const at = page && pattern && chipAt(pattern.spot, page.x, page.y);
		this.#raise(pattern?.side);
		if (pattern !== undefined) this.#chips?.point(at);
		this.#tell(pattern && at !== undefined ? { pattern: pattern.spot.pattern, at } : undefined, event);
		if (this.#still) return;
		const wanted = turns ? page.side : undefined;
		const lifted = this.#lifted && (this.#lifted.to > this.#lifted.from ? "right" : "left");
		if (wanted === lifted || (wanted !== undefined && this.#turns.length > 0)) return;
		if (this.#lifted !== undefined) {
			this.#release(this.#lifted, false);
			return;
		}
		if (wanted === undefined) return;
		const forward = wanted === "right";
		const turn = this.#lift(this.#opening, this.#opening + (forward ? 1 : -1), SHARP);
		this.#lifted = turn;
		this.#show();
		const start = performance.now();
		const rise = () => {
			if (this.#lifted !== turn || turn.fall !== undefined) return;
			const t = Math.min(1, (performance.now() - start) / 260);
			const up = 0.1 * ease(t);
			turn.at = forward ? up : 1 - up;
			this.#wake();
			if (t < 1) requestAnimationFrame(rise);
		};
		rise();
	}

	readonly #up = (event: PointerEvent) => {
		if (!event.isPrimary) return;
		const press = this.#press;
		this.#press = undefined;
		this.#canvas.style.cursor = "";
		if (press === undefined) return;
		if (press.turn !== undefined) {
			const { turn } = press;
			this.#release(turn, (turn.to > turn.from ? turn.at : 1 - turn.at) > 0.28);
			return;
		}
		if (Math.hypot(event.clientX - press.x, event.clientY - press.y) > 8) return;
		const pattern = this.#patternUnder(event);
		if (pattern !== undefined) {
			this.#events.onPattern(pattern.spot.pattern, this.#chipsOn(pattern.side, pattern.spot));
			// They are in the air now; the page keeps its print.
			this.#dropChips();
			this.#tell(undefined, event);
			this.#wake();
		} else if (press.side !== undefined) this.turnTo(this.#opening + (press.side === "right" ? 1 : -1));
	};

	readonly #cancel = (event: PointerEvent) => {
		if (!event.isPrimary) return;
		if (this.#press?.turn !== undefined) this.#release(this.#press.turn, false);
		this.#press = undefined;
	};

	readonly #leave = (event: PointerEvent) => {
		this.#tell(undefined, event);
		this.#tilt.toX = 0;
		this.#tilt.toY = 0;
		if (this.#lifted !== undefined) this.#release(this.#lifted, false);
		this.#raise(undefined);
		this.#wake();
	};
}
