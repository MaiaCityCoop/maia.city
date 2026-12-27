// The upper garment: two sleeves and a trunk that hangs from the shoulders, shirt, jacket or coat
// from the same few lines. Folds lie where cloth is pushed together: at the elbow, over the cuff,
// at the waist and in long soft waves at the hem.
import { BODY, type Hold, right, trunk } from '../bones';
import { Clay } from '../clay';
import { onSheet } from '../hand/sheets';
import type { V3 } from '../hand/measure';
import type { Outfit } from './outfit';
import { chained, curve, ring, sheet, soft, steps } from './sheet';

/** Height, half width, front, back and middle of a trunk without clothes. */
const TRUNK = curve([
	[1.5, 0.068, 0.056, 0.05, 0.018],
	[1.482, 0.095, 0.064, 0.066, 0.018],
	[1.46, 0.135, 0.076, 0.08, 0.016],
	[1.43, 0.163, 0.092, 0.092, 0.012],
	[1.36, 0.168, 0.112, 0.1, 0.008],
	[1.29, 0.165, 0.12, 0.1, 0.004],
	[1.18, 0.152, 0.108, 0.088, 0],
	[1.06, 0.147, 0.106, 0.082, 0],
	[0.98, 0.16, 0.108, 0.096, 0.002],
	[0.92, 0.172, 0.104, 0.112, 0.004],
	[0.8, 0.178, 0.104, 0.11, 0.004],
	[0.55, 0.186, 0.12, 0.122, 0.004]
]);
/** Height, half width across and along the way one walks, of a bare arm. */
export const ARM = curve([
	[1.5, 0.045, 0.05],
	[1.4, 0.047, 0.056],
	[1.3, 0.0445, 0.052],
	[1.2, 0.043, 0.047],
	[1.157, 0.0405, 0.0445],
	[1.11, 0.042, 0.0455],
	[1.03, 0.036, 0.041],
	[0.95, 0.0255, 0.0325],
	[0.915, 0.0205, 0.0288],
	[0.86, 0.0188, 0.0285]
]);

const { sin, PI } = Math;
/** Soft waves that never repeat to the eye. */
const waves = (a: number, b: number) =>
	sin(a * 1.7 + 2.1 * sin(b * 0.7 + 1.3)) * 0.5 +
	sin(a * 3.1 - b * 1.9 + 0.6) * 0.3 +
	sin(b * 4.3 + a) * 0.2;

/** From beside the neck over the shoulder and down the arm. */
const [P0, P1, P2, P3] = [
	[0.085, 1.42],
	[0.165, 1.436],
	[0.188, 1.41],
	[0.188, 1.33]
] as const;
const BEND = 0.16;
function path(s: number): { x: number; y: number; tx: number; ty: number } {
	if (s >= BEND) return { x: P3[0], y: P3[1] - (s - BEND), tx: 0, ty: -1 };
	const t = Math.max(s / BEND, 0);
	const q = 1 - t;
	const at = (k: 0 | 1) =>
		q * q * q * P0[k] + 3 * q * q * t * P1[k] + 3 * q * t * t * P2[k] + t * t * t * P3[k];
	const way = (k: 0 | 1) =>
		3 * q * q * (P1[k] - P0[k]) + 6 * q * t * (P2[k] - P1[k]) + 3 * t * t * (P3[k] - P2[k]);
	const [tx, ty] = [way(0), way(1)];
	const l = Math.hypot(tx, ty);
	return { x: at(0), y: at(1), tx: tx / l, ty: ty / l };
}

const [, shoulderY, shoulderZ] = BODY.shoulder;
const elbow = BODY.upper;
/** Which bones move a sleeve or an arm, by the height of the hanging arm. */
export function armHold(y: number, x = 0.2): Hold {
	const down = shoulderY - y;
	const up = soft(0.1, 0.178, x) * soft(-0.02, 0.045, down + (x - 0.1) * 0.5);
	const list = chained(
		down,
		[
			[right('upper'), 0],
			[right('elbow'), elbow - 0.022],
			[right('fore'), elbow + 0.022],
			[right('twist'), elbow + BODY.fore * 0.62]
		],
		0.03
	);
	if (up > 0.995) return list;
	return [...list.slice(0, 2).map(([b, w]) => [b, w * up] as const), [right('collar'), 1 - up]];
}

/** Where the sleeve ends, as a height of the hanging arm. */
export const cuffOf = (o: Outfit): number => shoulderY - o.sleeve;

