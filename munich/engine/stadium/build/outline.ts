// How far the stadium's own ground reaches, in its own metres: to the rim of the high bank, over the
// pavement of the street and along the backs of the stands. The city's ground ends at this line.
import { LAND } from '../plan/frame';

export const OUTLINE: readonly (readonly [number, number])[] = [
	...LAND.rim.slice(0, 7),
	[-100, 66.2],
	[74.6, 66.2],
	[86, 72],
	[91, 30],
	[91, -52],
	[82, -56],
	[72.4, -61.5],
	[64.6, -67.4],
	[-44, -67.4]
];

/** Metres from a spot to the stadium's own ground; 0 on it. */
export function beyond(x: number, z: number): number {
	let [least, inside] = [Infinity, false];
	for (let i = 0, j = OUTLINE.length - 1; i < OUTLINE.length; j = i++) {
		const [a, b] = [OUTLINE[i]!, OUTLINE[j]!];
		const [ex, ez] = [b[0] - a[0], b[1] - a[1]];
		const [dx, dz] = [x - a[0], z - a[1]];
		if (a[1] > z !== b[1] > z && dx < (ex * dz) / ez) inside = !inside;
		const t = Math.min(Math.max((dx * ex + dz * ez) / (ex * ex + ez * ez), 0), 1);
		least = Math.min(least, Math.hypot(dx - ex * t, dz - ez * t));
	}
	return inside ? 0 : least;
}
