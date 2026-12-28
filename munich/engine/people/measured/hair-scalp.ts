// The one skull all measured hair is grown on. Heads differ, but a cut is made once and worn by
// everybody, so under the hair every head turns into the same skull; the face, from the brow down,
// stays its own. Here is also how far head, neck and shoulders reach, for hair to lie on.
import type { V3 } from '../models/shape';
import { formOf, type PeopleFile, skinOf } from './file';
import type { Skin } from './contract';

const soft = (from: number, to: number, v: number) => {
	const t = Math.min(Math.max((v - from) / (to - from), 0), 1);
	return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

const commons = new WeakMap<PeopleFile, Float32Array>();
/** The mean of a man's and a woman's head, point by point. */
function common(file: PeopleFile): Float32Array {
	let own = commons.get(file);
	if (!own) {
		const [a, b] = (['man', 'woman'] as const).map((k) => skinOf(file, 'head', k, {}, 'closest'));
		own = a!.points.map((v, i) => (v + b!.points[i]!) / 2);
		commons.set(file, own);
	}
	return own;
}

/** Turns the top of a head into the common skull, from the middle of the forehead upward. */
export function settle(file: PeopleFile, skin: Skin): Skin {
	const all = common(file);
	const { points, fields } = skin;
	const size = points.length / 3;
	const [n, stored] = [size / 2, all.length / 6];
	const off = (i: number, k: number) =>
		all[(i < n ? i : i - n + stored) * 3 + k]! - points[i * 3 + k]!;
	for (const from of [0, n]) {
		// Ears go along with the skull they sit on, and keep their own shape.
		const move = [0, 0, 0];
		let sum = 0;
		for (let i = from; i < from + n; i++) {
			const root = fields.ear[i]! > 0.01 && fields.ear[i]! < 0.7 ? 1 : 0;
			sum += root;
			for (const k of [0, 1, 2]) move[k]! += root * off(i, k);
		}
		for (let i = from; i < from + n; i++) {
			const ear = fields.ear[i]!;
			const much = soft(0.14, 0.47, fields.scalp[i]!);
			for (const k of [0, 1, 2])
				points[i * 3 + k]! += mix(much * off(i, k), sum ? move[k]! / sum : 0, ear);
		}
	}
	return skin;
}

/** Ear height in the middle of the skull, from where directions over it are taken. */
export const HEART: V3 = [0, 1.668, 0.006];
/** The upright axis from which neck and shoulders are measured. */
const AXIS = 0.012;
const [COLS, ROWS] = [36, 40];
const [LOW, HIGH] = [1.34, 1.72];

type Net = { reach: Float32Array; field: Float32Array };
/** Numbers of a triangle: a corner, two sides, the middle, its size squared, the field, and 1 on an ear. */
const PER = 17;

/** Half a head, the right one, as triangles for a ray to hit. */
function triangles({ points: p, triangles: t, fields }: Skin): Float64Array {
	const out = new Float64Array((t.length / 6) * PER);
	for (let k = 0, o = 0; k < t.length / 2; k += 3, o += PER) {
		const [i, j, l] = [t[k]!, t[k + 1]!, t[k + 2]!];
		let far = 0;
		for (let c = 0; c < 3; c++) {
			out[o + c] = p[i * 3 + c]!;
			out[o + 3 + c] = p[j * 3 + c]! - p[i * 3 + c]!;
			out[o + 6 + c] = p[l * 3 + c]! - p[i * 3 + c]!;
			out[o + 9 + c] = (p[i * 3 + c]! + p[j * 3 + c]! + p[l * 3 + c]!) / 3;
		}
		for (const q of [i, j, l])
			far = Math.max(far, Math.hypot(...[0, 1, 2].map((c) => p[q * 3 + c]! - out[o + 9 + c]!)));
		out[o + 12] = far * far * 1.02;
		out[o + 13] = fields.scalp[i]!;
		out[o + 14] = fields.scalp[j]!;
		out[o + 15] = fields.scalp[l]!;
		out[o + 16] = fields.ear[i]! + fields.ear[j]! + fields.ear[l]! > 1.4 ? 1 : 0;
	}
	return out;
}

/** The furthest hit of a ray without the ears and with them, and the scalp field at the first. */
const found = { bare: 0, all: 0, field: 0 };
function hit(tris: Float64Array, ox: number, oy: number, oz: number, d: V3): typeof found {
	const [dx, dy, dz] = [d[0], d[1], d[2]];
	found.bare = found.all = found.field = 0;
	for (let o = 0; o < tris.length; o += PER) {
		const mx = tris[o + 9]! - ox;
		const my = tris[o + 10]! - oy;
		const mz = tris[o + 11]! - oz;
		const along = mx * dx + my * dy + mz * dz;
		if (along < 0 || mx * mx + my * my + mz * mz - along * along > tris[o + 12]!) continue;
		const ex = tris[o + 3]!;
		const ey = tris[o + 4]!;
		const ez = tris[o + 5]!;
		const fx = tris[o + 6]!;
		const fy = tris[o + 7]!;
		const fz = tris[o + 8]!;
		const px = dy * fz - dz * fy;
		const py = dz * fx - dx * fz;
		const pz = dx * fy - dy * fx;
		const det = ex * px + ey * py + ez * pz;
		if (Math.abs(det) < 1e-12) continue;
		const sx = ox - tris[o]!;
		const sy = oy - tris[o + 1]!;
		const sz = oz - tris[o + 2]!;
		const u = (sx * px + sy * py + sz * pz) / det;
		const qx = sy * ez - sz * ey;
		const qy = sz * ex - sx * ez;
		const qz = sx * ey - sy * ex;
		const v = (dx * qx + dy * qy + dz * qz) / det;
		if (u < -1e-4 || v < -1e-4 || u + v > 1.0002) continue;
		const t = (fx * qx + fy * qy + fz * qz) / det;
		if (t > found.all) found.all = t;
		if (t <= found.bare || tris[o + 16]) continue;
		found.bare = t;
		found.field = tris[o + 13]! * (1 - u - v) + tris[o + 14]! * u + tris[o + 15]! * v;
	}
	return found;
}

/** Fills what no ray hit from its neighbours along the row. */
function filled({ reach, field }: Net, cols: number): void {
	for (let o = 0; o < reach.length; o += cols + 1)
		for (let i = 0; i <= cols; i++) {
			if (reach[o + i]) continue;
			let [l, r] = [i, i];
			while (l >= 0 && !reach[o + l]) l--;
			while (r <= cols && !reach[o + r]) r++;
			const [a, b] = [l < 0 ? r : l, r > cols ? l : r];
			if (a < 0 || a > cols) continue;
			const t = b === a ? 0 : (i - a) / (b - a);
			reach[o + i] = mix(reach[o + a]!, reach[o + b]!, t);
			field[o + i] = mix(field[o + a]!, field[o + b]!, t);
		}
}
/** The highest of what is around each place, and that evened out. */
function eased(net: Float32Array): Float32Array {
	const around = (
		from: Float32Array,
		wide: number,
		what: (sum: number, v: number) => number,
		all: number
	) =>
		from.map((own, o) => {
			const [i, k] = [o % (COLS + 1), Math.floor(o / (COLS + 1))];
			let sum = what(0, own);
			for (let dk = -wide; dk <= wide; dk++)
				for (let di = -wide; di <= wide; di++) {
					if (!dk && !di) continue;
					const c = Math.abs(i + di);
					const r = Math.min(Math.max(k + dk, 0), ROWS);
					sum = what(sum, from[r * (COLS + 1) + (c > COLS ? 2 * COLS - c : c)]!);
				}
			return sum / all;
		});
	return around(around(net, 1, Math.max, 1), 2, (a, b) => a + b, 25);
}
const looked = (net: Float32Array, u: number, v: number): number => {
	const [x, y] = [Math.min(Math.max(u, 0), COLS - 1e-4), Math.min(Math.max(v, 0), ROWS - 1e-4)];
	const [i, k] = [Math.floor(x), Math.floor(y)];
	const o = k * (COLS + 1) + i;
	const low = mix(net[o]!, net[o + 1]!, x - i);
	return mix(low, mix(net[o + COLS + 1]!, net[o + COLS + 2]!, x - i), y - k);
};

/**
 * Where the line of hair runs lower than on the measured head: straight across the nape and not in
 * a point, and over the ear down to its rim. The skin asks for the same (look/bald.glsl.ts).
 */
export const LOWER = {
	nape: { much: 0.085, side: 0.034, wide: 0.016, back: [0.025, 0.045], up: [1.605, 1.65] },
	ear: { much: 0.15, at: 0.006, wide: 0.026, side: [0.05, 0.065], up: [1.655, 1.668, 1.685, 1.71] }
} as const;
const bell = (v: number, at: number, wide: number) => Math.exp(-(((v - at) / wide) ** 2));
const lowerAt = ([x, y, z]: V3): number => {
	const { nape, ear } = LOWER;
	const side = Math.abs(x);
	const low = soft(ear.up[0], ear.up[1], y) * soft(ear.up[3], ear.up[2], y);
	return (
		nape.much *
			bell(side, nape.side, nape.wide) *
			soft(nape.back[0], nape.back[1], z) *
			soft(nape.up[1], nape.up[0], y) +
		ear.much * bell(z, ear.at, ear.wide) * soft(ear.side[0], ear.side[1], side) * low
	);
};

export type Skull = {
	/** The point of the scalp in a direction, `off` metres above it. */
	over: (way: V3, off?: number) => V3;
	/** The scalp field in a direction: 0.5 where hair begins, and 0.12 m of way to 1 of it. */
	field: (way: V3) => number;
	/** The same field under a place, whatever its height over the scalp. */
	above: (p: V3) => number;
	/** Metres outside skin and clothes, and which way is out; `ears` counts the ears as well. */
	outside: (p: V3, ears: boolean) => { d: number; n: V3 };
};

function nets(file: PeopleFile) {
	const tris = triangles(settle(file, skinOf(file, 'head', 'woman', {}, 'closest')));
	const size = (COLS + 1) * (ROWS + 1);
	const make = (): Net => ({ reach: new Float32Array(size), field: new Float32Array(size) });
	const [skull, eared, low] = [make(), make(), make()];
	const { trunk } = formOf(file, 'woman', {});
	for (let k = 0; k <= ROWS; k++)
		for (let i = 0; i <= COLS; i++) {
			const o = k * (COLS + 1) + i;
			const round = (i / COLS) * Math.PI;
			const up = (k / ROWS - 0.5) * Math.PI;
			// Straight ahead a ray hits the seam of both halves: a hair's breadth to the right.
			const right = Math.max(Math.sin(round), 2e-4);
			const flat = Math.max(Math.cos(up), 1e-3);
			const d: V3 = [right * flat, Math.sin(up), -Math.cos(round) * flat];
			const ball = hit(tris, ...HEART, d);
			skull.reach[o] = ball.bare;
			const on = HEART.map((v, c) => v + d[c]! * ball.bare) as unknown as V3;
			skull.field[o] = ball.field + lowerAt(on);
			eared.reach[o] = ball.all;
			const y = mix(LOW, HIGH, k / ROWS);
			const post = hit(tris, 0, y, AXIS, [right, 0, -Math.cos(round)]);
			// Clothes lie on the shoulders; the hull stands a finger off them.
			const cloth = y < 1.475 ? trunk.reach(Math.PI - round, y) + 0.004 * soft(1.475, 1.45, y) : 0;
			low.reach[o] = Math.max(post.all, cloth);
		}
	for (const net of [skull, eared, low]) filled(net, COLS);
	// Hair does not follow every fold: it lies on what stands out, in one bow.
	for (const net of [eared, low]) net.reach = eased(net.reach);
	return { skull, eared, low };
}

/** Points eight millimetres apart round head and shoulders, the right half only. */
const CELL = 0.008;
const [LX, LY, LZ] = [36, 72, 60];
const [Y0, Z0] = [1.3, -0.21];
type Room = { at: Float32Array; ask: (x: number, y: number, z: number) => number };
const roomFor = (ask: Room['ask']): Room => ({
	at: new Float32Array(LX * LY * LZ).fill(Number.NaN),
	ask
});
/** The eight points round a place, and where it lies among them. */
const eight = new Float64Array(8);
const within = { a: 0, b: 0, c: 0 };
/** Each point is worked out when somebody first asks: hair only goes where hair can lie. */
function look(p: V3, { at, ask }: Room): void {
	const u = Math.min(Math.abs(p[0]) / CELL, LX - 1.001);
	const v = Math.min(Math.max((p[1] - Y0) / CELL, 0), LY - 1.001);
	const w = Math.min(Math.max((p[2] - Z0) / CELL, 0), LZ - 1.001);
	const [i, j, k] = [Math.floor(u), Math.floor(v), Math.floor(w)];
	within.a = u - i;
	within.b = v - j;
	within.c = w - k;
	for (let e = 0; e < 8; e++) {
		const [x, y, z] = [i + (e & 1), j + ((e >> 1) & 1), k + (e >> 2)];
		const q = (z * LY + y) * LX + x;
		// Not quite in the middle: there the way out would be neither right nor left.
		if (Number.isNaN(at[q]!)) at[q] = ask(Math.max(x * CELL, 1e-5), Y0 + y * CELL, Z0 + z * CELL);
		eight[e] = at[q]!;
	}
}
/** What a room holds at a place. */
function valueAt(p: V3, room: Room): number {
	look(p, room);
	const { a, b, c } = within;
	const row = (e: number) => eight[e]! + (eight[e + 1]! - eight[e]!) * a;
	const low = row(0) + (row(2) - row(0)) * b;
	return low + (row(4) + (row(6) - row(4)) * b - low) * c;
}
/** How far out a place is and which way out is. */
function lattice(p: V3, room: Room): { d: number; n: V3 } {
	look(p, room);
	const { a, b, c } = within;
	const side = p[0] < 0 ? -1 : 1;
	const [d000, d100, d010, d110] = [eight[0]!, eight[1]!, eight[2]!, eight[3]!];
	const [d001, d101, d011, d111] = [eight[4]!, eight[5]!, eight[6]!, eight[7]!];
	const x00 = d000 + (d100 - d000) * a;
	const x10 = d010 + (d110 - d010) * a;
	const x01 = d001 + (d101 - d001) * a;
	const x11 = d011 + (d111 - d011) * a;
	const y0 = x00 + (x10 - x00) * b;
	const y1 = x01 + (x11 - x01) * b;
	const gx = mix(mix(d100 - d000, d110 - d010, b), mix(d101 - d001, d111 - d011, b), c);
	const gy = mix(x10 - x00, x11 - x01, c);
	const gz = y1 - y0;
	const long = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1;
	const d = (y0 + (y1 - y0) * c) / Math.max(long / CELL, 1);
	return { d, n: [(side * gx) / long, gy / long, gz / long] };
}

const skulls = new WeakMap<PeopleFile, Skull>();
export function skullOf(file: PeopleFile): Skull {
	const kept = skulls.get(file);
	if (kept) return kept;
	const { skull, eared, low } = nets(file);
	const at = (way: V3) =>
		[
			(Math.abs(Math.atan2(way[0], -way[2])) / Math.PI) * COLS,
			(Math.asin(Math.min(Math.max(way[1], -1), 1)) / Math.PI + 0.5) * ROWS
		] as const;
	const depth = (x: number, y: number, z: number, ears: boolean): number => {
		const [dx, dy, dz] = [x - HEART[0], y - HEART[1], z - HEART[2]];
		const far = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
		const [u, v] = at([dx / far, dy / far, dz / far]);
		const ball = far - looked((ears ? eared : skull).reach, u, v);
		if (y > HIGH - 0.01) return ball;
		const round = (Math.abs(Math.atan2(x, AXIS - z)) / Math.PI) * COLS;
		const post =
			Math.hypot(x, z - AXIS) - looked(low.reach, round, ((y - LOW) / (HIGH - LOW)) * ROWS);
		// The nape and all below it is a post, the skull a ball.
		return mix(post, ball, soft(1.575, 1.64, y));
	};
	const bare = roomFor((x, y, z) => depth(x, y, z, false));
	const wide = roomFor((x, y, z) => depth(x, y, z, true));
	const fields = roomFor((x, y, z) => {
		const [dx, dy, dz] = [x - HEART[0], y - HEART[1], z - HEART[2]];
		const far = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
		return looked(skull.field, ...at([dx / far, dy / far, dz / far]));
	});
	const own: Skull = {
		over: (way, off = 0) => {
			const r = looked(skull.reach, ...at(way)) + off;
			return [HEART[0] + way[0] * r, HEART[1] + way[1] * r, HEART[2] + way[2] * r];
		},
		field: (way) => looked(skull.field, ...at(way)),
		above: (p) => valueAt(p, fields),
		outside: (p, ears) => lattice(p, ears ? wide : bare)
	};
	skulls.set(file, own);
	return own;
}
