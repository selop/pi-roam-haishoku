// What is printed on a page, and the paper that shows it. A page is often printed twice, first with plain shapes
// (preview.ts) and then with its picture: the new print comes up through the old one as ink does in paper, a little
// sooner here than there. The graphics card does that; all that changes from frame to frame is one number.

import * as THREE from "three";
import type { Side } from "./pages.ts";

/** How long a print takes to come up, in ms; with less motion asked for it is quicker. */
const COMES = 420;
const FADES = 160;

export class Print {
	readonly opening: number;
	readonly side: Side;
	/** Pixels to the millimetre. */
	readonly scale: number;
	/** What there was to print when it was made (`lookOf` in booklet.ts). */
	look: string;
	texture: THREE.Texture;
	/** The print before, until this one has come up, and how far it has. */
	before: THREE.Texture | undefined;
	came = 1;
	/** Whether it comes up everywhere at once: patches would show on a ground that changes. */
	evenly = false;

	constructor(opening: number, side: Side, scale: number, look: string, texture: THREE.Texture) {
		this.opening = opening;
		this.side = side;
		this.scale = scale;
		this.look = look;
		this.texture = texture;
	}

	/** Has `texture` come up in place of what is there. */
	renew(look: string, texture: THREE.Texture, evenly: boolean) {
		this.evenly = evenly;
		this.before = this.texture;
		this.look = look;
		this.texture = texture;
		this.came = 0;
	}

	/** Shows `texture` at once in place of what is there. */
	change(look: string, texture: THREE.Texture) {
		this.dispose();
		this.before = undefined;
		this.came = 1;
		this.look = look;
		this.texture = texture;
	}

	/** Moves it on by `step` ms; answers whether it still comes up. */
	move(step: number, still: boolean): boolean {
		if (this.before === undefined) return false;
		this.came = Math.min(1, this.came + step / (still ? FADES : COMES));
		if (this.came < 1) return true;
		this.before.dispose();
		this.before = undefined;
		return false;
	}

	dispose() {
		this.texture.dispose();
		this.before?.dispose();
	}
}

/** Mixed as the eye sees it, not as light adds up: so no word gets paler or darker than it is before and after. */
const MIX = `
	vec4 sampledDiffuseColor = texture2D( map, vMapUv );
	if ( came < 1.0 ) {
		float soaks = mix( 0.5, soak( vMapUv * vec2( 10.5, 14.8 ) ), uneven );
		float ink = smoothstep( 0.0, 1.0, came * ( 1.0 + uneven ) - soaks * uneven );
		vec3 old = sqrt( texture2D( before, vMapUv ).rgb );
		vec3 now = mix( old, sqrt( sampledDiffuseColor.rgb ), ink );
		sampledDiffuseColor.rgb = now * now;
	}
	diffuseColor *= sampledDiffuseColor;`;

/** Where in the paper ink comes up late: soft patches about a centimetre wide, 0 to 1. */
const SOAK = `
uniform sampler2D before;
uniform float came;
uniform float uneven;
float spot( vec2 at ) { return fract( sin( dot( at, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); }
float soak( vec2 at ) {
	vec2 cell = floor( at );
	vec2 in_ = smoothstep( 0.0, 1.0, fract( at ) );
	return mix(
		mix( spot( cell ), spot( cell + vec2( 1.0, 0.0 ) ), in_.x ),
		mix( spot( cell + vec2( 0.0, 1.0 ) ), spot( cell + vec2( 1.0, 1.0 ) ), in_.x ),
		in_.y
	);
}`;

/** The paper of a page, which shows the print it is given, also while that comes up. */
export class Paper extends THREE.MeshLambertMaterial {
	#print: Print | undefined;
	readonly #ink = {
		before: { value: null as THREE.Texture | null },
		came: { value: 1 },
		uneven: { value: 0 },
	};

	get print(): Print | undefined {
		return this.#print;
	}

	set print(print: Print | undefined) {
		// Paper without a print is drawn by another program.
		if ((print === undefined) !== (this.#print === undefined)) this.needsUpdate = true;
		this.#print = print;
		this.map = print?.texture ?? null;
	}

	override onBeforeCompile(shader: THREE.WebGLProgramParametersWithUniforms) {
		Object.assign(shader.uniforms, this.#ink);
		shader.fragmentShader = shader.fragmentShader
			.replace("#include <map_pars_fragment>", `#include <map_pars_fragment>\n#ifdef USE_MAP\n${SOAK}\n#endif`)
			.replace("#include <map_fragment>", `#ifdef USE_MAP\n${MIX}\n#endif`);
	}

	override onBeforeRender() {
		if (this.#print === undefined) return;
		this.map = this.#print.texture;
		this.#ink.before.value = this.#print.before ?? this.#print.texture;
		this.#ink.came.value = this.#print.came;
		this.#ink.uneven.value = this.#print.evenly ? 0 : 0.7;
	}
}
