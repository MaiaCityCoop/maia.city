// The paint of the garage: the vehicles' own material, taught what it is like to be inside one.
// No snow lies on the seats and no rain wets them, the sky reaches in through the windows alone,
// and by night the lamps along the ceiling light everybody on board. What shines by itself in a
// cockpit takes its colour from a row of inks on the vehicles' own sheet of writing.
import { MeshDepthMaterial, RGBADepthPacking, DoubleSide, type Texture } from 'three';
import { type Cards, type Paint, vehicleDepth, vehiclePaint } from '../traffic/look/material';
import { writePaper } from '../traffic/look/paper';
import { type Motion, type P3, type Shape, STUFF } from '../traffic/models/shape';

/** Two more bits beside the lamps of traffic/look/material.ts: under a roof, and lit from it. */
export const INSIDE = 128;
export const LIT = 256;

/** The writing a thing carries that has inks instead of a destination: line 12 of the sheet. */
export const INKS = 24;
const COLOURS = [
	'#fff4e2',
	'#f2f6ff',
	'#ff9a2a',
	'#ff2a12',
	'#2f7dff',
	'#8a94a3',
	'#1b2430',
	'#5fd08a'
];
const NAMES = ['light', 'white', 'amber', 'red', 'blue', 'grey', 'night', 'green'] as const;
export type Ink = (typeof NAMES)[number];

/** A flat face that shines in an ink, corners as in Shape.quad. */
export function glowing(
	s: Shape,
	ink: Ink,
	a: P3,
	b: P3,
	c: P3,
	d: P3,
	motion: Motion = 'still',
	pivot?: P3
): void {
	const at: [number, number] = [(NAMES.indexOf(ink) + 0.5) / NAMES.length, 0.5];
	s.of('display', motion, pivot).quad(a, b, c, d, [at, at, at, at]);
}

/** The traffic's sheet with the inks added, and its taxi sign painted over: rails are plain yellow. */
function sheet(): Texture | null {
	const paper = writePaper([]);
	if (!paper) return null;
	const canvas = paper.image as HTMLCanvasElement;
	const g = canvas.getContext('2d')!;
	const [cell, line] = [canvas.width / 4, canvas.height / 32];
	const wide = (cell * 2) / COLOURS.length;
	COLOURS.forEach((colour, i) => {
		g.fillStyle = colour;
		g.fillRect(i * wide, (INKS / 2) * line, wide, line);
	});
	g.fillStyle = '#f2b400';
	g.fillRect(0, 31 * line, cell, line);
	paper.needsUpdate = true;
	return paper;
}

/** The share of the open sky's light that goes on from wall to wall in a car full of windows. */
const BOUNCE = 0.14;
/** Skin as measured on light hands, a little less orange than out in the street. */
const SKIN = [0.56, 0.335, 0.24] as const;

const ROOF = /* glsl */ `
#include <aomap_fragment>
if (lamp(${INSIDE}.0)) {
	// Little of the sky is seen from the floor of a car, much from beside its windows.
	float under = mix(0.3, 0.72, smoothstep(0.35, 1.45, vBody.y));
	reflectedLight.indirectDiffuse *= under;
	reflectedLight.indirectSpecular *= under * 0.7;
	// What falls through the windows lights the floor and the seats, and they light the ceiling.
	vec3 day = vec3(0.0);
#if NUM_HEMI_LIGHTS > 0
	day += hemisphereLights[0].skyColor + hemisphereLights[0].groundColor;
#endif
#ifdef USE_ENVMAP
	day += getIBLIrradiance(normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz));
#endif
	reflectedLight.indirectDiffuse += diffuseColor.rgb * RECIPROCAL_PI * day * ${BOUNCE};
	if (lamp(${LIT}.0)) reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(1.0, 0.92, 0.8)
		* (0.05 + 0.5 * uNight) * (0.7 + 0.3 * vUpward.y);
}
`;

const swap = (code: string, from: string, to: string): string => {
	if (!code.includes(from)) throw new Error(`the vehicles' shader no longer has "${from}"`);
	return code.replace(from, to);
};

export function garagePaint(cards: Cards): Paint {
	const paint = vehiclePaint(cards);
	const { material } = paint;
	// One looks at walls and seats from both sides here.
	material.side = DoubleSide;
	paint.paper.value = sheet();
	const base = material.onBeforeCompile.bind(material);
	material.onBeforeCompile = (shader, renderer) => {
		base(shader, renderer);
		const look = shader.uniforms.uLooks!.value[STUFF.skin];
		look.set(...SKIN, look.w);
		let code = shader.fragmentShader;
		code = swap(
			code,
			'(lamp(64.0) ? 1.0 : 0.25)',
			`(lamp(${INSIDE}.0) ? 0.0 : lamp(64.0) ? 1.0 : 0.25)`
		);
		code = swap(code, 'citySoaked = uWet', `citySoaked = (lamp(${INSIDE}.0) ? 0.0 : 1.0) * uWet`);
		code = swap(code, '* step(1.0, vPaint.w)', '* 0.0');
		shader.fragmentShader = swap(code, '#include <aomap_fragment>', ROOF);
	};
	const key = material.customProgramCacheKey();
	material.customProgramCacheKey = () => `garage ${key}`;
	return paint;
}

/** The shadow of all this. Glass throws none, or no sun would ever fall on a seat or a hand. */
export function garageDepth(cards: Cards): MeshDepthMaterial {
	const depth = vehicleDepth(cards, new MeshDepthMaterial({ depthPacking: RGBADepthPacking }));
	const base = depth.onBeforeCompile.bind(depth);
	depth.onBeforeCompile = (shader, renderer) => {
		base(shader, renderer);
		// The traffic's own shadow may know this already.
		if (shader.fragmentShader.includes('vStuff')) return;
		const code = swap(
			shader.fragmentShader,
			'#include <common>',
			'#include <common>\nflat varying float vStuff;'
		);
		shader.fragmentShader = swap(
			code,
			'#include <clipping_planes_fragment>',
			`#include <clipping_planes_fragment>
			if (abs(vStuff - ${STUFF.glass}.0) < 0.5 || abs(vStuff - ${STUFF.pane}.0) < 0.5) discard;`
		);
	};
	depth.customProgramCacheKey = () => 'garage shadow';
	return depth;
}
