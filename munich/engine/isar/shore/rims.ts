// How far from the middle of the river its two mapped shores lie, station by station.
import type { Sheet } from '../../water/sheet';
import { COURSE, placeAt, STEP } from '../course';

/** Beyond this many metres from the middle it is another water. */
const MOST = 62;
/** The river breathes with the Isar's level this much; streams beside it less. */
const ISAR = 0.5;

export type Rims = { right: Float32Array; left: Float32Array };

function calm(from: Float32Array): Float32Array {
	return from.map((_, i) => {
		let sum = 0;
		let all = 0;
		for (let k = Math.max(i - 3, 0); k <= Math.min(i + 3, from.length - 1); k++) {
			sum += from[k]!;
			all++;
		}
		return sum / all;
	});
}

export function rimsOf(sheet: Sheet): Rims {
	const find = (side: 1 | -1) =>
		calm(
			Float32Array.from(COURSE, (_, i) => {
				for (let v = MOST; v > 4; v -= 0.5) {
					const [x, z] = placeAt(i * STEP, side * v);
					if (sheet.read(x, z) && sheet.here.edge > 0 && sheet.here.swing > ISAR) return v;
				}
				return 0;
			})
		);
	return { right: find(1), left: find(-1) };
}
export const rimAt = (rim: Float32Array, s: number): number => {
	const u = Math.min(Math.max(s / STEP, 0), rim.length - 1.001);
	const i = Math.floor(u);
	return rim[i]! + (rim[i + 1]! - rim[i]!) * (u - i);
};