function sleeve(clay: Clay, o: Outfit, fine: number): void {
	const long = P3[1] - cuffOf(o) + BEND;
	const short = o.sleeve < 0.4;
	const ease = short ? 0.011 : 0.009;
	const crumple = o.cloth === 'wool' ? 0.7 : 1;
	const n = Math.round((short ? 12 : 26) * fine);
	const rows = steps(n).concat(fine < 0.8 ? [] : [1.004, 1.03]);
	sheet(clay, {
		stuff: 'coat',
		around: Math.round(26 * fine),
		rows,
		closed: true,
		at(u, v) {
			const s = Math.min(v, 1) * long;
			const { x, y, tx, ty } = path(s);
			const inside = v > 1 ? o.thick * 0.8 + ease * 0.3 : 0;
			const near = soft(0.17, 0.02, long - s);
			// The cloth gathers above the cuff and inside the elbow.
			const bunch = short ? 0 : near * 0.0042 + 0.0034 * soft(0.16, 0, Math.abs(y - 1.15));
			const a = u * PI * 2;
			const fold = v > 1 ? 0 : bunch * waves(s * 62 + sin(a + 0.8) * 1.6, a) * crumple;
			const loose = 0.0018 * waves(s * 16, a * 2 + 4) * (v > 1 ? 0 : 1);
			const r = o.thick + ease * (short ? soft(0, 0.2, s) * 1.35 : 1) + fold + loose - inside;
			const flare = short ? 0 : near * 0.004;
			// It begins small, under the shoulder of the trunk.
			const cap = 0.5 + 0.5 * soft(0, 0.1, s);
			const [w, d] = [(ARM(y, 1) + r + flare) * cap, (ARM(y, 2) + r + flare) * cap];
			const [px, pz] = ring(u, w, d, d);
			const up = v > 1 ? (v - 1) * 0.9 : 0;
			return [x - ty * px, y + tx * px + up, shoulderZ + pz];
		},
		hold: (_u, _v, [x, y]) => armHold(y, x),
		uv: (u, v) => [u * 0.34, v * long],
		folds: (_u, v) => (v > 1 ? 1 : short ? 0.35 : 0.4 + 0.5 * soft(0.75, 1, v))
	});
}

/** The bones of whatever hangs around hips and trunk. */
export function trunkHold(x: number, y: number): Hold {
	const low = soft(0.95, 0.8, y) * 0.92;
	const list = chained(
		-y,
		[
			[trunk('hips'), -2],
			[trunk('belly'), -(BODY.chest - 0.09)],
			[trunk('chest'), -(BODY.chest + 0.1)]
		].reverse() as [number, number][],
		0.07
	);
	if (low < 0.01) return list;
	const r = soft(-0.07, 0.07, x);
	const { r: thighR, l: thighL } = THIGH;
	return [
		[trunk('hips'), 1 - low] as const,
		[thighR, low * r] as const,
		[thighL, low * (1 - r)] as const
	].filter(([, w]) => w > 0.003);
}
const THIGH = { r: right('thigh'), l: right('thigh') + 40 };

function body(clay: Clay, o: Outfit, fine: number): void {
	const top = 1.5 + (o.cloth === 'jersey' ? -0.012 : 0);
	const long = top - o.hem;
	const ease = o.cloth === 'jersey' ? 0.012 : 0.02;
	const rows = steps(Math.round((long > 0.75 ? 30 : 24) * fine)).concat(
		fine < 0.8 ? [] : [1.003, 1.03]
	);
	sheet(clay, {
		stuff: 'coat',
		around: Math.round(44 * fine),
		rows,
		closed: true,
		at(u, v) {
			const y = top - Math.min(v, 1) * long;
			const a = u * PI * 2;
			const drop = soft(1.35, 0.95, y);
			// It hangs from chest and shoulder blades, so it stands off the waist.
			const hang = ease * (0.5 + drop) + 0.012 * soft(1.25, 1.1, y) * soft(0.95, 1.08, y);
			const sag =
				waves(a * 2.5, y * 9) * 0.0055 * drop +
				waves(y * 34, a * 1.5) * 0.004 * soft(0.2, 0, Math.abs(y - 1.03));
			const r = o.thick + hang + (v > 1 ? -o.thick * 0.9 - 0.004 : sag);
			const [x, z] = ring(u, TRUNK(y, 1) + r, TRUNK(y, 2) + r, TRUNK(y, 3) + r, 2.45);
			return [x, y + (v > 1 ? (v - 1) * 0.9 : 0), TRUNK(y, 4) + z];
		},
		hold: (_u, _v, [x, y]) => trunkHold(x, y),
		uv: (u, v) => [(u - 0.5) * 1.1, v * long],
		folds: (_u, v) => 0.35 + 0.35 * soft(0.5, 0.9, v)
	});
}

