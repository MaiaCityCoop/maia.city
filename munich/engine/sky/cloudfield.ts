// Where there is cloud, and how thick: one formula in two languages. The graphics card marches the
// GLSL one for the picture and for the shadow on the ground; the plain one answers the gates. Keep
// them the same, line by line.
import type { Air } from '../part';
import { BLOCK, MAP } from './noise';

/** Metres after which the clouds repeat, and the block of billows and its curls within. */
export const SPAN = 12000;
export const BILLOW = 3000;
export const CURL = 800;

/** What a weather makes of the clouds. Heights in metres over Marienplatz. */
export type Field = {
	base: number;
	top: number;
	/** How far down the ranks of the map clouds stand: the share they cover, and their rims. */
	cover: number;
	/** 0 is separate heaps, 1 is one broad sheet. */
	broad: number;
	/** How quickly a cloud grows thick from its rim inwards. */
	soft: number;
	/** Light lost per metre in the densest cloud. */
	dense: number;
	/** How deep curls eat into the rims. */
	bite: number;
};

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number) => Math.min(Math.max(v, 0), 1);
const smooth = (a: number, b: number, v: number) => {
	const t = clamp((v - a) / (b - a));
	return t * t * (3 - 2 * t);
};

export function fieldOf(air: Pick<Air, 'cover' | 'rain'>, out = {} as Field): Field {
	const lid = smooth(0.55, 0.92, air.cover);
	const storm = smooth(0.7, 1, air.rain);
	out.broad = lid * (1 - 0.45 * storm);
	out.base = mix(mix(1250, 900, lid), 720, storm);
	out.top = mix(mix(mix(1950, 2650, smooth(0.15, 0.5, air.cover)), 1900, lid), 3300, storm);
	out.soft = mix(0.62, 0.5, lid);
	// Noise carves away the outer half of every rim, so a cover asked for has to be drawn larger.
	out.cover = air.cover > 0 ? air.cover + 0.53 * out.soft + 0.12 * lid * (1 - storm) : 0;
	out.dense = mix(mix(0.055, 0.035, lid), 0.065, storm);
	out.bite = mix(0.55, 0.4, lid);
	return out;
}

export const FIELD_GLSL = /* glsl */ `
uniform sampler2D uCloudMap;
uniform highp sampler3D uCloudBlock;
/** base, top, cover, broad */
uniform vec4 uSlab;
/** soft, dense, bite, metres a pixel spans one metre away */
uniform vec4 uStuff;
uniform vec2 uDrift;
/** Clouds part around the way a high eye looks: its place, and its run per metre downwards. */
uniform vec4 uLane;
/** The eye's height once it hangs among the clouds, 0 below them. */
uniform float uLaneHigh;

/** 0 where a cloud would stand in the way: a cone that opens from the eye down to the city. */
float laneAt(vec3 p) {
	if (uLaneHigh <= 0.0) return 1.0;
	float down = uLaneHigh - p.y;
	float off = distance(p.xz, uLane.xy + uLane.zw * max(down, 0.0));
	float ragged = textureLod(uCloudMap, (p.xz - uDrift) / 2400.0, 1.0).r - 0.5;
	float wide = (320.0 + max(down, 0.0) * 0.48) * (1.0 + 0.5 * ragged);
	return smoothstep(wide * 0.75, wide * 1.5, off);
}
float cloudAt(vec3 p, float lod, bool curls, float part) {
	float h = (p.y - uSlab.x) / (uSlab.y - uSlab.x);
	if (h <= 0.0 || h >= 1.0) return 0.0;
	vec2 at = p.xz - uDrift;
	vec3 map = textureLod(uCloudMap, at / ${SPAN.toFixed(1)}, max(lod - 0.5, 0.0)).rgb;
	float rise = clamp((mix(map.r, map.g, uSlab.w) - 1.0 + uSlab.z * part) / uStuff.x, 0.0, 1.0);
	if (rise <= 0.0) return 0.0;
	// Heaps are domes on a flat floor, low at their rims; sheets are as thick as the place wants.
	float tall = mix(0.08 + 0.92 * rise * (0.3 + 0.7 * map.b), 0.5 + 0.5 * map.b, uSlab.w);
	float body = smoothstep(0.0, 0.05, h) * (1.0 - smoothstep(tall * 0.2, tall, h));
	float full = body * smoothstep(0.0, 1.0, rise);
	if (full <= 0.0) return 0.0;
	float shape = textureLod(uCloudBlock, vec3(at.x, p.y, at.y) / ${BILLOW.toFixed(1)}, lod).r;
	float d = clamp(shape - 1.0 + full * 1.25, 0.0, 1.0);
	float firm = mix(3.2, 1.6, uSlab.w), low = 0.45 + 0.55 * smoothstep(0.0, 0.25, h);
	if (d <= 0.0 || !curls) return min(d * firm * 0.6, 1.0) * low;
	vec3 fine = vec3(at.x, p.y, at.y) / ${CURL.toFixed(1)};
	float curl = textureLod(uCloudBlock, fine, lod + 1.9).g * 0.62
		+ textureLod(uCloudBlock, fine * 3.0, lod + 3.5).g * 0.38;
	// Curls bite where a cloud is thin and leave its heart alone; firm keeps the rims crisp.
	return clamp((d - (1.0 - curl) * uStuff.z * (1.0 - d)) * firm, 0.0, 1.0) * low;
}
`;

