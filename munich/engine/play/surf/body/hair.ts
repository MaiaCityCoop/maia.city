// Hair and what is worn on it. Under all hair lies a cap that follows the skull; on it lie locks,
// flat ribbons that the shader cuts into strands. Long hair falls, wet hair clings.
import type { Mesh } from './grow';
import { cross, HEAD, minus, soft, unit } from './grow';
import { PAINT } from './paint';
import type { V3 } from './skeleton';

/** The skull as an egg in the standing body, a little outside the grown one. */
const SKULL = { at: [0, 1.692, 0.014], r: [0.0775, 0.0865, 0.0985] } as const;
const chance = (n: number, salt: number) => {
	const v = Math.sin(n * 127.1 + salt * 311.7) * 43758.5453;
	return v - Math.floor(v);
};

/** A point over the skull: round 0 looks ahead, a quarter turn right; up 0 is ear height. */
function over(round: number, up: number, off: number): V3 {
	const [c, s] = [Math.cos(up), Math.sin(up)];
	const { at, r } = SKULL;
	return [
		at[0] + Math.sin(round) * c * (r[0] + off),
		at[1] + s * (r[1] + off),
		at[2] - Math.cos(round) * c * (r[2] + off)
	];
}
/** How low hair grows, from the forehead over the temple to the nape. */
const hairline = (round: number): number => {
	const a = Math.abs(round);
	const front = 0.62 + (0.42 - 0.62) * soft(0.2, 0.9, a);
	const side = front + (-0.35 - front) * soft(1.05, 1.35, a);
	return side + (-0.75 - side) * soft(1.75, 2.3, a);
};

export type Hair = {
	/** Metres a lock is long, how far it stands off, how many locks, how curly. */
	long: number;
	off: number;
	locks: number;
	curl: number;
	/** Locks as round ropes. */
	ropes?: boolean;
	/** Tied at the back. */
	tail?: boolean;
	/** Only below this height over the ears: a cap sits on the rest. */
	under?: number;
};
export const HAIR = {
	short: { long: 0.045, off: 0.007, locks: 190, curl: 0.15 },
	crop: { long: 0.022, off: 0.004, locks: 150, curl: 0 },
	mop: { long: 0.1, off: 0.016, locks: 210, curl: 0.5 },
	long: { long: 0.3, off: 0.012, locks: 200, curl: 0.25 },
	tail: { long: 0.26, off: 0.006, locks: 150, curl: 0.15, tail: true },
	ropes: { long: 0.26, off: 0.014, locks: 64, curl: 0.35, ropes: true },
	undercap: { long: 0.04, off: 0.006, locks: 90, curl: 0.2, under: 0.05 }
} satisfies Record<string, Hair>;

/** Where the locks of a crown fall from: down and away from the whorl at the back. */
function lock(h: Hair, n: number, seed: number): V3[] {
	const [a, b, c] = [chance(n, seed), chance(n, seed + 1), chance(n, seed + 2)];
	const round = (a * 2 - 1) * Math.PI;
	const low = hairline(round);
	const top = Math.min(h.under ?? 1.45, 1.45);
	const up = low + (top - low) * Math.sqrt(b);
	const steps = 5;
	const path: V3[] = [];
	const swirl = (c - 0.5) * 0.7 + 0.25;
	let [r, u, y] = [round, up, 0];
	const each = (h.long * (0.65 + 0.6 * c)) / (steps - 1);
	for (let i = 0; i < steps; i++) {
		const t = i / (steps - 1);
		const wave = h.curl * 0.02 * Math.sin(t * 7 + a * 40);
		const p = over(
			r + wave * 3,
			Math.max(u, -0.35),
			h.off * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(t + 0.25, 1)) + 0.5 * b)
		);
		const back = h.tail ? 0 : 0.02 * soft(0, 0.2, y);
		path.push([p[0] + wave, p[1] - y, p[2] + back * Math.cos(r)]);
		const slope = each / 0.088;
		if (h.tail) {
			// Everything runs to one knot at the back.
			const to = r > 0 ? Math.PI : -Math.PI;
			r += (to - r) * 0.3;
			u += (0.25 - u) * 0.3;
		} else if (u > -0.35) {
			u -= slope * (Math.abs(r) < 0.8 && up > 0.6 ? 0.55 : 1);
			// Hair in front parts to both sides, the longer the more; the rest swirls a little.
			const parts = h.long > 0.08 && Math.abs(r) < 1.5 ? 2.8 * Math.sign(r) : swirl;
			r += (parts * slope) / Math.max(Math.cos(u), 0.35);
		} else y += each;
	}
	return path;
}

