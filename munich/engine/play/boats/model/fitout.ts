// What is built into a rowing boat once its hull is planked: benches, the backrest, floorboards
// with the water that has collected under them, iron rowlocks, a coil of rope.
import { BOW, halfAt, sheerAt, skinAt, STERN } from './lines';
import { add, cross, type Shape, unit, type V3 } from './shape';

/** Benches: middle along the boat, height of their top, half their depth. */
export const BENCH = { rower: [-0.12, 0.15, 0.125], bow: [0.98, 0.17, 0.12] } as const;
export const STERN_SEAT = { from: -2.05, to: -1.32, top: 0.13 } as const;
/** The rowlocks: how far behind the rower's bench, and their height. */
export const LOCK = { z: -0.47, y: 0.44 } as const;
export const lockX = (): number => halfAt((LOCK.z - STERN) / (BOW - STERN)) + 0.03;
const FLOOR = -0.085;

export const widthAt = (z: number, y: number): number => {
	const u = (z - STERN) / (BOW - STERN);
	let t = 0;
	while (t < 1 && skinAt(u, t)[1] < y) t += 0.01;
	return skinAt(u, t)[0] - 0.02;
};

export function ring(s: Shape, at: V3, r: number, thick: number, axis: V3, sides = 14): void {
	const side = unit(cross(axis, Math.abs(axis[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
	const up = cross(axis, side);
	const path = Array.from({ length: sides + 1 }, (_, i): V3 => {
		const a = (i / sides) * Math.PI * 2;
		return add(add(at, side, Math.cos(a) * r), up, Math.sin(a) * r);
	});
	s.tube(path, thick, 6, false);
}

/** Benches with their knees, the stern seat with its backrest, and the stretcher for the feet. */
export function benches(s: Shape, fine: boolean): void {
	const round = fine ? 0.007 : 0;
	for (const [z, y, half] of [BENCH.rower, BENCH.bow]) {
		const w = Math.min(widthAt(z - half, y - 0.026), widthAt(z + half, y - 0.026));
		// Two boards with a gap of a finger.
		for (const k of [-1, 1])
			s.of('seat').board(
				[0, y - 0.013, z + k * half * 0.51],
				[w, 0, 0],
				[0, 0, half * 0.48],
				[0, 0.013, 0],
				round
			);
		if (!fine) continue;
		s.of('inside').board([0, y - 0.05, z], [w * 0.98, 0, 0], [0, 0, 0.018], [0, 0.024, 0]);
		s.board(
			[0, (y + FLOOR) / 2 - 0.03, z],
			[0, 0, 0.03],
			[0.02, 0, 0],
			[0, (y - FLOOR) / 2 - 0.03, 0]
		);
		for (const x of [1, -1])
			s.of('rail').board(
				[x * (w - 0.04), y + 0.09, z],
				[0, 0.085, 0],
				[0.018, 0, 0],
				[0, 0, 0.012],
				0.004
			);
	}
	const { from, to, top } = STERN_SEAT;
	const n = 4;
	for (let i = 0; i < n; i++) {
		const z = from + ((i + 0.5) / n) * (to - from);
		const w = widthAt(z, top - 0.02);
		s.of('seat').board(
			[0, top - 0.012, z],
			[w, 0, 0],
			[0, 0, (to - from) / n / 2 - 0.004],
			[0, 0.012, 0],
			round
		);
	}
	s.of('inside').board(
		[0, top - 0.09, to - 0.03],
		[widthAt(to, top - 0.155), 0, 0],
		[0, 0, 0.012],
		[0, 0.065, 0]
	);
	backrest(s, round);
	if (!fine) return;
	const foot = -0.98;
	s.of('floor').board(
		[0, FLOOR + 0.07, foot],
		[widthAt(foot, FLOOR + 0.06) * 0.9, 0, 0],
		[0, 0.05, -0.022],
		[0, 0.005, 0.012],
		0.004
	);
}

/** A slightly curved board that stands higher than the gunwale, as the photographs show it. */
function backrest(s: Shape, round: number): void {
	const [z, low, high] = [-1.93, 0.36, 0.55];
	const half = halfAt((z - STERN) / (BOW - STERN)) - 0.03;
	const row = (y: number, dz: number): V3[] =>
		[-1, -0.66, -0.33, 0, 0.33, 0.66, 1].map((k) => [
			k * half,
			y - (y > 0.45 ? 0.045 * k * k : 0),
			z - (y - low) * 0.22 + 0.05 * k * k + dz
		]);
	const t = round ? 0.011 : 0.012;
	s.of('rail').skin([row(low, -t), row(low, t), row(high, t), row(high, -t), row(low, -t)], true);
	for (const x of [-0.7, 0.7])
		s.of('inside').board(
			[x * half, 0.27, z + 0.03],
			[0, 0.16, -0.03],
			[0.022, 0, 0],
			[0, 0.002, 0.01]
		);
}

/** Loose boards on the bottom and the puddle between them. */
export function bottom(s: Shape, fine: boolean): void {
	const n = fine ? 5 : 1;
	const half = fine ? 0.055 : 0.17;
	// Every board is as long as the hull is wide enough for it.
	const fits = (z: number, x: number) => widthAt(z, FLOOR - 0.012) > x + half;
	for (let i = 0; i < n; i++) {
		const x = (i - (n - 1) / 2) * 0.118;
		let [from, to] = [-0.4, -0.4];
		while (from > -1.75 && fits(from, Math.abs(x))) from -= 0.05;
		while (to < 1.45 && fits(to, Math.abs(x))) to += 0.05;
		s.of('floor').board(
			[x, FLOOR, (from + to) / 2],
			[0, 0, (to - from) / 2],
			[half, 0, 0],
			[0, 0.009, 0],
			fine ? 0.003 : 0
		);
	}
	if (fine)
		for (const z of [-1.4, -0.55, 0.35, 0.9])
			s.of('floor').board(
				[0, FLOOR - 0.018, z],
				[Math.min(widthAt(z, FLOOR - 0.03), 0.29), 0, 0],
				[0, 0, 0.022],
				[0, 0.009, 0]
			);
	const pool = (side: number): V3[] =>
		Array.from({ length: 13 }, (_, i): V3 => {
			const z = -1.95 + (i / 12) * 3.3;
			return [side * Math.max(widthAt(z, FLOOR - 0.024) + 0.02, 0), FLOOR - 0.024, z];
		});
	s.of('bilge').skin([pool(1), pool(-1)]);
}

export function rowlocks(s: Shape): void {
	const x = lockX();
	const base = sheerAt((LOCK.z - STERN) / (BOW - STERN)) + 0.012;
	s.of('rail').board(
		[x - 0.03, base + 0.012, LOCK.z],
		[0, 0, 0.13],
		[0.03, 0, 0],
		[0, 0.014, 0],
		0.006
	);
	s.of('iron').board(
		[x - 0.028, base + 0.028, LOCK.z],
		[0, 0, 0.055],
		[0.022, 0, 0],
		[0, 0.003, 0]
	);
	s.tube(
		[
			[x - 0.028, base - 0.05, LOCK.z],
			[x - 0.028, base + 0.045, LOCK.z]
		],
		0.008,
		7
	);
	// The horns: a U of round iron the oar lies in.
	const y = LOCK.y;
	const horn = [
		[-0.042, 0.075],
		[-0.04, 0.03],
		[-0.03, -0.012],
		[0, -0.032],
		[0.03, -0.012],
		[0.04, 0.03],
		[0.042, 0.075]
	].map(([z, up]): V3 => [x - 0.028, y + up!, LOCK.z + z!]);
	s.tube(horn, [0.0055, 0.0075, 0.009, 0.01, 0.009, 0.0075, 0.0055], 7);
}

/** Bolts, a bailer's worth of rope: what lies about in a boat that works every day. */
export function painter(s: Shape): void {
	const at: V3 = [0.02, 0.19, 1.5];
	const coil: V3[] = [];
	for (let i = 0; i <= 64; i++) {
		const a = (i / 64) * Math.PI * 8;
		const r = 0.075 + 0.016 * Math.sin(i * 1.7) + 0.007 * (i / 16);
		coil.push([
			at[0] + Math.cos(a) * r,
			at[1] - 0.275 + 0.004 * Math.floor(i / 16) * 3,
			at[2] - 0.32 + Math.sin(a) * r * 0.8
		]);
	}
	s.of('rope').tube(coil, 0.007, 5);
}
