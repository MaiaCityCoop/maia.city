// A pedal boat for hire: one moulded shell of coloured plastic on a hull of a second colour, a
// round housing for the wheel between the two who pedal, a ridge to lean on, a low bench behind it
// that looks back, a black strip and soft bumpers all around.
//
// Built after photographs of the row at the Kleinhesseloher See (one plain colour each, housing in
// the middle) and of the same make close by elsewhere. Its size, 3.6 by 1.6 m, is assumed.
import { ring } from './fitout';
import { add, Shape, smooth, type V3 } from './shape';

export const LENGTH = 3.6;
export const HALF = 0.8;
export const END = LENGTH / 2;
export const RIM = 0.36;
const BOTTOM = -0.14;
/** The wheel's axle and the radius of its housing; the cranks turn on an axle of their own. */
export const AXLE = { y: 0.42, z: 0.42, radius: 0.43, half: 0.2 } as const;
export const CRANK = { y: 0.3, z: 0.2, arm: 0.13, pedals: [0.31, 0.49] } as const;
/** Where people sit: hips over the seat, and the bench that looks back. */
export const SEATS = {
	front: { x: 0.42, y: 0.335, z: -0.42 },
	back: { x: 0.36, y: 0.28, z: -1.04 }
} as const;
export const TILLER = { y: 0.4, z: -0.12 } as const;

/** Half the width of the shell at a place of its length: a long board with round corners. */
export const wideAt = (z: number): number => {
	const k = Math.abs(z) / END;
	return HALF * Math.max(1 - k ** 7, 0) ** 0.42 * (1 - 0.05 * k * k);
};
/** 1 inside a box with soft walls, 0 outside. */
const within = (v: number, a: number, b: number, soft: number) =>
	smooth(a - soft, a + soft, v) * (1 - smooth(b - soft, b + soft, v));

/** The top of the shell over the calm water. */
export function deckAt(x: number, z: number): number {
	const ax = Math.abs(x);
	const wide = wideAt(z);
	const tub = (from: number, to: number, side: number, floor: number, soft = 0.035) =>
		(RIM - floor) * within(z, from, to, soft) * (1 - smooth(side - soft, side + soft, ax));
	let y = RIM + 0.018 * (1 - (ax / Math.max(wide, 0.1)) ** 2);
	// An open tub in the bow, wells for the feet beside the housing, a flat place at the stern.
	y -= tub(0.98, 1.55, Math.min(wide - 0.12, 0.62), 0.15);
	y -= tub(-0.17, 0.92, 0.64, 0.06) * smooth(0.19, 0.25, ax);
	y -= tub(-1.62, -0.92, Math.min(wide - 0.1, 0.64), 0.27);
	// Two seats with a hollow each, and the ridge behind them, lower in the middle and at the sides.
	const seat = within(z, -0.56, -0.2, 0.05) * within(ax, 0.2, 0.66, 0.05);
	y -= 0.045 * seat;
	const back = Math.exp(-(((z + 0.78) / 0.125) ** 4));
	const hump = 0.4 * (1 - smooth(0.5, 0.79, ax)) * (0.86 + 0.14 * within(ax, 0.2, 0.62, 0.12));
	return y + back * hump;
}

const lines = (marks: readonly number[], widest: number): number[] => {
	const sorted = [...new Set(marks)].sort((a, b) => a - b);
	const out: number[] = [sorted[0]!];
	for (const m of sorted.slice(1)) {
		const from = out.at(-1)!;
		const n = Math.max(Math.ceil((m - from) / widest), 1);
		for (let i = 1; i <= n; i++) out.push(from + ((m - from) * i) / n);
	}
	return out;
};
const around = (at: number, soft: number) => [at - soft, at, at + soft];

function deck(s: Shape, fine: boolean): void {
	const walls = [0.98, 1.55, -0.17, 0.92, -1.62, -0.92, -0.56, -0.2];
	const soft = 0.045;
	const zs = lines(
		fine
			? [
					...walls.flatMap((w) => around(w, soft)),
					-0.92,
					-0.85,
					-0.78,
					-0.71,
					-0.64,
					-END + 0.01,
					END - 0.01,
					-1.74,
					1.74
				]
			: [
					-END + 0.01,
					-1.65,
					-1.57,
					-0.97,
					-0.88,
					-0.78,
					-0.68,
					-0.58,
					-0.2,
					-0.12,
					0.87,
					0.95,
					1.03,
					1.5,
					1.6,
					END - 0.01
				],
		fine ? 0.09 : 1
	);
	const xs = lines(
		fine
			? [0, 0.17, 0.22, 0.27, ...around(0.64, soft), 0.52, 0.74, 0.8]
			: [0, 0.19, 0.26, 0.58, 0.7, 0.8],
		fine ? 0.08 : 1
	).map((x) => x / HALF);
	const rows = xs.map((k) =>
		zs.map((z): V3 => {
			const x = k * wideAt(z);
			return [x, deckAt(x, z), z];
		})
	);
	// Rows run from the middle to the left, seen from above.
	s.of('mould').skin(rows.reverse());
}

