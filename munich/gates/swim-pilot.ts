// Finds the way out of the water for the swimmers of the gates, as somebody would who knows the
// river: around piers and islands, with the current and never against it, and never past a rope.
import { carries, STANDS, type Waters } from '../engine/guest/swim/waters';
import { behindRope } from '../engine/guest/swim/weirs';
import { toBank } from '../engine/lake/place';
import { inLake } from '../engine/lake/seam';
import { still, waterAt } from '../engine/water/surface';

/** Metres of one cell of the map, and metres a second of a tired crawl. */
const CELL = 2;
const PACE = 1.2;
const AROUND = [-1, 0, 1]
	.flatMap((i) => [-1, 0, 1].map((j) => [i, j] as const))
	.filter(([i, j]) => i || j);

/** The same with the ways between them: in a strong current only a slant leads to the bank. */
const WAYS = [
	...AROUND,
	...[-2, -1, 1, 2].flatMap((i) =>
		[-2, -1, 1, 2].filter((j) => Math.abs(i) !== Math.abs(j)).map((j) => [i, j] as const)
	)
];

type Cell = { x: number; z: number; fx: number; fz: number; time: number; to: Cell | null };
const key = (x: number, z: number) => Math.round(x / CELL) * 100_000 + Math.round(z / CELL);

/** Metres a second one gains towards a place `ux, uz` while the river runs `fx, fz`. */
function gains(fx: number, fz: number, ux: number, uz: number): number {
	const across = fx * uz - fz * ux;
	const left = PACE * PACE - across * across;
	return left <= 0 ? 0 : fx * ux + fz * uz + Math.sqrt(left);
}

/** Whether a bank is near enough for a hand: asking for ways out in mid-river takes too long. */
const banks = ({ bed: { sheet } }: Waters, x: number, z: number): boolean =>
	inLake(x, z) ? toBank(x, z) > -2.6 : !!sheet?.read(x, z) && sheet.here.edge < 2.6;

/** Whether one gets out here for good: with one step on to dry ground, over a kerb, up a ladder. */
function gets(waters: Waters, x: number, z: number, foot: number, level: number): boolean {
	for (const [i, j] of AROUND) {
		let from = Math.max(foot, level - 0.6);
		// Two steps with wet knees, or some more where the water is so low that one stands in it.
		for (const far of level - foot < STANDS ? [0.7, 1.4, 2.1, 2.8] : [0.7, 1.4]) {
			const [px, pz] = [x + i * far, z + j * far];
			const y = waters.bed.floor(px, foot + 1, pz);
			const wet = waterAt(px, pz, 0);
			if (y - from >= 0.55 || (wet && wet.depth > STANDS)) break;
			if (!wet && waters.space.free(px, y, pz, 0.3, 1.8)) return true;
			from = Math.max(from, y);
		}
	}
	return waters.climbs(x, z, level) !== null;
}

export class Pilot {
	private readonly cells = new Map<number, Cell>();

	constructor(
		private readonly waters: Waters,
		box: { minX: number; minZ: number; maxX: number; maxZ: number }
	) {
		const here = still();
		for (let x = box.minX; x < box.maxX; x += CELL)
			for (let z = box.minZ; z < box.maxZ; z += CELL) {
				const w = waterAt(x, z, 0, here);
				if (!w || !waters.fits(x, z, w.level) || behindRope(waters.ropes, x, z)) continue;
				const along = carries(x, z);
				const [fx, fz] = [w.flowX * along, w.flowZ * along];
				const out = banks(waters, x, z) && gets(waters, x, z, w.level - w.depth, w.level);
				this.cells.set(key(x, z), { x, z, fx, fz, time: out ? 0 : Infinity, to: null });
			}
		this.spread();
	}

	/** From every way out against the current: who gets there from here, and in what time. */
	private spread(): void {
		let edge = [...this.cells.values()].filter((c) => c.time === 0);
		while (edge.length) {
			const next = new Set<Cell>();
			for (const b of edge)
				for (const [i, j] of WAYS) {
					const a = this.cells.get(key(b.x + i * CELL, b.z + j * CELL));
					if (!a || a.time === 0) continue;
					const far = Math.hypot(i, j);
					const speed = gains(a.fx, a.fz, -i / far, -j / far);
					const time = speed > 0.08 ? b.time + (far * CELL) / speed : Infinity;
					if (time >= a.time - 0.01) continue;
					a.time = time;
					a.to = b;
					next.add(a);
				}
			edge = [...next];
		}
	}

	private at(x: number, z: number): Cell | null {
		let best: Cell | null = null;
		let far = Infinity;
		for (let i = -1; i <= 1; i++)
			for (let j = -1; j <= 1; j++) {
				const c = this.cells.get(key(x + i * CELL, z + j * CELL));
				if (!c) continue;
				const d = Math.hypot(c.x - x, c.z - z) + (c.time === Infinity ? 50 : 0);
				if (d < far) [best, far] = [c, d];
			}
		return best;
	}

	/** Seconds from here to the bank; Infinity where nobody would get out. */
	time(x: number, z: number): number {
		const time = this.at(x, z)?.time ?? Infinity;
		if (time < Infinity) return time;
		// A pool or a rill too narrow to swim in: one stands up and walks.
		const w = waterAt(x, z, 0);
		return w && gets(this.waters, x, z, w.level - w.depth, w.level) ? 0 : Infinity;
	}

	/** Which way to turn the head here to get along the way out in spite of the current. */
	yaw(x: number, z: number): number | null {
		const from = this.at(x, z);
		if (!from) return null;
		let aim: Cell = from;
		for (let i = 0; i < 2 && aim.to; i++) aim = aim.to;
		const [dx, dz] = [aim.x - x, aim.z - z];
		const far = Math.hypot(dx, dz) || 1;
		const [ux, uz] = [dx / far, dz / far];
		const along = from.fx * ux + from.fz * uz;
		const [ax, az] = [from.fx - ux * along, from.fz - uz * along];
		const rest = Math.sqrt(Math.max(PACE * PACE - ax * ax - az * az, 0.04));
		return Math.atan2(ux * rest - ax, -(uz * rest - az));
	}
}