/** One ribbon lying on the head, seen from both sides; only the nearest models have it. */
function ribbon(m: Mesh, path: readonly V3[], wide: number, seed: number, every: boolean): void {
	const ids: number[] = [];
	path.forEach((p, i) => {
		const d = unit(minus(path[Math.min(i + 1, path.length - 1)]!, path[Math.max(i - 1, 0)]!));
		const out = unit(minus(p, [0, Math.min(p[1], 1.69), 0.012]));
		const side = unit(cross(d, out));
		const t = i / (path.length - 1);
		const w = wide * (0.7 + 0.5 * Math.sin(Math.PI * t) - 0.55 * t * t);
		for (const k of [-1, 1]) {
			const q: V3 = [p[0] + side[0] * w * k, p[1] + side[1] * w * k, p[2] + side[2] * w * k];
			const n = unit([
				out[0] + side[0] * k * 0.35,
				out[1] + side[1] * k * 0.35,
				out[2] + side[2] * k * 0.35
			]);
			ids.push(
				m.put(
					q,
					n,
					HEAD,
					PAINT.strand,
					Math.round(t * 20) + (k > 0 ? 100 : 0) + ((seed % 10) * 2) / 100
				)
			);
		}
	});
	for (let lod = 0; lod < (every ? 2 : 1); lod++)
		for (let i = 0; i + 3 < ids.length; i += 2) {
			const [a, b, c, d] = [ids[i]!, ids[i + 1]!, ids[i + 2]!, ids[i + 3]!];
			m.face(lod, a, c, b);
			m.face(lod, b, c, d);
			m.face(lod, a, b, c);
			m.face(lod, b, d, c);
		}
}

/** A shell over the skull down to a line; hair lies on it, or it is a cap or a knitted hat. */
function shell(
	m: Mesh,
	line: (round: number) => number,
	off: (t: number, round: number) => number,
	paint: number
): void {
	const [rows, sides] = [9, 24];
	let first = -1;
	for (let r = 0; r < rows; r++)
		for (let i = 0; i < sides; i++) {
			const round = ((i / sides) * 2 - 1) * Math.PI;
			const t = r / (rows - 1);
			const up = line(round) + (Math.PI / 2 - line(round)) * t;
			const p = over(round, up, off(t, round));
			const n = unit([
				p[0] / 0.0775 ** 2,
				(p[1] - SKULL.at[1]) / 0.0865 ** 2,
				(p[2] - 0.014) / 0.0985 ** 2
			]);
			const id = m.put(p, n, HEAD, paint, t * 100);
			if (first < 0) first = id;
		}
	m.weave(first, rows, sides);
}

export function hair(m: Mesh, h: Hair, seed: number): void {
	const top = h.under ?? 9;
	shell(
		m,
		(a) => Math.min(hairline(a) + 0.05, top),
		(t) => h.off * 0.3 * soft(0, 0.3, t) - 0.001,
		PAINT.hair
	);
	for (let i = 0; i < h.locks; i++) {
		const path = lock(h, i, seed);
		if (h.ropes)
			m.tube(path.length ? path : [], [0.0055, 0.0065, 0.006, 0.0055, 0.004], {
				hold: HEAD,
				paint: PAINT.hair,
				sides: 4,
				last: 1
			});
		else ribbon(m, path, h.long > 0.15 ? 0.011 : 0.009, i, i % 3 === 0);
	}
	if (h.tail) ponytail(m, seed);
}
function ponytail(m: Mesh, seed: number): void {
	const knot: V3 = [0, 1.71, 0.115];
	m.tube(
		[
			[0, 1.708, 0.103],
			[0, 1.712, 0.122]
		],
		[0.017, 0.016],
		{ hold: HEAD, paint: PAINT.dark, sides: 8 }
	);
	for (let i = 0; i < 44; i++) {
		const [a, b, c] = [chance(i, seed + 7), chance(i, seed + 8), chance(i, seed + 9)];
		const path = Array.from({ length: 6 }, (_, k): V3 => {
			const t = k / 5;
			const wide = 0.012 + 0.022 * Math.sin(Math.PI * Math.min(t * 0.8 + 0.1, 1));
			const way = a * Math.PI * 2;
			return [
				...[
					knot[0] + Math.cos(way) * wide * b,
					knot[1] + 0.015 * Math.sin(t * 3.1) - t * t * (0.2 + 0.05 * c)
				],
				knot[2] + 0.035 * Math.sin(t * 2) + Math.sin(way) * wide * b * 0.6
			] as unknown as V3;
		});
		ribbon(m, path, 0.009, i, i % 3 === 0);
	}
}