function hull(s: Shape, fine: boolean): void {
	const n = fine ? 36 : 14;
	const zs = Array.from({ length: n + 1 }, (_, i) => -Math.cos((i / n) * Math.PI) * (END - 0.01));
	// Both ends run on to the middle line, or one could look into the hull there.
	const line = (y: number, out: number, tuck: number): V3[] => {
		const side = zs.map((z): V3 => [wideAt(z) * out, y, z * tuck]);
		return [[0, y, zs[0]! * tuck], ...side, [0, y, zs.at(-1)! * tuck]];
	};
	s.of('second').skin([
		line(BOTTOM, 0, 0.8),
		line(BOTTOM, 0.66, 0.84),
		line(BOTTOM + 0.05, 0.84, 0.88),
		line(0.06, 0.92, 0.93),
		line(0.25, 0.985, 0.985)
	]);
	s.of('mould').skin([
		line(0.3, 1.015, 1.004),
		line(RIM - 0.02, 1.012, 1.004),
		line(RIM + 0.002, 1, 1)
	]);
	s.of('rubber').skin([
		line(0.25, 0.985, 0.985),
		line(0.252, 1.03, 1.008),
		line(0.3, 1.03, 1.008),
		line(0.302, 1.012, 1.003)
	]);
	// Soft bumpers around bow and stern, and the lip that closes the shell down to them.
	for (const end of [1, -1]) {
		const [wide, z] = [wideAt(END - 0.01), end * (END - 0.01)];
		const lip = (y: number | null, out: number): V3[] =>
			[0, 0.5, 1].map((k) => [k * wide, y ?? deckAt(k * wide, z), z + end * out]);
		s.of('mould').skin([lip(0.285, 0.045), lip(null, 0)], end > 0);
		const path: V3[] = [];
		for (let i = 0; i <= (fine ? 12 : 5); i++) {
			const z = end * (END - 0.58 * (i / (fine ? 12 : 5)) ** 2);
			path.push([Math.max(wideAt(z) + 0.028, 0), 0.285, z + end * 0.03]);
		}
		s.of('mould').tube(end > 0 ? path : path.reverse(), fine ? 0.068 : 0.07, fine ? 10 : 5);
	}
}

/** The round housing with its console, drawn as one loft over the arc of the wheel. */
function housing(s: Shape, fine: boolean): void {
	const { y, z, radius, half } = AXLE;
	const n = fine ? 26 : 9;
	const foot = 0.2;
	const arc: [number, number][] = [[z + radius + 0.02, foot]];
	for (let i = 0; i <= n; i++) {
		const a = (i / n) * (Math.PI + 0.35) - 0.1;
		arc.push([z + Math.cos(a) * radius, y + Math.sin(a) * radius]);
	}
	// It runs out into a low console between the seats, which holds the grips and the tiller.
	arc.push([z - radius - 0.07, y - 0.07], [-0.3, y - 0.04], [-0.33, 0.3]);
	const middle: [number, number] = [0.3, 0.3];
	const shell = (x: number, inset: number): V3[] =>
		arc.map(([pz, py]) => {
			const d = Math.hypot(pz - middle[0], py - middle[1]) || 1;
			return [x, py - ((py - middle[1]) / d) * inset, pz - ((pz - middle[0]) / d) * inset];
		});
	const bevel = fine
		? [
				shell(half - 0.05, 0),
				shell(half - 0.02, 0.008),
				shell(half - 0.003, 0.028),
				shell(half, 0.055)
			]
		: [shell(half - 0.03, 0), shell(half, 0.04)];
	s.of('mould').skin([shell(0, 0), ...bevel].reverse(), true);
	// The flat side with the boat's number.
	const side = shell(half, 0.055);
	s.of('arch');
	for (let i = 0; i + 1 < side.length; i++)
		s.tri([half, middle[1], middle[0]], side[i + 1]!, side[i]!);
	if (!fine) return;
	const hub = Array.from({ length: 21 }, (_, i): V3 => {
		const a = (i / 20) * Math.PI * 2;
		return [half + 0.012, CRANK.y + Math.sin(a) * 0.075, CRANK.z + Math.cos(a) * 0.075];
	});
	s.of('rubber');
	for (let i = 0; i < 20; i++) s.tri([half + 0.016, CRANK.y, CRANK.z], hub[i + 1]!, hub[i]!);
	s.skin([hub, hub.map((p): V3 => [half - 0.002, p[1], p[2]])]);
	// Black grips to hold on to, one each side of the console.
	const gx = 0.115;
	s.tube(
		[
			[gx, y - 0.05, -0.28],
			[gx, y + 0.02, -0.26],
			[gx, y + 0.045, -0.2],
			[gx, y + 0.045, -0.12],
			[gx, y + 0.02, -0.06],
			[gx, y - 0.04, -0.05]
		],
		0.014,
		7
	);
}

