// Where a path runs along the top of a quay wall there is a railing, a hand behind the edge. Before
// the museum the river's own walls carry one already (engine/water/quay.ts).
import type { Pt } from '../../../city/geo';
import { made } from '../../render/queue';
import { onDeck } from '../../riverside/decks';
import { onCourse } from '../course';
import { fence, type Thing } from '../things';
import { ours } from '../ways';
import type { Site } from './plan';

/** Metres a wall drops from which on nobody is left without a rail, and metres to the path. */
const [DEEP, NEAR] = [1.3, 4];
const PACE = 1.5;
const BACK = 0.32;
/** The railing of the walk before the museum. */
const RAILED = { x: [306, 405], z: [884, 974] } as const;
const railed = (x: number, z: number) =>
	x > RAILED.x[0] && x < RAILED.x[1] && z > RAILED.z[0] && z < RAILED.z[1];

/** The top of the wall at a place of the river's outline, a little inland; null where none is. */
function topOf({ floor, near }: Site, [x, z]: Pt, [nx, nz]: Pt): Pt | null {
	if (z < 648 || x > 900 || near.off(x, z) > NEAR + 2) return null;
	if (railed(x, z) || onDeck(x, z)) return null;
	const c = onCourse(x, z);
	if (!c || !ours(...c)) return null;
	for (const s of [1, -1]) {
		const at = (m: number): Pt => [x + nx * s * m, z + nz * s * m];
		if (floor.river(...at(1)) || !floor.river(...at(-1.2))) continue;
		const top = floor.at(...at(0.7));
		if (top - floor.at(...at(-1.2)) < DEEP || Math.abs(floor.at(...at(BACK)) - top) > 0.3) continue;
		const path = near.off(...at(2));
		if (path < NEAR && near.off(...at(BACK)) > 0.1) return at(BACK);
	}
	return null;
}

/** Places of the outline looked at in one go. */
const AT_ONCE = 500;

export const rails = (site: Site): Thing[] => made(railing(site));

/** The same some places at a time, for a picture that is running already. */
export function* railing(site: Site): Generator<void, Thing[]> {
	const { floor } = site;
	const { ringSizes, ringPoints } = floor.sheet!.arrays as Record<string, ArrayLike<number>>;
	const out: Thing[] = [];
	let run: Pt[] = [];
	const close = () => {
		// Where an old tree has grown into the line, the rail ends at it.
		if (run.length > 3)
			out.push(
				...fence(run, floor.at).filter(
					({ x, z }) => site.trunk(x, z) > 0.4 && site.near.off(x, z) > 0.27
				)
			);
		run = [];
	};
	let [first, seen] = [0, 0];
	for (let r = 0; r < ringSizes!.length; first += ringSizes![r++]!) {
		const size = ringSizes![r]!;
		const at = (i: number): Pt => {
			const k = (first + (i % size)) * 2;
			return [ringPoints![k]! / 100, ringPoints![k + 1]! / 100];
		};
		for (let i = 0; i < size; i++) {
			const [a, b] = [at(i), at(i + 1)];
			const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
			if (long < 0.01) continue;
			const n = Math.max(Math.round(long / PACE), 1);
			const aside: Pt = [-(b[1] - a[1]) / long, (b[0] - a[0]) / long];
			for (let k = 0; k < n; k++) {
				if (++seen % AT_ONCE === 0) yield;
				const p: Pt = [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n];
				const top = topOf(site, p, aside);
				if (top) run.push(top);
				else close();
			}
		}
		close();
	}
	return out;
}
