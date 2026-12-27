// Trousers and shoes. They are what one sees first when looking down.
import { BODY, type Hold, PER_SIDE, right, trunk } from '../bones';
import { Clay } from '../clay';
import { chained, curve, ring, sheet, soft, steps } from './sheet';

const { sin, PI } = Math;
const [hipX, hipY] = BODY.hip;
const KNEE = hipY - BODY.thigh;

/** Height, half width, front, back, and how far the middle lies behind the bone. */
const LEG = curve([
	[0.95, 0.09, 0.092, 0.1, 0.004],
	[0.86, 0.0905, 0.094, 0.1, 0.002],
	[0.7, 0.084, 0.088, 0.086, 0],
	[0.56, 0.0715, 0.075, 0.069, 0],
	[0.5, 0.069, 0.074, 0.066, 0],
	[0.4, 0.068, 0.067, 0.074, 0.004],
	[0.25, 0.0655, 0.064, 0.071, 0.006],
	[0.12, 0.0655, 0.066, 0.068, 0.004],
	[0.04, 0.066, 0.072, 0.066, 0.004]
]);

const legHold = (y: number): Hold =>
	chained(
		-y,
		[
			[trunk('hips'), -2],
			[right('thigh'), -(hipY - 0.02)],
			[right('knee'), -(KNEE + 0.024)],
			[right('shin'), -(KNEE - 0.024)],
			[right('foot'), -0.05]
		],
		0.034
	);

function leg(clay: Clay, fine: number): void {
	const [top, end] = [0.955, 0.042];
	const rows = steps(Math.round(26 * fine)).concat(fine < 0.8 ? [] : [1.004, 1.03]);
	sheet(clay, {
		stuff: 'trousers',
		around: Math.round(24 * fine),
		rows,
		closed: true,
		at(u, v) {
			const s = Math.min(v, 1);
			const y = top - s * (top - end);
			const a = u * PI * 2;
			// Over the shoe the cloth breaks once or twice, behind the knee it lies in folds.
			const over = soft(0.24, 0.05, y);
			const behind = soft(0.12, 0, Math.abs(y - KNEE)) * (0.5 + 0.5 * Math.cos(a));
			const fold =
				v > 1
					? -0.005
					: over * 0.0052 * sin(y * 78 + 1.5 * sin(a + 0.5)) +
						behind * 0.003 * sin(y * 95 + a) +
						0.0022 * sin(a * 3 + y * 7 + 0.4 * sin(y * 19));
			const crotch = 0.012 * soft(0.88, 0.96, y);
			const [x, z] = ring(u, LEG(y, 1) + fold - crotch, LEG(y, 2) + fold, LEG(y, 3) + fold, 2.15);
			// Front higher than back: the hem rests on the instep.
			const slant = -0.014 * (z / 0.07) * soft(0.16, 0.05, y);
			return [hipX + 0.004 + x, y + slant + (v > 1 ? (v - 1) * 0.8 : 0), LEG(y, 4) + z];
		},
		hold: (_u, _v, [, y]) => legHold(y),
		uv: (u, v) => [u * 0.46, v * (top - end)],
		folds: (_u, v) => (v > 1 ? 1 : 0.3 + 0.5 * soft(0.7, 0.95, v))
	});
}

function seat(clay: Clay, fine: number): void {
	const top = 1.04;
	const shape = curve([
		[1.04, 0.156, 0.112, 0.094],
		[0.98, 0.166, 0.112, 0.104],
		[0.92, 0.176, 0.106, 0.116],
		[0.87, 0.172, 0.094, 0.108],
		[0.835, 0.09, 0.05, 0.06],
		[0.82, 0.004, 0.004, 0.004]
	]);
	const low = [right('thigh'), right('thigh') + PER_SIDE] as const;
	sheet(clay, {
		stuff: 'trousers',
		around: Math.round(28 * fine),
		rows: Math.round(9 * fine) + 2,
		closed: true,
		at(u, v) {
			const y = top - v * 0.22;
			const [x, z] = ring(u, shape(y, 1), shape(y, 2), shape(y, 3), 2.3);
			return [x, y, z + 0.002];
		},
		hold(_u, _v, [x, y]) {
			const w = 0.55 * soft(0.95, 0.86, y);
			const r = soft(-0.05, 0.05, x);
			return (
				[
					[trunk('hips'), 1 - w],
					[low[0], w * r],
					[low[1], w * (1 - r)]
				] as const
			).filter(([, k]) => k > 0.003);
		},
		uv: (u, v) => [u * 0.95, v * 0.22]
	});
}

/** From the toe (0) to the heel (1): half width inside and outside, height of the instep. */
const SHOE = curve([
	[0, -0.028, 0.03, 0.03],
	[-0.04, -0.041, 0.042, 0.046],
	[-0.12, -0.046, 0.05, 0.05],
	[-0.25, -0.044, 0.053, 0.056],
	[-0.4, -0.038, 0.05, 0.071],
	[-0.55, -0.034, 0.044, 0.092],
	[-0.68, -0.034, 0.038, 0.108],
	[-0.85, -0.034, 0.034, 0.1],
	[-1, -0.028, 0.028, 0.088]
]);
const [TOE, HEEL] = [-0.206, 0.076];
const SOLE = 0.026;
const footHold = (z: number): Hold => {
	const t = soft(BODY.ball - 0.026, BODY.ball + 0.026, -z);
	return t < 0.004
		? [[right('foot'), 1]]
		: t > 0.996
			? [[right('toes'), 1]]
			: [
					[right('toes'), t],
					[right('foot'), 1 - t]
				];
};
/** The outline is round at both ends. */
const ends = (v: number) => {
	const t = Math.min(v / 0.17, (1 - v) / 0.13, 1);
	return Math.sqrt(Math.max(1 - (1 - t) ** 2, 0));
};
const X = hipX + 0.006;