/** Two pedals for each of the two who sit in front, all on one bent bar; it turns about its own
 * middle, x across the boat. */
export function cranks(): Shape {
	const s = new Shape();
	const [near, far] = CRANK.pedals;
	const r = CRANK.arm;
	for (const side of [1, -1]) {
		const path: V3[] = [
			[AXLE.half, 0, 0],
			[near - 0.065, 0, 0],
			[near - 0.055, r, 0],
			[near + 0.055, r, 0],
			[far - 0.055, -r, 0],
			[far + 0.055, -r, 0]
		];
		s.of('iron').tube(
			path.map(([x, y, z]): V3 => [side * x, side * y, z]),
			0.011,
			7
		);
		for (const [x, y] of [
			[near, r],
			[far, -r]
		] as const)
			s.of('rubber').board(
				[side * x, side * y, 0],
				[0.048, 0, 0],
				[0, 0, 0.045],
				[0, 0.017, 0],
				0.006
			);
	}
	return s;
}

/** The lever for the rudder; it swings about its foot. */
export function tiller(): Shape {
	const s = new Shape();
	s.of('iron').tube(
		[
			[0, -0.05, 0],
			[0, 0.02, 0],
			[0, 0.17, -0.24]
		],
		0.009,
		7
	);
	s.of('rubber').tube(
		[
			[0, 0.158, -0.222],
			[0, 0.17, -0.24],
			[0, 0.188, -0.268],
			[0, 0.194, -0.277]
		],
		[0.015, 0.021, 0.021, 0.012],
		8
	);
	s.tube(
		[
			[0, -0.06, 0],
			[0, 0, 0],
			[0, 0.03, -0.02]
		],
		[0.035, 0.028, 0.014],
		9
	);
	return s;
}

function fittings(s: Shape): void {
	const x = 0.71;
	s.of('iron').tube(
		[
			[x, 0.43, -1.5],
			[x, 0.43, -1.0]
		],
		0.0085,
		7
	);
	for (const z of [-1.5, -1.25, -1.0])
		s.of('rubber').board([x, 0.4, z], [0, 0, 0.022], [0.02, 0, 0], [0, 0.042, 0], 0.008);
}

function middle(s: Shape): void {
	const top = deckAt(0, -0.78);
	s.of('rubber').tube(
		[
			[0, top - 0.02, -0.72],
			[0, top + 0.055, -0.74],
			[0, top + 0.07, -0.78],
			[0, top + 0.055, -0.82],
			[0, top - 0.02, -0.84]
		],
		0.013,
		7
	);
	for (const z of [1.66, -1.7]) {
		s.of('iron').tube(
			[
				[0, 0.34, z],
				[0, 0.41, z]
			],
			0.008,
			6
		);
		ring(s, [0, 0.43, z], 0.022, 0.0055, [1, 0, 0]);
	}
	// Drain plugs, where the rain runs out.
	s.of('dark').board([0, deckAt(0, 1.2) + 0.002, 1.25], [0, 0, 0.02], [0.02, 0, 0], [0, 0.002, 0]);
}

export function pedalboat(fine: boolean): Shape {
	const s = new Shape();
	s.light = ([x, y, z]) => {
		const wide = wideAt(z);
		if (Math.abs(x) > wide - 0.04 || y > RIM - 0.005) return y < 0.24 ? 0.8 : 1;
		// Narrow wells see less of the sky than the wide tub.
		const well = z > -0.2 && z < 0.95 ? 0.75 : 0.5;
		return 1 - well * smooth(0, 0.3, RIM - y);
	};
	deck(s, fine);
	hull(s, fine);
	housing(s, fine);
	if (fine) fittings(s);
	s.mirror();
	if (fine) middle(s);
	return s;
}

/** Where the painter is made fast. */
export const RING: V3 = add([0, 0.43, 1.66], [0, 0, 0]);
