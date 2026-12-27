// Who walks, runs and rides along the Isar without going through each other. A round has either
// runners or riders, for on so narrow a path neither would ever let the other pass.
import { passing as inLanes } from '../../lake/life/folk/passing';
import type { Loop } from '../../people/loops';
import { type Guest, onTheWay } from './cast';

export const passing = (loops: readonly Loop[]): Guest[] =>
	inLanes(
		onTheWay(loops).filter(({ person: { loop }, rides, wears }) => {
			const wheels = (Math.round(loop!.minX) & 1) === 1;
			return rides === undefined ? !(wears && wheels) : wheels;
		})
	);
