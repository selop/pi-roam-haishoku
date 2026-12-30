// What stands across from the applied patterns: the book prints the kimono, parasols and posters the colours come from;
// here stand drawings of our own, the shape of such a thing filled with an old Japanese pattern in those colours.

import type { Section } from "./sections.ts";

type Pen = CanvasRenderingContext2D;
type Fill = (pen: Pen, colors: readonly string[]) => void;

/** The square, in mm, that every pattern below fills. */
const SIDE = 64;

const each = (step: number, draw: (at: number) => void) => {
	for (let at = 0; at * step <= SIDE + step; at++) draw(at);
};

const shape = (pen: Pen, color: string, points: readonly (readonly [number, number])[]) => {
	pen.fillStyle = color;
	pen.beginPath();
	for (const [x, y] of points) pen.lineTo(x, y);
	pen.closePath();
	pen.fill();
};

const FILLS: readonly Fill[] = [
	// Seigaiha: waves of circles, each row over the one behind it.
	(pen, colors) => {
		const r = 6;
		each(r / 2, (row) =>
			each(r * 2, (column) => {
				const x = column * r * 2 + (row % 2) * r;
				for (let ring = 0; ring < 4; ring++) {
					pen.fillStyle = colors[(ring + (ring === 0 ? 0 : row)) % colors.length]!;
					pen.beginPath();
					pen.arc(x, (row * r) / 2 + r, r * (1 - ring * 0.25), Math.PI, 0);
					pen.fill();
				}
			}),
		);
	},
	// Uroko: triangles as scales.
	(pen, colors) =>
		each(8, (row) =>
			each(9, (column) => {
				const [x, y] = [column * 9 - (row % 2) * 4.5, row * 8];
				shape(pen, colors[1 + ((row + column) % Math.max(1, colors.length - 1))] ?? colors[0]!, [
					[x, y + 8],
					[x + 4.5, y],
					[x + 9, y + 8],
				]);
			}),
		),
	// Shippo: circles that overlap by a quarter.
	(pen, colors) => {
		const r = 6;
		pen.lineWidth = 0.9;
		each(r, (row) =>
			each(r * 2, (column) => {
				const [x, y] = [column * r * 2 + (row % 2) * r, row * r];
				pen.strokeStyle = colors[1 % colors.length]!;
				pen.beginPath();
				pen.arc(x, y, r, 0, Math.PI * 2);
				pen.stroke();
				pen.fillStyle = colors[(2 + ((row + column) % Math.max(1, colors.length - 2))) % colors.length]!;
				pen.beginPath();
				pen.arc(x, y, r * 0.3, 0, Math.PI * 2);
				pen.fill();
			}),
		);
	},
	// Shima: stripes of uneven width.
	(pen, colors) => {
		const widths = [3, 1.2, 5, 0.8, 2.2, 1.6];
		for (let x = 0, at = 1; x < SIDE; at++) {
			const width = widths[at % widths.length]!;
			pen.fillStyle = colors[at % colors.length]!;
			pen.fillRect(x, 0, width, SIDE);
			x += width;
		}
	},
	// Asanoha: hemp leaves, six rays to a star.
	(pen, colors) => {
		const r = 7;
		pen.lineWidth = 0.7;
		each(r * 1.5, (row) =>
			each(r * Math.sqrt(3), (column) => {
				const x = (column + (row % 2) / 2) * r * Math.sqrt(3);
				const y = row * r * 1.5;
				for (let ray = 0; ray < 6; ray++) {
					const at = (turn: number, far: number) =>
						[
							x + Math.sin(((ray + turn) * Math.PI) / 3) * far,
							y - Math.cos(((ray + turn) * Math.PI) / 3) * far,
						] as const;
					shape(pen, colors[1 + ((ray + row) % Math.max(1, colors.length - 1))] ?? colors[0]!, [
						[x, y],
						at(-0.16, r * 0.55),
						at(0, r * 0.96),
						at(0.16, r * 0.55),
					]);
				}
			}),
		);
	},
	// Ichimatsu: a checkerboard.
	(pen, colors) =>
		each(6, (row) =>
			each(6, (column) => {
				if ((row + column) % 2 === 0) return;
				pen.fillStyle = colors[1 + (((row * 2 + column) >> 1) % Math.max(1, colors.length - 1))] ?? colors[0]!;
				pen.fillRect(column * 6, row * 6, 6, 6);
			}),
		),
	// Kikko: hexagons within hexagons.
	(pen, colors) => {
		const r = 6.5;
		const six = (x: number, y: number, far: number) =>
			Array.from(
				{ length: 6 },
				(_, at) => [x + Math.cos((at * Math.PI) / 3) * far, y + Math.sin((at * Math.PI) / 3) * far] as const,
			);
		each(r * 1.5, (column) =>
			each(r * Math.sqrt(3), (row) => {
				const [x, y] = [column * r * 1.5, (row + (column % 2) / 2) * r * Math.sqrt(3)];
				for (let ring = 0; ring < 3; ring++)
					shape(
						pen,
						colors[(ring === 0 ? 1 : ring === 1 ? 0 : 2 + ((row + column) % colors.length)) % colors.length]!,
						six(x, y, r * (0.94 - ring * 0.3)),
					);
			}),
		);
	},
];

