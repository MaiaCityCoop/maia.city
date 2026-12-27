// Where the field meets the city. The height map is so smooth that the field became a bowl: here
// it is made level again, with the short steep slope in the west on which the Bavaria stands. The
// city asks this folder what of its own has to make room.
import { cleared } from '../../city/clear';
import type { HeightAt } from '../../city/height';
import type { Outline } from '../../city/outlines';
import type { Arrays } from '../../city/pack';
import { SPECIES } from '../plants/species';
import {
	CROSSING,
	HILL,
	offField,
	OVAL,
	STAIRS,
	TERRACE,
	toCity,
	toField,
	TURN,
	YEWS
} from './site';

/** The field and the terrace of the hall, in metres over Marienplatz. */
export const LEVEL = { field: -7, terrace: 2.2 } as const;
/** Metres over which the land around climbs back to its own height. */
const BEND = 31;
const ease = (t: number) => {
	const f = Math.min(Math.max(t, 0), 1);
	return f * f * (3 - 2 * f);
};

/** Whether the city has made room. Until it did, the field would lie in its ground and is not built. */
export const room = { made: false };

/** The city's height with the level field and the hall's terrace in it. */
export function wiesnLand(height: HeightAt): HeightAt {
	room.made = true;
	return (x, z) => {
		const own = height(x, z);
		if (x < -2330 || x > -1560 || z < 60 || z > 1260) return own;
		const [a, b] = toField(x, z);
		const off = offField(a, b);
		if (off >= BEND && a > -120) return own;
		const land = LEVEL.field + (own - LEVEL.field) * ease(off / BEND);
		if (a > -120 || Math.abs(b) > TERRACE.half + 30) return land;
		const beside = Math.max(Math.abs(b) - TERRACE.half, 0) / 24;
		const ahead = Math.max(a - TERRACE.east, 0) / (STEEP - TERRACE.east);
		const behind = Math.max(TERRACE.west - a, 0) / 14;
		const on = ease(1 - Math.hypot(beside, Math.max(ahead, behind)));
		const hill = land + (LEVEL.terrace - land) * on;
		// Below the terrace the lawn falls as evenly as the stairs in its middle.
		const even = 1 - ease(beside);
		return even > 0 && a > TERRACE.east ? hill + (alongStairs(a) - hill) * even : hill;
	};
}
/** Height of the straight line from the top step to the lowest. */
function alongStairs(a: number): number {
	const t = Math.min(Math.max((a - STAIRS.from) / (STAIRS.to - STAIRS.from), 0), 1);
	return LEVEL.terrace + (LEVEL.field - LEVEL.terrace) * t;
}
/** Where the slope before the terrace ends. */
const STEEP = -146;

/** 1 as soon as the field stands in the city: its ground is drawn here and not there. */
export const wiesnSeam = { uWiesnThere: { value: 0 } };

export const onHill = (a: number, b: number, less = 0): boolean =>
	a > HILL.west + less && a < HILL.east - less && b > HILL.north + less && b < HILL.south - less;

/** Whether the ground at a place of the city is this folder's own. */
export function atWiesn(x: number, z: number, less = 0): boolean {
	if (x < -2330 || x > -1560 || z < 60 || z > 1260) return false;
	const [a, b] = toField(x, z);
	return onHill(a, b, less) || offField(a, b) < -less;
}

const f = (v: number) => v.toFixed(4);
/** The same for shaders; `lap` metres of both grounds overlap. */
export const WIESN_SEAM_GLSL = /* glsl */ `
uniform float uWiesnThere;
vec2 wiesnAt(vec2 city) {
	vec2 d = city - vec2(${f(CROSSING[0])}, ${f(CROSSING[1])});
	return vec2(d.x * ${f(Math.cos(TURN))} + d.y * ${f(Math.sin(TURN))}, d.y * ${f(Math.cos(TURN))} - d.x * ${f(Math.sin(TURN))});
}
float offWiesn(vec2 at) {
	float v = (at.y - ${f(OVAL.b)}) / ${f(OVAL.long)};
	float u = (at.x - ${f(OVAL.a)} - ${f(OVAL.lean)} * v - ${f(OVAL.bow)} * v * v) / ${f(OVAL.wide)};
	float o = pow(pow(abs(u), ${f(OVAL.round)}) + pow(abs(v), ${f(OVAL.round)}), ${f(1 / OVAL.round)});
	return (o - 1.0) * length(at - vec2(${f(OVAL.a)}, ${f(OVAL.b)})) / max(o, 0.05);
}
bool onWiesnHill(vec2 at, float lap) {
	return at.x > ${f(HILL.west)} + lap && at.x < ${f(HILL.east)} - lap
		&& at.y > ${f(HILL.north)} + lap && at.y < ${f(HILL.south)} - lap;
}
bool atWiesn(vec2 city, float lap) {
	if (uWiesnThere < 0.5 || city.x < -2330.0 || city.x > -1560.0 || city.y < 60.0 || city.y > 1260.0) return false;
	vec2 at = wiesnAt(city);
	return offWiesn(at) < -lap || onWiesnHill(at, lap);
}
`;

/** The slope with its old trees stays; the way from the statue to the field is open. */
export function keepsTree(x: number, z: number): boolean {
	if (!atWiesn(x, z)) return true;
	const [a, b] = toField(x, z);
	return offField(a, b) > 1 && Math.abs(b) > 44;
}
/** The city's mapped plants and street furniture without what stood on the field, and with the two
 * shrubs at the stairs, which no map knows. */
export function clearOfWiesn(arrays: Arrays): Arrays {
	const kept = cleared(arrays, (x, z) => !keepsTree(x, z));
	const { bushAt, bushes } = kept as Record<string, Int32Array | Uint8Array | Uint16Array>;
	const more = <T extends Int32Array | Uint8Array | Uint16Array>(row: T, own: number[]): T => {
		const all = new (row.constructor as new (n: number) => T)(row.length + own.length);
		all.set(row);
		all.set(own, row.length);
		return all;
	};
	// The tall ones are grown in hill/yew.ts; these are the round shrubs at the top of the stairs.
	const low = YEWS.filter(([, , tall]) => tall < 5);
	const at = low.flatMap(([a, b]) => toCity(a, b).map((v) => Math.round(v * 100)));
	const sizes = low.flatMap(([, , tall, wide]) => [SPECIES.indexOf('bush'), tall * 10, wide * 10]);
	return { ...kept, bushAt: more(bushAt!, at), bushes: more(bushes!, sizes) } as Arrays;
}

/** The middle of the box round an outline. */
function middleOf(ring: Outline['ring']): [number, number] {
	const [xs, zs] = [ring.map((p) => p[0]), ring.map((p) => p[1])];
	return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2];
}

/** The map's plain bodies this place stands in for: hall, statue and the halls of old fairs. */
export function wiesnBodies(list: readonly Outline[]): Set<number> {
	return new Set(list.filter(({ ring }) => atWiesn(...middleOf(ring), 1)).map((o) => o.i));
}
