// Where the garden's lamps are: a globe in the middle of every string, lamps under the tower's
// roofs and at the kitchens, and a plain post wherever the tables would sit in the dark. Pure sums,
// so a gate can ask whether everybody sees what is on the plate.
import type { HeightAt } from '../../../city/height';
import type { V3 } from '../../lake/seehaus/mould';
import { place, TABLE } from '../../lake/seehaus/plan';
import { chance } from '../../people/random';
import { made } from '../../render/queue';
import { TIERS } from '../../riverside/houses/turm';
import { HUTS, inside, LAID, toHut, toLine, TOWER, WAYS } from '../site';
import { type TableSet, thick, type Trunk } from './plan';

export type Line = { a: V3; b: V3; sag: number };
/** From trunk to trunk where both stand among the tables, at most three at one tree. */
export function strings(trunks: readonly Trunk[], height: HeightAt): Line[] {
	const near = trunks.filter((t) => inside(LAID, t.x, t.z));
	const used = new Uint8Array(near.length);
	const pairs = near.flatMap((a, i) =>
		near.slice(i + 1).map((b, k) => ({ i, j: i + 1 + k, far: Math.hypot(a.x - b.x, a.z - b.z) }))
	);
	const out: Line[] = [];
	for (const { i, j, far } of pairs.sort((p, q) => p.far - q.far)) {
		if (far < 5 || far > 17 || used[i]! > 2 || used[j]! > 2) continue;
		const [a, b] = [near[i]!, near[j]!];
		const [mx, mz] = [(a.x + b.x) / 2, (a.z + b.z) / 2];
		if (HUTS.some((h) => toHut(h, mx, mz) < 3)) continue;
		// Two strings that cross would hang in each other.
		if (out.some((l) => Math.hypot((l.a[0] + l.b[0]) / 2 - mx, (l.a[2] + l.b[2]) / 2 - mz) < 4.5))
			continue;
		used[i]!++;
		used[j]!++;
		const end = (t: Trunk, n: number): V3 => [
			t.x,
			height(t.x, t.z) + 4.1 + chance(n, 5) * 0.5,
			t.z
		];
		out.push({ a: end(a, i * 64 + j), b: end(b, j * 64 + i), sag: far * 0.055 });
	}
	return out;
}
export const hang = ({ a, b, sag }: Line, t: number): V3 => [
	a[0] + (b[0] - a[0]) * t,
	a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t),
	a[2] + (b[2] - a[2]) * t
];

/** One lamp: its globe, how high that is over what it lights, and what holds it. */
export type LampAt = {
	x: number;
	y: number;
	z: number;
	over: number;
	on: 'string' | 'roof' | 'post';
};
/** The globe on a post, metres over the ground. */
export const POST = 3.05;
/** Beyond so many metres a lamp of this size leaves a table dark. */
export const LIT = 7.5;

/** Under the two lower roofs of the tower: one in every second bay, and four round the band. */
function underRoofs(height: HeightAt): LampAt[] {
	const land = height(TOWER.x, TOWER.z);
	const ring = (n: number, r: number, over: number, floor: number, from: number): LampAt[] =>
		Array.from({ length: n }, (_, i) => {
			const a = from + (i / n) * Math.PI * 2;
			const [x, z] = [TOWER.x + Math.cos(a) * r, TOWER.z + Math.sin(a) * r];
			return { x, z, y: land + floor + over, over, on: 'roof' as const };
		});
	const [ground, first] = [TIERS[0]!, TIERS[1]!];
	return [
		...ring(6, ground.posts - 0.5, 3.6, ground.floor, Math.PI / 12),
		...ring(4, first.posts - 0.6, 2.3, first.floor, Math.PI / 4)
	];
}

