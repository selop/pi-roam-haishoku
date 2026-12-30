// The little colour arithmetic the theme needs: sRGB and OKLCH, WCAG contrast, and a colour moved in lightness until it
// reads on a ground.

/** A colour in OKLCH: lightness 0 to 1, chroma, hue in degrees. */
export type Lch = { readonly l: number; readonly c: number; readonly h: number };

type Rgb = readonly [number, number, number];

const linear = (value: number): number => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
const encoded = (value: number): number => (value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055);

/** `#rrggbb` as linear light. */
function lightOf(hex: string): Rgb {
	const at = (from: number) => linear(Number.parseInt(hex.slice(from, from + 2), 16) / 255);
	return [at(1), at(3), at(5)];
}

export function lch(hex: string): Lch {
	const [r, g, b] = lightOf(hex);
	const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
	const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
	const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
	const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
	const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
	return {
		l: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
		c: Math.hypot(a, bb),
		h: ((Math.atan2(bb, a) * 180) / Math.PI + 360) % 360,
	};
}

function rgbOf({ l, c, h }: Lch): Rgb {
	const a = c * Math.cos((h * Math.PI) / 180);
	const b = c * Math.sin((h * Math.PI) / 180);
	const x = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
	const y = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
	const z = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
	return [
		4.0767416621 * x - 3.3077115913 * y + 0.2309699292 * z,
		-1.2684380046 * x + 2.6097574011 * y - 0.3413193965 * z,
		-0.0041960863 * x - 0.7034186147 * y + 1.707614701 * z,
	];
}

const shown = (rgb: Rgb): boolean => rgb.every((value) => value >= -0.0005 && value <= 1.0005);

/** The colour as `#rrggbb`; one sRGB can't show gives up chroma, never its lightness or hue. */
export function hex(color: Lch): string {
	const l = Math.min(1, Math.max(0, color.l));
	let [low, high] = [0, color.c];
	if (!shown(rgbOf({ ...color, l }))) {
		for (let step = 0; step < 14; step++) {
			const c = (low + high) / 2;
			if (shown(rgbOf({ ...color, l, c }))) low = c;
			else high = c;
		}
	} else low = color.c;
	return `#${rgbOf({ ...color, l, c: low })
		.map((value) =>
			Math.round(encoded(Math.min(1, Math.max(0, value))) * 255)
				.toString(16)
				.padStart(2, "0"),
		)
		.join("")}`;
}

function luminance(color: string): number {
	const [r, g, b] = lightOf(color);
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG's contrast of two colours, 1 to 21. */
export function contrast(one: string, other: string): number {
	const [a, b] = [luminance(one), luminance(other)];
	return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/** `color` as near to itself as it reads with `least` contrast on every one of `grounds`, lighter or darker as they ask. */
export function readable(color: string, grounds: readonly string[], least: number): string {
	const reads = (candidate: string) => grounds.every((ground) => contrast(candidate, ground) >= least);
	if (reads(color)) return color;
	const from = lch(color);
	const lighter = grounds.every((ground) => contrast("#ffffff", ground) > contrast("#000000", ground));
	for (let l = from.l; l >= 0 && l <= 1; l += lighter ? 0.01 : -0.01) {
		const candidate = hex({ ...from, l });
		if (reads(candidate)) return candidate;
	}
	return lighter ? "#ffffff" : "#000000";
}

/** The ink that reads best on `ground`: white or black, as only these two read on every colour. */
export function inkOn(ground: string): string {
	const [light, dark] = ["#ffffff", "#000000"];
	return contrast(light, ground) >= Math.min(4.5, contrast(dark, ground)) ? light : dark;
}