/** A strip down the middle of the front: the teeth of a zip, or the edge of a coat with buttons. */
function front(clay: Clay, o: Outfit): void {
	if (o.cloth === 'jersey') return;
	const wool = o.cloth === 'wool';
	const r = o.thick + 0.02;
	const wide = wool ? 0.03 : 0.0045;
	const on = (y: number) => TRUNK(y, 4) - TRUNK(y, 2) - r - 0.02 * soft(1.35, 0.95, y) - 0.0125;
	const surface = (x: number, y: number): V3 => [
		x,
		y,
		on(y) + (0.0125 - 0.012 * soft(1.25, 1.1, y) * soft(0.95, 1.08, y)) + 0.9 * x * x
	];
	sheet(clay, {
		stuff: wool ? 'coat' : 'metal',
		around: 4,
		rows: 24,
		out: -1,
		at(u, v) {
			const x = (u - 0.5) * 2 * wide;
			const y = 1.47 - v * (1.47 - o.hem - 0.006);
			const [px, py, pz] = surface(x, y);
			const edge = Math.abs(u - 0.5) > 0.4 ? 0.006 : 0;
			return [px, py, pz - 0.0045 + edge];
		},
		hold: (_u, _v, [x, y]) => trunkHold(x, y),
		uv: (u, v) => [u * wide * 2, v * 0.62]
	});
	if (!wool) return;
	for (let i = 0; i < 5; i++) button(clay, surface(0.012, 1.36 - i * 0.125));
}

function button(clay: Clay, [x, y, z]: V3): void {
	sheet(clay, {
		stuff: 'hair',
		around: 10,
		rows: [0, 0.75, 1, 1.3],
		closed: true,
		at(u, v) {
			const r = Math.max(Math.min(v, 1), 0.001) * 0.0125;
			const a = u * PI * 2;
			return [x + r * sin(a), y + r * Math.cos(a), z - 0.0085 + Math.max(v - 0.75, 0) * 0.006];
		},
		hold: (_u, _v, [px, py]) => trunkHold(px, py),
		uv: (u, v) => [u * 0.02, v * 0.01]
	});
}

function collar(clay: Clay, o: Outfit, fine: number): void {
	const tall = o.cloth === 'jersey' ? 0.016 : 0.055;
	sheet(clay, {
		stuff: 'coat',
		around: Math.round(28 * fine),
		rows: [0, 0.5, 1, 1.3, 2],
		closed: true,
		at(u, v) {
			const up = v < 1 ? v : 1 - (v - 1) * 0.9;
			const lean = 0.006 * up;
			const r = (v > 1 ? 0 : 0.0045) + lean;
			const [x, z] = ring(u, 0.07 + r, 0.064 + r, 0.056 + r, 2.1);
			const dip = 0.02 * soft(0.2, 0.5, 0.5 - Math.abs(u - 0.5));
			return [x, 1.478 + up * tall - dip, 0.02 + z];
		},
		hold: () => [[trunk('chest'), 1]],
		uv: (u, v) => [u * 0.42, v * tall],
		folds: () => 0.2
	});
}

/** The hollow at the throat, for whoever looks straight down past the collar. */
function throat(clay: Clay, plain: readonly [number, number]): void {
	sheet(clay, {
		stuff: 'skin',
		around: 16,
		rows: [0.02, 0.45, 0.8, 1],
		closed: true,
		at(u, v) {
			const [x, z] = ring(u, 0.074 * v, 0.069 * v, 0.06 * v, 2.1);
			return [
				x,
				1.49 - 0.022 * v * v - 0.02 * soft(0.2, 0.5, 0.5 - Math.abs(u - 0.5)) * v,
				0.02 + z
			];
		},
		hold: () => [[trunk('chest'), 1]],
		uv: () => plain,
		folds: () => 0.04
	});
}

/** `fine` 1 for one's own eyes, below for a shadow or a mirror image. */
export function buildCoat(clay: Clay, o: Outfit, fine = 1): void {
	const one = new Clay();
	sleeve(one, o, fine);
	clay.add(one.twin()).add(one);
	body(clay, o, fine);
	if (fine < 0.8) return;
	collar(clay, o, fine);
	throat(clay, onSheet('arm', 0.25, 0.5));
	front(clay, o);
}
