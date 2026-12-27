// Who walks, runs and rides along the Isar without going through each other. A round has either
// runners or riders, for on so narrow a path neither would ever let the other pass.
import type { Pt } from '../../../city/geo';
import { passing as inLanes } from '../../lake/life/folk/passing';
import type { Lane } from '../../lake/life/folk/round';
import type { Loop } from '../../people/loops';
import { type Guest, LANES, onTheWay } from './cast';

export const passing = (loops: readonly Loop[]): Guest[] =>
	inLanes(
		onTheWay(loops).filter(({ person: { loop }, rides, wears }) => {
			const wheels = (Math.round(loop!.minX) & 1) === 1;
			return rides === undefined ? !(wears && wheels) : wheels;
		})
	);

/** The lanes of a round that leads out and back on one path: whoever goes the other way comes back
 * on it, and lanes of their own would run through each other. The people of those walk here too. */
export const THERE: readonly Lane[] = LANES.map(
	({ name }) => LANES.find((l) => name.startsWith(l.name))!
);

/** Whether a closed line runs beside itself for a good part of its way. */
function doubled(line: readonly Readonly<Pt>[]): boolean {
	const n = line.length;
	let [asked, met] = [0, 0];
	for (let i = 0; i < n; i += 9) {
		const [x, z] = line[i]!;
		const near = line.some(([a, b], k) => {
			const far = Math.abs(k - i);
			return Math.min(far, n - far) > 12 && Math.abs(a - x) < 1 && Math.abs(b - z) < 1;
		});
		asked++;
		if (near) met++;
	}
	return met > asked * 0.25;
}
export const lanesOn = (line: readonly Readonly<Pt>[]): readonly Lane[] =>
	doubled(line) ? THERE : LANES;
