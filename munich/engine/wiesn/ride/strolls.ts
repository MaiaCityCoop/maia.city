// Who has just got off: they come away from a ride along its front, a little unsteady after the
// fast ones, turn round before the street and go back for another go. One closed way per ride.
import type { HeightAt } from '../../../city/height';
import { type Person, someone } from '../../people/crowd';
import type { Loop, Ways } from '../../people/loops';
import { open } from '../field/plan';
import { toCity, TURN } from '../site';
import { luck, soft, TAU } from './pace';
import { type Gate, GATES } from './queue';

/** How far to either side the legs carry whoever comes off, in metres. */
const DIZZY: Record<string, number> = {
	...{ disc: 0.4, chains: 0.36, coaster: 0.34, drop: 0.26, crinoline: 0.2, boats: 0.24 },
	...{ slide: 0.1, cars: 0.06, mouse: 0.1, ghosts: 0.12 }
};
const [STEP, LONG, EDGE] = [0.4, 9.5, 160.6] as const;

/** Whether a place is kept free for those who come off a ride. */
export const strolled = (a: number, b: number): boolean =>
	GATES.some((g) => {
		const along = (b - g.b) * -g.side;
		return DIZZY[g.name] !== undefined && a > EDGE - 0.8 && along > 0.6 && along < LONG + 8.2;
	});

/** The way itself in the field's metres: out along the front, round, and back by the street. */
export function strollOf(g: Gate): [number, number][] {
	const near = Math.min(g.front - 1.1, 166.6);
	const [mid, r] = [(near + EDGE) / 2, (near - EDGE) / 2];
	const round = Math.PI * r;
	const all = 2 * (LONG + round);
	const n = Math.round(all / STEP);
	return Array.from({ length: n }, (_, i): [number, number] => {
		const s = (i / n) * all;
		// Worst right after the ride; whoever comes back stands firm again.
		const waves = DIZZY[g.name]! * soft(s / 1.5) * (1 - soft((s - 3) / (LONG + round - 3)));
		const off = waves * (Math.sin((s / 3.1) * TAU) + 0.35 * Math.sin((s / 1.9) * TAU + 1));
		let [a, along] = [near - off - waves, s];
		if (s > LONG + round + LONG) {
			const t = ((s - LONG * 2 - round) / round) * Math.PI;
			[a, along] = [mid - Math.cos(t) * r, -Math.sin(t) * r];
		} else if (s > LONG + round) [a, along] = [EDGE, 2 * LONG + round - s];
		else if (s > LONG) {
			const t = ((s - LONG) / round) * Math.PI;
			[a, along] = [mid + Math.cos(t) * (r - off), LONG + Math.sin(t) * (r - off)];
		}
		return [a, g.b - g.side * (along + r + 1.4)];
	});
}

/** Lays these ways and sends people along them. */
export function strolls(ways: Ways, height: HeightAt): Person[] {
	const out: Person[] = [];
	GATES.forEach((g, k) => {
		if (DIZZY[g.name] === undefined) return;
		const line = strollOf(g);
		if (line.some(([a, b]) => !open(a, b, 0.3))) return;
		const at = line.map(([a, b]) => toCity(a, b));
		const start = ways.at.length / 4;
		line.forEach((_, i) => {
			const [p, q] = [line[(i + line.length - 1) % line.length]!, line[(i + 1) % line.length]!];
			const [x, z] = at[i]!;
			ways.at.push(x, height(x, z), z, Math.atan2(q[0] - p[0], p[1] - q[1]) + TURN);
		});
		const [xs, zs] = [at.map((p) => p[0]), at.map((p) => p[1])];
		const loop: Loop = {
			...{ start, count: line.length, step: STEP, pace: 0.62 + luck(k, 5) * 0.14 },
			...{ place: 'walk', name: `off ${g.name}`, gates: [] },
			...{ minX: Math.min(...xs), maxX: Math.max(...xs) },
			...{ minZ: Math.min(...zs), maxZ: Math.max(...zs) }
		};
		ways.loops.push(loop);
		for (let s = 0, i = 0; s < line.length * STEP - 1.1; i++) {
			const seed = 7_870_000 + k * 64 + i;
			out.push(someone(seed, { loop, start: s, side: 0, place: 'walk', arms: '', kind: 'adult' }));
			// By twos, then nobody for a while.
			s += i % 2 ? 2.4 + luck(seed, 1) * 3 : 0.95 + luck(seed, 2) * 0.3;
		}
	});
	return out;
}