/** Two on every long side of a kitchen that sells something, close under its eaves. */
const atKitchens = (height: HeightAt): LampAt[] =>
	HUTS.flatMap((h) =>
		h.sells.flatMap((side) =>
			[-0.55, 0.55].map((t): LampAt => {
				const [u, v] = [h.long * t, side * (h.deep + 0.3)];
				const x = h.x + u * Math.cos(h.turn) - v * Math.sin(h.turn);
				const z = h.z + u * Math.sin(h.turn) + v * Math.cos(h.turn);
				const over = h.eaves - 0.35;
				return { x, z, y: height(x, z) + over, over, on: 'roof' };
			})
		)
	);

/** Whether a post may stand there: in nobody's way, on no bench, in no trunk. */
function freeFor(x: number, z: number, tables: readonly TableSet[], trunks: readonly Trunk[]) {
	if (!inside(LAID, x, z) || Math.hypot(x - TOWER.x, z - TOWER.z) < TOWER.r + 1) return false;
	if (WAYS.some(({ line, wide }) => toLine(line, x, z) < wide / 2 + 0.15)) return false;
	if (HUTS.some((h) => toHut(h, x, z) < 1.5)) return false;
	if (trunks.some((t) => Math.hypot(t.x - x, t.z - z) < thick(t) + 0.3)) return false;
	return tables.every((t) => {
		const [dx, dz] = [x - t.x, z - t.z];
		if (Math.abs(dx) > 2 || Math.abs(dz) > 2) return true;
		const [c, s] = [Math.cos(t.turn), Math.sin(t.turn)];
		const [u, v] = [Math.abs(dx * c + dz * s), Math.abs(-dx * s + dz * c)];
		return u > TABLE.long / 2 + 0.12 || v > TABLE.bench + 0.25;
	});
}

/** Posts at the heads of tables, each where it helps most, until no table is left in the dark. */
function* posts(
	lamps: readonly LampAt[],
	tables: readonly TableSet[],
	trunks: readonly Trunk[],
	height: HeightAt
): Generator<void, LampAt[]> {
	const near = (a: { x: number; z: number }, x: number, z: number) =>
		(a.x - x) ** 2 + (a.z - z) ** 2 < (LIT - 0.3) ** 2;
	let dark = tables.filter((t) => !lamps.some((l) => near(l, t.x, t.z)));
	const spots: ReturnType<typeof place>[] = [];
	for (let i = 0; i < dark.length; i++) {
		const ends = [-1, 1].map((end) => place(dark[i]!, end * (TABLE.long / 2 + 0.5), 0));
		spots.push(...ends.filter(([x, z]) => freeFor(x, z, tables, trunks)));
		if (i % 32 === 31) yield;
	}
	const out: LampAt[] = [];
	while (dark.length) {
		yield;
		let [best, most] = [spots[0], 0];
		for (const spot of spots) {
			const helped = dark.reduce((n, t) => n + (near(t, ...spot) ? 1 : 0), 0);
			if (helped > most) [best, most] = [spot, helped];
		}
		if (!best || !most) break;
		const [x, z] = best;
		out.push({ x, z, y: height(x, z) + POST, over: POST, on: 'post' });
		dark = dark.filter((t) => !near(t, x, z));
	}
	return out;
}

type Lit = { lines: Line[]; lamps: LampAt[] };
/** Every lamp of the garden, and the strings some of them hang on. */
export function* hangLamps(
	trunks: readonly Trunk[],
	tables: readonly TableSet[],
	height: HeightAt
): Generator<void, Lit> {
	const lines = strings(trunks, height);
	const hung = lines.map((line): LampAt => {
		const [x, y, z] = hang(line, 0.5);
		return { x, y: y - 0.55, z, over: 3.6, on: 'string' };
	});
	const all = [...hung, ...underRoofs(height), ...atKitchens(height)];
	yield;
	return { lines, lamps: [...all, ...(yield* posts(all, tables, trunks, height))] };
}
export const lampsAt = (...from: Parameters<typeof hangLamps>): Lit => made(hangLamps(...from));