function shoe(clay: Clay, fine: number): void {
	const place = (u: number, v: number, lift = 0): readonly [number, number, number] => {
		const a = u * PI;
		const e = ends(v);
		const [inner, outer, high] = [SHOE(-v, 1), SHOE(-v, 2), SHOE(-v, 3)];
		const [mid, half] = [(inner + outer) / 2, ((outer - inner) / 2) * e];
		const c = -Math.cos(a);
		const s = sin(a);
		const x = mid * e + Math.sign(c) * Math.abs(c) ** 0.86 * (half + lift);
		const y = SOLE - 0.004 + (high * (0.35 + 0.65 * e) + lift) * s ** (v > 0.3 ? 0.9 : 0.72);
		return [X + x, y, TOE + v * (HEEL - TOE)];
	};
	const rows = [
		0, 0.012, 0.035, 0.07, 0.12, 0.18, 0.25, 0.33, 0.42, 0.52, 0.62, 0.72, 0.82, 0.9, 0.96, 0.99, 1
	];
	sheet(clay, {
		stuff: 'shoe',
		around: Math.round(16 * fine),
		rows: fine < 0.8 ? [0, 0.06, 0.2, 0.45, 0.7, 0.92, 1] : rows,
		at: (u, v) => [...place(u, v)],
		hold: (_u, _v, [, , z]) => footHold(z),
		uv: (u, v) => [u * 0.2, v * 0.28]
	});
	if (fine < 0.8) return;
	sole(clay);
	for (let i = 0; i < 6; i++) {
		// Laces run across the instep, each a flat band that dips into the leather at its ends.
		const v = 0.37 + i * 0.047;
		const wide = 0.24 + i * 0.012;
		sheet(clay, {
			stuff: 'knit',
			around: 8,
			rows: [0, 0.3, 0.7, 1],
			at(u, w) {
				const lift = 0.0032 * Math.min(1, sin(u * PI) * 3) * sin(w * PI * 0.86 + 0.22) - 0.0006;
				const cross = (u - 0.5) * 0.02 * (i % 2 ? 1 : -1);
				return [...place(0.5 + (u - 0.5) * wide * 2, v + cross + (w - 0.5) * 0.026, lift)];
			},
			hold: (_u, _v, [, , z]) => footHold(z),
			uv: (u, w) => [w * 0.007, u * 0.08]
		});
	}
}

function sole(clay: Clay): void {
	sheet(clay, {
		stuff: 'sole',
		around: 44,
		rows: [0, 0.12, 0.45, 0.8, 1],
		closed: true,
		at(u, w) {
			// Once around the outline, a little wider than the shoe above it.
			const t = 0.5 - 0.5 * Math.cos(u * PI * 2);
			const right1 = u < 0.5;
			const e = ends(Math.min(Math.max(t, 0), 1));
			const [inner, outer] = [SHOE(-t, 1), SHOE(-t, 2)];
			const [mid, half] = [(inner + outer) / 2, ((outer - inner) / 2) * e];
			const more = w < 0.06 ? 0.0005 + w * 0.05 : 0.0045 + 0.0012 * sin(w * PI);
			const y = w < 0.06 ? SOLE + 0.0025 - w * 0.01 : (SOLE + 0.002) * (1.06 - w);
			const rise = 0.009 * soft(0.22, 0, t) * (1 - w * 0.2);
			const z = TOE + t * (HEEL - TOE) + (t - 0.5) * 2 * more * (1 - e);
			return [X + mid * e + (right1 ? 1 : -1) * (half + more * e), y + rise, z];
		},
		hold: (_u, _v, [, , z]) => footHold(z),
		uv: (u, w) => [u * 0.7, w * 0.028],
		out: -1
	});
}

function sock(clay: Clay): void {
	sheet(clay, {
		stuff: 'knit',
		around: 14,
		rows: 4,
		closed: true,
		at(u, v) {
			const y = 0.25 - v * 0.17;
			const [x, z] = ring(
				u,
				0.034 + 0.012 * (1 - v),
				0.036 + 0.014 * (1 - v),
				0.04 + 0.016 * (1 - v),
				2
			);
			return [X + x, y, 0.012 + z];
		},
		hold: (_u, _v, [, y]) =>
			chained(
				-y,
				[
					[right('shin'), -2],
					[right('foot'), -BODY.ankle]
				],
				0.03
			),
		uv: (u, v) => [u * 0.24, v * 0.17]
	});
}

export function buildLegs(clay: Clay, fine = 1): void {
	const one = new Clay();
	leg(one, fine);
	shoe(one, fine);
	if (fine > 0.8) sock(one);
	clay.add(one.twin()).add(one);
	seat(clay, fine);
}
