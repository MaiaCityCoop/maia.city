// The walls of the plan and what stands round the grass, laid into the city's grid so that a walker
// may ask many times in every frame.
import type { Pt } from '../../../city/geo';
import { Grid } from '../../move/grid';
import { PITCH } from '../plan/frame';
import { PITCHSIDE, type Wall } from '../plan/ground';
import { MAST, MASTS } from '../plan/things';
import { feet } from './fins';
import { queues } from './frontage';
import { TUBE } from './masts';
import { FOOT, walls } from '../plan/walk';

const ring = (points: readonly Pt[], how: Omit<Wall, 'from' | 'to'>): Wall[] =>
	points.map((from, i) => ({ from, to: points[(i + 1) % points.length]!, ...how }));
const box = (x: number, z: number, w: number, d: number): Pt[] => [
	[x - w / 2, z - d / 2],
	[x + w / 2, z - d / 2],
	[x + w / 2, z + d / 2],
	[x - w / 2, z + d / 2]
];

/** Lines of boards round the pitch, open where the teams come out and at the corners. */
export function boardLines(): [Pt, Pt][] {
	const { off } = PITCHSIDE.boards;
	const [x, z] = [PITCH.long / 2 + off, PITCH.wide / 2 + off - 1.4];
	return [
		[
			[-x + 2, -z],
			[x - 2, -z]
		],
		[
			[x, -z + 2],
			[x, z - 2]
		],
		[
			[x - 2, z - 0.4],
			[30, z - 0.4]
		],
		[
			[-16, z - 0.4],
			[-x + 2, z - 0.4]
		],
		[
			[-x, z - 2],
			[-x, -z + 2]
		]
	];
}

/** Goals, benches, boards, feet of the masts: what the plan leaves to the building. */
export function things(): Wall[] {
	const out: Wall[] = [];
	const { goal } = PITCH;
	for (const side of [-1, 1]) {
		const x = (side * PITCH.long) / 2;
		for (const end of [-1, 1]) {
			const z = (end * goal.wide) / 2;
			const how = { low: 0, high: goal.high, thick: 0.12, kind: 'rail' as const, name: 'goal' };
			out.push({ from: [x, z], to: [x + side * goal.deep, z], ...how });
		}
		const back = x + side * goal.deep;
		out.push({
			from: [back, -goal.wide / 2],
			to: [back, goal.wide / 2],
			...{ low: 0, high: 1.6, thick: 0.1, kind: 'rail', name: 'goal' }
		});
	}
	const { benches, bench, boards } = PITCHSIDE;
	for (const b of benches)
		out.push({
			from: [b.x - b.long / 2, b.z + bench.deep / 2],
			to: [b.x + b.long / 2, b.z + bench.deep / 2],
			...{ low: 0, high: bench.high, thick: 0.1, kind: 'hut', name: 'bench' }
		});
	for (const [from, to] of boardLines())
		out.push({
			from,
			to,
			...{ low: 0, high: boards.high, thick: boards.thick, kind: 'rail', name: 'boards' }
		});
	out.push(...queues(), ...feet());
	for (const { x, z } of MASTS)
		out.push(
			...ring(box(x, z, TUBE.foot * 2.1, TUBE.foot * 2.1), {
				...{ low: 0, high: MAST.high, thick: 0.1, kind: 'wall', name: 'mast' }
			})
		);
	return out;
}

let all: readonly Wall[] = [];
let grid: Grid | null = null;

function made(): Grid {
	if (grid) return grid;
	all = [...walls(), ...things()];
	const boxes = new Float32Array(all.length * 4);
	all.forEach(({ from: [ax, az], to: [bx, bz], thick }, i) =>
		boxes.set(
			[
				Math.min(ax, bx) - thick,
				Math.min(az, bz) - thick,
				Math.max(ax, bx) + thick,
				Math.max(az, bz) + thick
			],
			i * 4
		)
	);
	grid = new Grid(boxes);
	return grid;
}

/** Whether a body may be here, in the stadium's own metres. */
export function free(x: number, y: number, z: number, radius = 0.25): boolean {
	const g = made();
	const n = g.near(x, z, radius + 0.2);
	for (let i = 0; i < n; i++) {
		const w = all[g.found[i]!]!;
		if (y + 1.7 < w.low || y + FOOT > w.high) continue;
		const [dx, dz] = [w.to[0] - w.from[0], w.to[1] - w.from[1]];
		const u = ((x - w.from[0]) * dx + (z - w.from[1]) * dz) / (dx * dx + dz * dz || 1);
		const k = Math.min(Math.max(u, 0), 1);
		const far = Math.hypot(x - w.from[0] - dx * k, z - w.from[1] - dz * k);
		// One leans on a rail: on a step of forty centimetres nobody keeps clear of it.
		if (far < (w.kind === 'rail' ? radius * 0.45 : radius) + w.thick / 2) return false;
	}
	return true;
}
