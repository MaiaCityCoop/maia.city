// The pictures the paving is made of, worked out stone by stone and blade by blade at the start.
// Each repeats without a seam. Red and green hold the slope, blue how light a spot is (half is the
// kind's own colour), alpha how high it lies.
import { made } from '../render/queue';
import { halved } from '../render/slim';
import { LAYERS } from './kinds';

export const SIDE = 1024;
const ALL = SIDE * SIDE;
const WRAP = SIDE - 1;

/** A steady stream of numbers in 0..1, so every visit paves the same city. */
export function dice(seed: number): () => number {
	let s = seed >>> 0;
	return () => {
		s = (s + 0x6d2b79f5) >>> 0;
		let t = Math.imul(s ^ (s >>> 15), 1 | s);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

/** Four megabytes each. All pictures are worked out on the same few, one picture after the other:
 * fresh ones for each would be a hundred megabytes before the browser clears any away. */
let papers: Float32Array[] = [];
let used = 0;
function paper(value = 0): Float32Array {
	papers[used] ??= new Float32Array(ALL);
	return papers[used++]!.fill(value);
}

type Sheet = { light: Float32Array; high: Float32Array; steep: number };
const sheet = (light: number, steep: number): Sheet => ({
	light: paper(light),
	high: paper(),
	steep
});

/** Smooth noise that repeats: `cells` bumps a side, then finer and fainter ones on top. */
function clouds(cells: number, octaves: number, seed: number): Float32Array {
	const out = paper();
	let [size, weight, total] = [cells, 1, 0];
	const roll = dice(seed);
	for (let o = 0; o < octaves; o++, size *= 2, weight *= 0.5) {
		const grid = Float32Array.from({ length: size * size }, roll);
		total += weight;
		const step = size / SIDE;
		for (let y = 0; y < SIDE; y++) {
			const v = y * step;
			const j = Math.floor(v);
			const fv = (v - j) ** 2 * (3 - 2 * (v - j));
			const [r0, r1] = [j * size, ((j + 1) % size) * size];
			for (let x = 0; x < SIDE; x++) {
				const u = x * step;
				const i = Math.floor(u);
				const fu = (u - i) * (u - i) * (3 - 2 * (u - i));
				const k = i + 1 === size ? 0 : i + 1;
				const top = grid[r0 + i]! * (1 - fu) + grid[r0 + k]! * fu;
				const low = grid[r1 + i]! * (1 - fu) + grid[r1 + k]! * fu;
				out[y * SIDE + x]! += (top * (1 - fv) + low * fv) * weight;
			}
		}
	}
	for (let i = 0; i < ALL; i++) out[i]! /= total;
	return out;
}

/** Drops a round pebble: it covers what lies lower. */
function pebble(s: Sheet, x: number, y: number, r: number, light: number, high: number): void {
	const reach = Math.ceil(r);
	for (let dy = -reach; dy <= reach; dy++)
		for (let dx = -reach; dx <= reach; dx++) {
			const d = (dx * dx + dy * dy) / (r * r);
			if (d >= 1) continue;
			const at = (((y + dy) & WRAP) << 10) | ((x + dx) & WRAP);
			const h = high * Math.sqrt(1 - d);
			if (h <= s.high[at]!) continue;
			s.high[at] = h;
			s.light[at] = light * (0.82 + 0.18 * (1 - d));
		}
}

/** A blade or a twig: a thin line that rises along its length. */
function stroke(
	s: Sheet,
	x: number,
	y: number,
	angle: number,
	long: number,
	light: number,
	high: number
): void {
	const [c, d] = [Math.cos(angle), Math.sin(angle)];
	for (let i = 0; i < long; i++) {
		const t = i / long;
		const bend = Math.sin(t * 2.2) * long * 0.12;
		const px = Math.round(x + c * i - d * bend);
		const py = Math.round(y + d * i + c * bend);
		const h = high * (0.35 + 0.65 * Math.sin(t * 2.4));
		for (const w of t < 0.7 ? [0, 1] : [0]) {
			const at =
				(((py + (Math.abs(c) > 0.7 ? w : 0)) & WRAP) << 10) |
				((px + (Math.abs(c) > 0.7 ? 0 : w)) & WRAP);
			if (h <= s.high[at]!) continue;
			s.high[at] = h;
			s.light[at] = light * (0.62 + 0.5 * t) * (w ? 0.86 : 1);
		}
	}
}

function asphalt(): Sheet {
	const s = sheet(0.36, 2.2);
	const roll = dice(11);
	for (let n = 0; n < 95000; n++) {
		const odd = roll();
		const light = odd < 0.05 ? 0.78 : odd < 0.14 ? 0.3 : 0.42 + roll() * 0.2;
		pebble(s, roll() * SIDE, roll() * SIDE, 1.1 + roll() ** 2 * 2.6, light, 0.5 + roll() * 0.5);
	}
	return s;
}

/** The small setts of Munich's lanes: 9 cm granite cubes laid in arcs, two arcs to a repeat. */
export const SETT = { tile: 3, arc: 1.5, row: 0.1, stone: 0.098, radius: 1.06 } as const;
function setts(): Sheet {
	const s = sheet(0.24, 5);
	const { tile, arc, row, stone, radius } = SETT;
	const rows = Math.round(tile / row);
	const metre = tile / SIDE;
	const own = Float32Array.from({ length: 4096 }, dice(5));
	for (let y = 0; y < SIDE; y++)
		for (let x = 0; x < SIDE; x++) {
			const u = x * metre;
			const strip = Math.floor(u / arc);
			const across = u - (strip + 0.5) * arc;
			const rise = Math.sqrt(radius * radius - across * across);
			const v = (y * metre + rise + tile) / row;
			const r = ((Math.floor(v) % rows) + rows) % rows;
			const along = (radius * Math.asin(across / radius)) / stone + (r % 2) * 0.5 + 40;
			const k = Math.floor(along);
			const id = (r * 53 + k * 7 + strip * 1301) & 4093;
			const lean = rise / radius;
			stoneAt(s, y * SIDE + x, along - k, v - Math.floor(v), stone, row * lean, id, own);
		}
	return s;
}

/** One pixel of a hewn stone: a rounded block with its own size, tone and tilt. */
function stoneAt(
	s: Sheet,
	at: number,
	u: number,
	v: number,
	wide: number,
	tall: number,
	id: number,
	own: Float32Array
): void {
	const joint = 0.004 + own[id]! * 0.003;
	const px = Math.abs(u - 0.5 + (own[id + 1]! - 0.5) * 0.06) * wide - wide / 2 + joint;
	const py = Math.abs(v - 0.5 + (own[id + 2]! - 0.5) * 0.06) * tall - tall / 2 + joint;
	const round = Math.min(wide, tall) * 0.2;
	const out = Math.hypot(Math.max(px + round, 0), Math.max(py + round, 0)) - round;
	const depth = Math.max(-(out + Math.min(Math.max(px, py) + round, 0)), 0);
	if (out > 0 && depth <= 0) return;
	const dome = Math.min(depth / (round * 1.4), 1);
	const tilt = (u - 0.5) * (own[id + 1]! - 0.5) * 0.3 + (v - 0.5) * (own[id + 2]! - 0.5) * 0.3;
	s.high[at] = 0.25 + 0.6 * Math.sqrt(dome) * (0.8 + own[id]! * 0.2) + tilt;
	s.light[at] = (0.36 + own[id]! * 0.3) * (0.7 + 0.3 * dome);
}

function blocks(): Sheet {
	const s = sheet(0.24, 4);
	const own = Float32Array.from({ length: 4096 }, dice(6));
	const size = 0.16;
	const metre = 2.4 / SIDE;
	for (let y = 0; y < SIDE; y++)
		for (let x = 0; x < SIDE; x++) {
			const v = (y * metre) / size;
			const r = Math.floor(v);
			const u = (x * metre) / size + own[r]! * 0.9;
			const id = (r * 31 + (Math.floor(u) % 15) * 7 + 64) & 4093;
			stoneAt(s, y * SIDE + x, u - Math.floor(u), v - r, size, size, id, own);
		}
	return s;
}

function granite(): Sheet {
	const s = sheet(0.5, 0.8);
	const roll = dice(21);
	const soft = clouds(24, 4, 22);
	for (let i = 0; i < ALL; i++) {
		const grain = roll();
		s.light[i] = 0.42 + soft[i]! * 0.16 + (grain - 0.5) * 0.12;
		s.high[i] = soft[i]! * 0.5 + grain * 0.12;
	}
	for (let n = 0; n < 60000; n++) {
		const [x, y, dark] = [roll() * SIDE, roll() * SIDE, roll() < 0.45];
		const at = ((y & WRAP) << 10) | (x & WRAP);
		for (const next of [0, 1, SIDE, SIDE + 1])
			s.light[(at + next) % ALL] = dark ? 0.24 + roll() * 0.1 : 0.62 + roll() * 0.12;
	}
	return s;
}

function gravel(): Sheet {
	const s = sheet(0.4, 3);
	const roll = dice(31);
	const sand = clouds(256, 2, 32);
	for (let i = 0; i < ALL; i++) s.light[i] = 0.36 + sand[i]! * 0.2;
	for (let n = 0; n < 26000; n++)
		pebble(
			s,
			roll() * SIDE,
			roll() * SIDE,
			1.6 + roll() ** 3 * 7,
			0.36 + roll() * 0.32,
			0.3 + roll() * 0.7
		);
	return s;
}

function grass(): Sheet {
	const s = sheet(0.2, 2.6);
	const roll = dice(41);
	const tufts = clouds(20, 3, 42);
	for (let n = 0; n < 120000; n++) {
		const [x, y] = [roll() * SIDE, roll() * SIDE];
		const thick = tufts[((y & WRAP) << 10) | (x & WRAP)]!;
		const light = (0.34 + roll() * 0.34) * (0.75 + thick * 0.5);
		stroke(s, x, y, roll() * Math.PI * 2, 9 + roll() * 20, light, 0.35 + roll() * 0.65 * thick);
	}
	return s;
}

function litter(): Sheet {
	const s = sheet(0.32, 2.4);
	const roll = dice(51);
	const soil = clouds(64, 3, 52);
	for (let i = 0; i < ALL; i++) s.light[i] = 0.25 + soil[i]! * 0.25;
	for (let n = 0; n < 9000; n++)
		pebble(
			s,
			roll() * SIDE,
			roll() * SIDE,
			5 + roll() * 9,
			0.3 + roll() * 0.45,
			0.2 + roll() * 0.4
		);
	for (let n = 0; n < 3000; n++)
		stroke(s, roll() * SIDE, roll() * SIDE, roll() * 6.3, 20 + roll() * 50, 0.42, 0.8);
	return s;
}

/** Slopes from heights, and all four numbers into bytes. */
function pack({ light, high, steep }: Sheet, out: Uint8Array): void {
	// Seen from afar a picture is only its middle tone, and that must be the kind's own colour.
	const even = 0.5 / (light.reduce((a, b) => a + b, 0) / ALL);
	for (let y = 0; y < SIDE; y++) {
		const [up, down] = [((y - 1) & WRAP) << 10, ((y + 1) & WRAP) << 10];
		for (let x = 0; x < SIDE; x++) {
			const at = (y << 10) | x;
			const dx = high[(y << 10) | ((x - 1) & WRAP)]! - high[(y << 10) | ((x + 1) & WRAP)]!;
			const dy = high[up | x]! - high[down | x]!;
			const n = 1 / Math.sqrt(1 + (dx * dx + dy * dy) * steep * steep);
			out[at * 4] = 127.5 + 127.5 * dx * steep * n;
			out[at * 4 + 1] = 127.5 + 127.5 * dy * steep * n;
			out[at * 4 + 2] = Math.min(Math.max(light[at]! * even, 0), 1) * 255;
			out[at * 4 + 3] = Math.min(Math.max(high[at]!, 0), 1) * 255;
		}
	}
}

/** What years leave on a street, one repeat to 28 m: sealed cracks, stains, tone, hollows. */
export const WEAR_TILE = 28;
function wear(out: Uint8Array): void {
	const stains = clouds(14, 5, 61);
	const tone = clouds(5, 5, 62);
	const hollow = clouds(9, 3, 63);
	const roll = dice(64);
	const crack = paper();
	for (let n = 0; n < 34; n++) {
		let [x, y, angle] = [roll() * SIDE, roll() * SIDE, roll() * 6.3];
		const straight = roll() < 0.4;
		for (let i = 0, long = 120 + roll() * 380; i < long; i++) {
			angle += (roll() - 0.5) * (straight ? 0.12 : 0.55);
			x += Math.cos(angle);
			y += Math.sin(angle);
			const at = ((y & WRAP) << 10) | (x & WRAP);
			crack[at] = 1;
			crack[(at + 1) % ALL] = Math.max(crack[(at + 1) % ALL]!, 0.7);
		}
	}
	for (let i = 0; i < ALL; i++) {
		out[i * 4] = crack[i]! * 255;
		out[i * 4 + 1] = stains[i]! * 255;
		out[i * 4 + 2] = tone[i]! * 255;
		out[i * 4 + 3] = hollow[i]! * 255;
	}
}

/** All pictures, one after the other, as the texture array wants them; with fewer pixels for whoever
 * has little room, so that they never lie there at their full size. */
export function* paintPictures(side = SIDE): Generator<void, Uint8Array> {
	const each = side * side * 4;
	const out = new Uint8Array(each * LAYERS.length);
	const large = side < SIDE ? new Uint8Array(ALL * 4) : undefined;
	const make = { asphalt, setts, granite, gravel, grass, litter, blocks };
	for (const [i, name] of LAYERS.entries()) {
		const part = large ?? out.subarray(i * each, (i + 1) * each);
		used = 0;
		if (name === 'wear') wear(part);
		else pack(make[name](), part);
		if (large) out.set(halved(large, SIDE, SIDE, Math.log2(SIDE / side)), i * each);
		if (i < LAYERS.length - 1) yield;
	}
	papers = [];
	return out;
}

/** The same at once. */
export const pictures = (side = SIDE): Uint8Array => made(paintPictures(side));
