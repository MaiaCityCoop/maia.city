// The light of a station nobody has baked yet: lamps in rows under the ceiling light it evenly from
// above, as on the platforms that are baked. Without it walls would burn over a black floor.
import type { Room } from '../rooms/contract';
import { type Baked, encode, type LightFile } from '../rooms/store';

/** Metres between two points of the grid: there is nothing finer in it. */
const CELL = 1.5;
/** Mean light over pi near the floor, in lux, and how much more there is under the ceiling. */
const FLOOR = 57;
const RISES = 1.1;
/** The colour of the lamps, and how much more comes from above than from below. */
const TINT = [1.06, 1, 0.87] as const;
const LEAN = 0.36;
/** Metres over the floor where eyes are. */
const EYES = 1.6;

const at = (up: number): number => FLOOR * (1 + RISES * up * up);

export function evenly(room: Room): LightFile {
	const [xs, zs] = [room.outline.map((p) => p[0]), room.outline.map((p) => p[1])];
	const min: [number, number, number] = [Math.min(...xs), 0, Math.min(...zs)];
	const cells = (long: number) => Math.max(Math.ceil(long / CELL), 1);
	const size: [number, number, number] = [
		cells(Math.max(...xs) - min[0]),
		cells(room.height),
		cells(Math.max(...zs) - min[2])
	];
	const count = size[0] * size[1] * size[2];
	const baked: Baked = { mean: new Float32Array(count * 3), lean: new Float32Array(count * 3) };
	for (let i = 0; i < count; i++) {
		const up = Math.min(((Math.floor(i / size[0]) % size[1]) + 0.5) / size[1], 1);
		TINT.forEach((share, c) => {
			baked.mean[i * 3 + c] = at(up) * share;
		});
		baked.lean[i * 3 + 1] = LEAN * (1 - 0.75 * up * up);
	}
	const top = at(1) * TINT[0];
	const sets = [{ name: 'candles', top, key: at(Math.min(EYES / room.height, 1)) }];
	return {
		meta: { room: room.name, min, cell: CELL, size, sets },
		arrays: { light: encode([baked], [top]) }
	};
}
