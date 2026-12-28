// The paint of the garage: the vehicles' own material, taught what it is like to be inside one.
// No snow lies on the seats and no rain wets them, and the sky reaches in through the windows
// alone. What shines by itself in a cockpit takes its colour from a row of inks on the vehicles'
// own sheet of writing. The rooms of trams and buses have a paint of their own (room/look.ts).
import { MeshDepthMaterial, RGBADepthPacking, DoubleSide } from 'three';
import { type Cards, type Paint, vehicleDepth, vehiclePaint } from '../traffic/look/material';
import { type Ink, inkAt, sheetFor } from '../traffic/look/sheet';
import { REAR_HEAD, REAR_LOOK, type Rear } from './rear';
import { type Motion, type P3, type Shape, STUFF } from '../traffic/models/shape';

export { type Ink, INKS } from '../traffic/look/sheet';

/** One more bit beside the lamps of traffic/look/material.ts: under a roof. */
export const INSIDE = 128;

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
	const at: [number, number] = [inkAt(ink), 0.5];
	s.of('display', motion, pivot).quad(a, b, c, d, [at, at, at, at]);
}

/** The share of the open sky's light that goes on from wall to wall in a car full of windows. */
const BOUNCE = 0.2;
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
}
`;

/**
 * Black things in a car are not black: grained plastic and leather send back four to six hundredths
 * of the light and hardly shine, or a wheel in front of a dashboard could not be seen at all.
 */
const GRAIN = /* glsl */ `
roughnessFactor = look.a;
if (lamp(${INSIDE}.0) && (stuff == ${STUFF.plastic} || stuff == ${STUFF.leather})) {
	bool hide = stuff == ${STUFF.leather};
	diffuseColor.rgb = max(diffuseColor.rgb, hide ? vec3(0.062, 0.058, 0.055) : vec3(0.038, 0.039, 0.042));
	roughnessFactor = hide ? 0.58 : 0.86;
}
`;

const swap = (code: string, from: string, to: string): string => {
	if (!code.includes(from)) throw new Error(`the vehicles' shader no longer has "${from}"`);
	return code.replace(from, to);
};

export function garagePaint(cards: Cards, rear: Rear): Paint {
	const paint = vehiclePaint(cards);
	const { material } = paint;
	// One looks at walls and seats from both sides here.
	material.side = DoubleSide;
	paint.paper.value = sheetFor();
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
		code = swap(code, 'roughnessFactor = look.a;', GRAIN);
		Object.assign(shader.uniforms, rear.uniforms);
		code = swap(code, 'void main() {', `${REAR_HEAD}\nvoid main() {`);
		code = swap(code, '#include <opaque_fragment>', REAR_LOOK);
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