const bow = (t: number) => Math.sin(Math.PI * Math.min(Math.max(t, 0), 1) ** 0.6);
/** A cap: crown, button, visor. `back` turns the visor to the nape. */
export function cap(m: Mesh, back = false): void {
	const turn = back ? Math.PI : 0;
	// Worn the other way round it is pulled down to the nape. The panel over the visor stands up.
	const line = (a: number) =>
		back ? 0.12 - 0.28 * Math.cos(a - turn) + 0.02 : 0.24 + 0.1 * Math.cos(a);
	const stiff = (a: number) => soft(0.1, 0.8, Math.cos(a - turn));
	shell(
		m,
		line,
		(t, a) => 0.012 + 0.012 * Math.sin(Math.PI * Math.min(t * 1.25, 1)) + 0.02 * stiff(a) * bow(t),
		PAINT.cap
	);
	const steep = back ? 0.85 : 0.22;
	const rows = [0, 0.35, 0.7, 1];
	const n = 9;
	const grid = rows.map((t) =>
		Array.from({ length: n }, (_, i): V3 => {
			const a = ((i / (n - 1)) * 2 - 1) * 1.02;
			const p = over(a + turn, line(turn), 0.012);
			const long = 0.078 * Math.cos(a * 0.95) * t;
			const s = back ? 1 : -1;
			return [
				p[0] * (1 + 0.1 * t),
				p[1] - long * steep - 0.016 * (a * a) * (0.4 + t),
				p[2] + s * long * (back ? 0.62 : 1)
			];
		})
	);
	for (const up of [1, -1]) {
		const ids = grid.map((row) =>
			row.map((p) => m.put([p[0], p[1] + up * 0.0015, p[2]], [0, up, 0], HEAD, PAINT.cap, -100))
		);
		for (let r = 0; r + 1 < rows.length; r++)
			for (let i = 0; i + 1 < n; i++) {
				const [a, b, c, d] = [ids[r]![i]!, ids[r]![i + 1]!, ids[r + 1]![i]!, ids[r + 1]![i + 1]!];
				for (const lod of [0, 1]) {
					const over_ = up > 0 === back;
					m.face(lod, a, over_ ? c : b, over_ ? b : c);
					m.face(lod, b, over_ ? c : d, over_ ? d : c);
				}
			}
	}
}
/** A knitted hat with a turned-up rim. */
export function beanie(m: Mesh): void {
	shell(
		m,
		(a) => 0.02 + 0.3 * soft(1.6, 0.5, Math.abs(a)),
		(t) => 0.011 + 0.006 * (1 - soft(0.18, 0.24, t)) + 0.014 * t * t,
		PAINT.cap
	);
}
/** Glasses on the nose, or pushed up into the hair. */
export function glasses(m: Mesh, up: boolean): void {
	const [y, z, lean] = up ? [1.752, -0.068, 0.9] : [1.667, -0.0985, 0.06];
	for (const s of [-1, 1]) {
		const lens = Array.from({ length: 10 }, (_, i): V3 => {
			const a = (i / 10) * Math.PI * 2;
			const [u, v] = [Math.cos(a) * 0.024, Math.sin(a) * 0.02];
			return [
				s * 0.033 + u,
				y + v * Math.cos(lean),
				z + v * Math.sin(lean) + Math.abs(u + s * 0.033) * 0.18
			];
		});
		m.sheet(lens, HEAD, PAINT.lens, 1);
		m.tube([...lens, lens[0]!], [0.0016], { hold: HEAD, paint: PAINT.dark, sides: 4 });
		const ear: V3 = up ? [s * 0.079, 1.7, 0.005] : [s * 0.077, 1.672, 0.01];
		m.tube(
			[[s * 0.057, y + 0.006, z + 0.012], [s * 0.074, y - (up ? 0.02 : 0), z + 0.045], ear],
			[0.0018],
			{ hold: HEAD, paint: PAINT.dark, sides: 4 }
		);
	}
	m.tube(
		[
			[-0.01, y + 0.003, z],
			[0, y + 0.007, z - 0.003],
			[0.01, y + 0.003, z]
		],
		[0.0016],
		{ hold: HEAD, paint: PAINT.dark, sides: 4 }
	);
}