/** The outline of the thing a section is about, within the square. */
const OUTLINES: Readonly<Record<string, (pen: Pen) => void>> = {
	kimono: (pen) => {
		const half = [
			[4, 2],
			[30, 5],
			[31, 36],
			[17, 37],
			[13.5, 17],
			[15.5, 62],
			[0, 62],
		] as const;
		pen.moveTo(32, 2);
		for (const [x, y] of half) pen.lineTo(32 + x, y);
		for (const [x, y] of half.toReversed()) pen.lineTo(32 - x, y);
	},
	clothes: (pen) => {
		// A parasol from above: twelve ribs, the cloth hollow between them.
		for (let rib = 0; rib < 12; rib++) {
			const at = (turn: number, far: number) =>
				[32 + Math.cos((turn * Math.PI) / 6) * far, 32 + Math.sin((turn * Math.PI) / 6) * far] as const;
			if (rib === 0) pen.moveTo(...at(0, 30));
			pen.quadraticCurveTo(...at(rib + 0.5, 28), ...at(rib + 1, 30));
		}
	},
	carpets: (pen) => pen.rect(9, 2, 46, 60),
	lacquer: (pen) => {
		// A vase.
		pen.moveTo(25, 3);
		pen.lineTo(39, 3);
		pen.bezierCurveTo(35, 14, 38, 17, 47, 24);
		pen.bezierCurveTo(60, 35, 50, 54, 41, 61);
		pen.lineTo(23, 61);
		pen.bezierCurveTo(14, 54, 4, 35, 17, 24);
		pen.bezierCurveTo(26, 17, 29, 14, 25, 3);
	},
	posters: (pen) => pen.rect(11, 2, 42, 60),
	others: (pen) => {
		// A folding fan.
		pen.arc(32, 54, 50 * 0.62, Math.PI * 1.08, Math.PI * 1.92);
		pen.arc(32, 54, 9, Math.PI * 1.92, Math.PI * 1.08, true);
	},
};

/** Draws pattern `number`'s thing with its upper left at 0,0, in mm, `SIDE` wide and high. */
export function drawMotif(pen: Pen, section: Section, number: number, colors: readonly string[]): void {
	pen.save();
	pen.beginPath();
	OUTLINES[section.key]!(pen);
	pen.closePath();
	pen.save();
	pen.clip();
	pen.fillStyle = colors[0]!;
	pen.fillRect(0, 0, SIDE, SIDE);
	FILLS[(number * 3) % FILLS.length]!(pen, colors);
	if (section.key === "carpets" || section.key === "posters") {
		// A border, and on a poster a sun.
		const [x, y, w, h] = section.key === "carpets" ? [9, 2, 46, 60] : [11, 2, 42, 60];
		for (const [at, color] of [colors.at(-1)!, colors[0]!, colors[1] ?? colors[0]!].entries()) {
			pen.strokeStyle = color;
			pen.lineWidth = 2;
			pen.strokeRect(x + 1 + at * 2, y + 1 + at * 2, w - 2 - at * 4, h - 2 - at * 4);
		}
		if (section.key === "posters") {
			pen.fillStyle = colors[1] ?? colors[0]!;
			pen.beginPath();
			pen.arc(32, 26, 12, 0, Math.PI * 2);
			pen.fill();
			pen.fillStyle = colors[0]!;
			pen.fillRect(17, 45, 30, 9);
		}
	}
	if (section.key === "kimono") {
		// The collar, crossed left over right.
		pen.strokeStyle = colors.at(-1)!;
		pen.lineWidth = 2.6;
		pen.beginPath();
		pen.moveTo(37, 0);
		pen.lineTo(29, 26);
		pen.moveTo(27, 0);
		pen.lineTo(32, 16);
		pen.stroke();
	}
	pen.restore();
	pen.beginPath();
	OUTLINES[section.key]!(pen);
	pen.closePath();
	pen.strokeStyle = "rgb(30 30 30 / 0.35)";
	pen.lineWidth = 0.15;
	pen.stroke();
	pen.restore();
}
