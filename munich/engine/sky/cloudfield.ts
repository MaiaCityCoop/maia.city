// Where there is cloud, and how thick: one formula in two languages. The graphics card marches the
// GLSL one for the picture and for the shadow on the ground; the plain one answers the gates. Keep
// them the same, line by line.
import type { Air } from '../part';
import { RIM } from './cloudmap';
import { BLOCK, MAP } from './noise';

/** Metres after which the clouds repeat, and the block of billows and its curls within. */
export const SPAN = 12000;
export const BILLOW = 3000;
export const CURL = 800;

/** What a weather makes of the clouds. Heights in metres over Marienplatz. */
export type Field = {
	base: number;
	top: number;
	/** How far down the map clouds stand: the share of the sky they cover, and their rims. */
	cover: number;
	/** 0 is separate heaps, 1 is one broad sheet. */
	broad: number;
	/** Metres from outside to deep inside a cloud, for the whole range of the map. */
	soft: number;
	/** Light lost per metre in the densest cloud. */
	dense: number;
	/** How much of one great storm there is: a tower on a shelf, with thinner cloud all around. */
	cell: number;
	/** How deep billows cut into a cloud, 1 being about 480 m. */
	bite: number;
	/** Metres over which a cloud that grows thins out at its edge. */
	skin: number;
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
	const many = smooth(0.15, 0.5, air.cover);
	out.broad = lid * (1 - 0.45 * storm);
	out.base = mix(mix(1250, 900, lid), 720, storm);
	// Cloud that rains for hours is deep, and so dark that its folds hardly show.
	const rains = smooth(0.15, 0.6, air.rain);
	out.top = mix(mix(mix(2350, 2800, many), 1900 + 900 * rains, lid), 3300, storm);
	out.soft = mix(RIM.span, 1200, lid);
	// Heaps stand where the map is this many metres inside a rim: the fewer, the smaller each one.
	const inside = -73 - 1060 * air.cover + 900 * (1 - smooth(0, 0.12, air.cover));
	const heaps = 1 - (inside - RIM.least) / RIM.span;
	out.cover = mix(heaps, air.cover + 0.265 + 0.12 * (1 - storm), lid);
	out.dense = mix(mix(0.045, 0.035, lid), 0.065, storm);
	out.bite = mix(1, 0.8, lid);
	out.cell = storm;
	out.skin = 22;
	return out;
}

/** Metres a billow may stand out over the plain dome it grows on. */
const SKIN = 100;