/** Reads the two noises like the graphics card does: between their texels, without mipmaps. */
export type Stuff = { map: Uint8Array; block: Uint8Array };

function mapAt({ map }: Stuff, x: number, z: number, c: number): number {
	const u = (x / SPAN) * MAP - 0.5;
	const v = (z / SPAN) * MAP - 0.5;
	const [i, j] = [Math.floor(u), Math.floor(v)];
	const at = (a: number, b: number) =>
		map[((((j + b) % MAP) + MAP) % MAP) * MAP * 4 + ((((i + a) % MAP) + MAP) % MAP) * 4 + c]! / 255;
	return mix(mix(at(0, 0), at(1, 0), u - i), mix(at(0, 1), at(1, 1), u - i), v - j);
}

function blockAt({ block }: Stuff, x: number, y: number, z: number, span: number, c: number) {
	const spot = [x, y, z].map((v) => (v / span) * BLOCK - 0.5);
	const cell = spot.map(Math.floor);
	const [u, v, w] = spot.map((s, i) => s - cell[i]!) as [number, number, number];
	const wrap = (i: number) => ((i % BLOCK) + BLOCK) % BLOCK;
	const at = (a: number, b: number, d: number) =>
		block[
			((wrap(cell[2]! + d) * BLOCK + wrap(cell[1]! + b)) * BLOCK + wrap(cell[0]! + a)) * 2 + c
		]! / 255;
	const plane = (d: number) =>
		mix(mix(at(0, 0, d), at(1, 0, d), u), mix(at(0, 1, d), at(1, 1, d), u), v);
	return mix(plane(0), plane(1), w);
}

/** Cloud at a place, 0 to 1, with no drift. The twin of cloudAt() above. */
export function cloudAt(
	stuff: Stuff,
	f: Field,
	x: number,
	y: number,
	z: number,
	curls = true
): number {
	const h = (y - f.base) / (f.top - f.base);
	if (h <= 0 || h >= 1) return 0;
	const where = mix(mapAt(stuff, x, z, 0), mapAt(stuff, x, z, 1), f.broad);
	const rise = clamp((where - 1 + f.cover) / f.soft);
	if (rise <= 0) return 0;
	const hill = mapAt(stuff, x, z, 2);
	const tall = mix(0.08 + 0.92 * rise * (0.3 + 0.7 * hill), 0.5 + 0.5 * hill, f.broad);
	const full = smooth(0, 0.05, h) * (1 - smooth(tall * 0.2, tall, h)) * smooth(0, 1, rise);
	if (full <= 0) return 0;
	const d = clamp(blockAt(stuff, x, y, z, BILLOW, 0) - 1 + full * 1.25);
	const firm = mix(3.2, 1.6, f.broad);
	const low = 0.45 + 0.55 * smooth(0, 0.25, h);
	if (d <= 0 || !curls) return Math.min(d * firm * 0.6, 1) * low;
	const curl =
		blockAt(stuff, x, y, z, CURL, 1) * 0.62 + blockAt(stuff, x * 3, y * 3, z * 3, CURL, 1) * 0.38;
	return clamp((d - (1 - curl) * f.bite * (1 - d)) * firm) * low;
}
