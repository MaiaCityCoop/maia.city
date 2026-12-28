// What the northern walk along the Isar makes of the map's land (engine/stream/land/lift.ts), written
// down a millimetre exact.
import type { Arrays } from '../../../city/pack';
import type { Walk } from '../../../engine/isar/north/opened';
import { NORTH, TILE } from '../../../engine/isar/north/grid';
import { FINE, flattened, type LiftMeta } from '../../../engine/stream/land/lift';

export function liftFile({ land }: Walk): { arrays: Arrays; meta: LiftMeta } {
	const { grid, lift } = land;
	const line = lift.length / grid.rows;
	const steps = Int16Array.from(lift, (v) => Math.round(v * FINE));
	return {
		arrays: { liftStarts: grid.starts, lift: flattened(steps, line) },
		meta: { north: NORTH, line, band: TILE }
	};
}