export const FIELD_GLSL = /* glsl */ `
const float SKIN = ${SKIN.toFixed(1)};
uniform sampler2D uCloudMap;
uniform highp sampler3D uCloudBlock;
/** base, top, cover, broad */
uniform vec4 uSlab;
/** soft, dense, bite, metres a pixel spans one metre away */
uniform vec4 uStuff;
uniform vec2 uDrift;
/** Metres the small billows have climbed: a cloud boils while it drifts. */
uniform float uRise;
/** How much of one great storm there is, and metres from a growing cloud's edge into its body. */
uniform float uCell, uSkin;
/** Clouds part around the way a high eye looks: its place, and its run per metre downwards. */
uniform vec4 uLane;
/** The eye's height once it hangs among the clouds, 0 below them. */
uniform float uLaneHigh;

/** The share of a cloud that may grow, 0 where it would stand between the eye and the city. */
float laneAt(vec3 p) {
	if (uLaneHigh <= 0.0) return 1.0;
	// The same at every height, or the clouds' feet would be cut away and their heads hang over.
	float into = max(uLaneHigh - uSlab.y, 0.0), out_ = max(uLaneHigh - uSlab.x, into + 1.0);
	vec2 from = uLane.xy + uLane.zw * into, run = uLane.zw * (out_ - into);
	float along = clamp(dot(p.xz - from, run) / max(dot(run, run), 1.0), 0.0, 1.0);
	float ragged = textureLod(uCloudMap, (p.xz - uDrift) / 2400.0, 1.0).b - 0.5;
	float wide = (320.0 + mix(into, out_, along) * 0.42) * (1.0 + 0.7 * ragged);
	float free = smoothstep(wide * 0.8, wide * 2.0, distance(p.xz, from + run * along));
	return free > 0.0 ? 0.55 + 0.45 * free : 0.0;
}
float cloudAt(vec3 p, float lod, bool curls, float part) {
	float h = p.y - uSlab.x, high = uSlab.y - uSlab.x;
	if (h <= 0.0 || h >= high) return 0.0;
	vec2 at = p.xz - uDrift;
	vec4 map = textureLod(uCloudMap, at / ${SPAN.toFixed(1)}, max(lod - 0.5, 0.0));
	float cell = 0.0;
	if (uCell > 0.0) {
		// A storm's tower stands on a shelf that hangs lower than the clouds around it.
		vec2 off = at - ${SPAN.toFixed(1)} * floor(at / ${SPAN.toFixed(1)} + 0.5) - vec2(2600.0, 1500.0);
		float ragged = textureLod(uCloudMap, at * 5.0 / ${SPAN.toFixed(1)}, lod).b - 0.5;
		cell = 1.0 - smoothstep(2700.0, 4300.0, length(off) + 1800.0 * (map.b - 0.5) + 1500.0 * ragged);
		h -= 420.0 * uCell * (1.0 - cell);
		if (h <= 0.0) return 0.0;
	}
	// Metres from here to the cloud's rim.
	float side = (mix(map.r, map.g, uSlab.w) - 1.0 + uSlab.z * part) * uStuff.x;
	if (side <= -SKIN) return 0.0;
	float rim = max(side, 30.0);
	// Heaps are domes on a flat floor, the wider the taller, and lower where they are old; sheets
	// are as thick as the place wants.
	float old = map.a * (1.0 - uSlab.w);
	float dome = min(15.0 * pow(rim, 0.55), 1.3 * rim) * (0.6 + 0.8 * map.b) * (1.0 - 0.4 * old);
	float tall = mix(dome, high * (0.3 + 0.7 * map.b), uSlab.w);
	tall = min(mix(tall, mix(tall * 0.6, high, cell), uCell), high * 0.9) * part * part * part * part;
	if (h >= tall + SKIN * 1.2 || part <= 0.0) return 0.0;
	// Straight down it is further to the skin than across it, the steeper the side the more.
	float steep = 0.55 * tall / rim;
	float deep = (tall - h) / sqrt(1.0 + steep * steep) + min(side - 30.0, 0.0);
	// Billows round what grows; what is old, and every foot, comes apart in strands.
	float torn = max(smoothstep(0.35, 0.9, old), 0.7 - 0.7 * smoothstep(0.0, 60.0, h));
	vec4 big = textureLod(uCloudBlock, vec3(at.x, p.y, at.y) / ${BILLOW.toFixed(1)}, lod);
	// The floor of a sheet hangs in folds.
	h -= 170.0 * uSlab.w * (1.0 - big.r);
	float dent = 190.0 - 190.0 * mix(big.r, big.b, torn), bump = mix(210.0, 150.0, max(torn, uSlab.w));
	if (curls) {
		vec3 fine = vec3(at.x, p.y - uRise, at.y) / ${CURL.toFixed(1)};
		vec4 small = textureLod(uCloudBlock, fine, lod + 1.9);
		dent += bump - bump * mix(small.g, small.b, torn);
		// The smallest only where a pixel can show them, and never on the soft floor of a sheet.
		float last = 0.5;
		if (lod < 0.8 && uSlab.w < 0.9) {
			vec4 tiny = textureLod(uCloudBlock, fine * 4.4, lod + 4.0);
			last = mix(tiny.g, tiny.b, torn);
		}
		dent += 80.0 - 80.0 * last;
	} else dent += 0.5 * bump + 40.0;
	float d = deep + SKIN - dent * uStuff.z * (1.0 + 0.35 * old);
	// Where it grows a cloud has a skin; elsewhere it thins out into the air.
	float wide = mix(mix(uSkin, 170.0, torn), 160.0, uSlab.w);
	return clamp(d / wide, 0.0, 1.0) * smoothstep(0.0, 40.0 + 60.0 * uSlab.w, h)
		* (0.45 + 0.55 * smoothstep(0.0, 300.0, h));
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
			((wrap(cell[2]! + d) * BLOCK + wrap(cell[1]! + b)) * BLOCK + wrap(cell[0]! + a)) * 4 + c
		]! / 255;
	const plane = (d: number) =>
		mix(mix(at(0, 0, d), at(1, 0, d), u), mix(at(0, 1, d), at(1, 1, d), u), v);
	return mix(plane(0), plane(1), w);
}

/** Billows and strands of the block at a place, mixed by how torn the cloud is there. */
const grain = (stuff: Stuff, x: number, y: number, z: number, span: number, c: number, t: number) =>
	mix(blockAt(stuff, x, y, z, span, c), blockAt(stuff, x, y, z, span, 2), t);

/** The map's channels: how tall a place grows, and how old a cloud is there. */
const [HILL, OLD] = [2, 3] as const;

/** Cloud at a place, 0 to 1, with no drift. The twin of cloudAt() above. */
export function cloudAt(
	stuff: Stuff,
	f: Field,
	x: number,
	y: number,
	z: number,
	curls = true
): number {
	let h = y - f.base;
	const high = f.top - f.base;
	if (h <= 0 || h >= high) return 0;
	const where = mix(mapAt(stuff, x, z, 0), mapAt(stuff, x, z, 1), f.broad);
	const hill = mapAt(stuff, x, z, HILL);
	let cell = 0;
	if (f.cell > 0) {
		const off = [x - SPAN * Math.floor(x / SPAN + 0.5), z - SPAN * Math.floor(z / SPAN + 0.5)];
		const ragged = mapAt(stuff, x * 5, z * 5, HILL) - 0.5;
		const far = Math.hypot(off[0]! - 2600, off[1]! - 1500) + 1800 * (hill - 0.5) + 1500 * ragged;
		cell = 1 - smooth(2700, 4300, far);
		h -= 420 * f.cell * (1 - cell);
		if (h <= 0) return 0;
	}
	const side = (where - 1 + f.cover) * f.soft;
	if (side <= -SKIN) return 0;
	const rim = Math.max(side, 30);
	const old = mapAt(stuff, x, z, OLD) * (1 - f.broad);
	const dome = Math.min(15 * rim ** 0.55, 1.3 * rim) * (0.6 + 0.8 * hill) * (1 - 0.4 * old);
	let tall = mix(dome, high * (0.3 + 0.7 * hill), f.broad);
	tall = Math.min(mix(tall, mix(tall * 0.6, high, cell), f.cell), high * 0.9);
	if (h >= tall + SKIN * 1.2) return 0;
	const steep = (0.55 * tall) / rim;
	const deep = (tall - h) / Math.sqrt(1 + steep * steep) + Math.min(side - 30, 0);
	const torn = Math.max(smooth(0.35, 0.9, old), 0.7 - 0.7 * smooth(0, 60, h));
	h -= 170 * f.broad * (1 - blockAt(stuff, x, y, z, BILLOW, 0));
	let dent = 190 - 190 * grain(stuff, x, y, z, BILLOW, 0, torn);
	const bump = mix(210, 150, Math.max(torn, f.broad));
	if (curls) {
		dent += bump - bump * grain(stuff, x, y, z, CURL, 1, torn);
		dent += 80 - 80 * grain(stuff, x * 4.4, y * 4.4, z * 4.4, CURL, 1, torn);
	} else dent += 0.5 * bump + 40;
	const d = deep + SKIN - dent * f.bite * (1 + 0.35 * old);
	const wide = mix(mix(f.skin, 170, torn), 160, f.broad);
	return clamp(d / wide) * smooth(0, 40 + 60 * f.broad, h) * (0.45 + 0.55 * smooth(0, 300, h));
}
