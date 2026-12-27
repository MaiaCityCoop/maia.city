// Where the wave's own place meets the city. Inside HOME its ground, wood and water are the truth;
// for a few dozen metres around it the city's land bends to meet it. Everything that stands in the
// city asks the bent height, and whoever paints ground or water leaves HOME to this folder.
import { cleared } from '../../city/clear';
import type { HeightAt } from '../../city/height';
import type { Arrays } from '../../city/pack';
import type { Water } from '../water/surface';
import { BRIDGE, bridgeZ, type Here, landAt, STRETCH, surfaceAt } from './plan';

/** Metres east and south of Marienplatz: from the path in the west to the wood in the east. */
export const HOME = { west: 880, east: 938, north: STRETCH.north + 0.6 } as const;
/** In the south it ends under the bridge's parapet, where the city's pavement begins. */
const SILL = 0.3;
export const southOf = (x: number): number => bridgeZ(x) + SILL;
/** Metres over which the city's land gives in. */
export const BEND = 34;

const held = (v: number, low: number, high: number) => Math.min(Math.max(v, low), high);

export const atWave = (x: number, z: number): boolean =>
	x > HOME.west && x < HOME.east && z > HOME.north && z < southOf(x);

/** 1 as soon as the place stands in the city; until then the city's own ground and water lie there. */
export const waveSeam = { uWaveThere: { value: 0 } };

/** The city's height, bent so that it runs into the wave's land. */
export function waveLand(height: HeightAt): HeightAt {
	return (x, z) => {
		const ex = held(x, HOME.west, HOME.east);
		const ez = held(z, HOME.north, southOf(ex));
		const off = Math.hypot(x - ex, z - ez);
		if (off === 0) return landAt(x, z);
		const own = height(x, z);
		if (off >= BEND) return own;
		const t = 1 - off / BEND;
		return own + (landAt(ex, ez) - height(ex, ez)) * t * t * (3 - 2 * t);
	};
}

/** Whether a height is bent to the wave's own land: a city without the place has none of its trees. */
export const onWave = (height: HeightAt): boolean =>
	Math.abs(height(HOME.east - 4, -700) - landAt(HOME.east - 4, -700)) < 0.02;

/** Metres behind the bridge's face in which the city's triangles still belong to the pavement, and
 * metres from the corners over which they come to belong to the wood instead. */
const PAVED = 5;
const CORNER = 10;
/** The same land for the city's drawn ground. Its triangles are wide: one that reaches from the street
 * down to the bank would sag below the pavement, so its points inside, which nobody sees, stay as high
 * as the street. */
export function besideWave(land: HeightAt): HeightAt {
	return (x, z) => {
		const own = land(x, z);
		const edge = southOf(x);
		if (!atWave(x, z) || edge - z > PAVED) return own;
		const share = Math.min(x - HOME.west, HOME.east - x) / CORNER;
		return own + (land(x, edge) - own) * Math.min(share, 1);
	};
}

/** For the city's water: where it is neither drawn nor asked. The stream comes out of a vault that
 * runs on under the street. */
const VAULT = { west: 900, east: 922, south: -654 } as const;
export const apart = {
	holds: (x: number, z: number): boolean =>
		atWave(x, z) || (x > VAULT.west && x < VAULT.east && z < VAULT.south && z > HOME.north),
	waterAt: (x: number, z: number, time: number, out?: Water): Water | null =>
		surfaceAt(x, z, time, out as Here | undefined)
};

/** The map lets the open stream run on under the pavement: metres along the bridge from its west end
 * and behind its face. A slab of this place lies there instead. */
export const SLAB = { from: 9.3, to: 26.3, deep: 7.3 } as const;
const [BX, BZ] = BRIDGE.west;
const TILT = Math.atan2(BRIDGE.east[1] - BZ, BRIDGE.east[0] - BX);
/** Wavers by a hand or two, so that leaf mould and lawn do not meet along a ruler. */
const EDGE = 0.45;
const f = (v: number) => v.toFixed(4);
/** For both grounds: whether the wave's own is drawn at a place. `lap` metres of both overlap. */
export const WAVE_SEAM_GLSL = /* glsl */ `
uniform float uWaveThere;
bool atWave(vec2 at, float lap) {
	if (uWaveThere < 0.5) return false;
	vec2 b = at - vec2(${f(BX)}, ${f(BZ)});
	b = vec2(b.x * ${f(Math.cos(TILT))} + b.y * ${f(Math.sin(TILT))}, b.y * ${f(Math.cos(TILT))} - b.x * ${f(Math.sin(TILT))});
	if (b.x > ${f(SLAB.from)} && b.x < ${f(SLAB.to)} && b.y > 0.0 && b.y < ${f(SLAB.deep)}) return lap > 0.0;
	vec2 p = at + ${f(EDGE)} * (sin(at.yx * 0.83 + 2.0) + 0.6 * sin(at.yx * 2.9 + at * 0.7) + 0.3 * sin(at.yx * 7.3 + at * 2.1));
	return p.x > ${f(HOME.west)} + lap && p.x < ${f(HOME.east)} - lap && p.y > ${f(HOME.north)} + lap
		&& at.y < ${f(bridgeZ(0) + SILL)} + at.x * ${f(bridgeZ(1) - bridgeZ(0))} - lap;
}
`;

/** The city's mapped trees and shrubs without those at the wave, which grows its own wood. */
export const clearOfWave = (arrays: Arrays): Arrays => cleared(arrays, atWave);
