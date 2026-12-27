// Where one walks into the Isar to swim, for whoever asks to be taken there: gravel banks along the
// reaches in which Munich really bathes, never at a wall, a weir or where it is forbidden.
import type { Space } from '../../move/space';
import { GIRTH, TALL } from '../../move/walk';
import { waterAt } from '../../water/surface';
import type { Waters } from './waters';

export type Shore = { x: number; z: number /** The way to the water. */; yaw: number };
/** Beside the water, looking at it; gates/swim-ways.test.ts walks in at each of them. */
export const SHORES: readonly Shore[] = [
	{ x: 55, z: 1140, yaw: 0 },
	{ x: -300, z: 1445, yaw: 0 },
	{ x: -450, z: 1520, yaw: 1.96 },
	{ x: -590, z: 1665, yaw: 0 },
	{ x: -735, z: 1750, yaw: 1.57 },
	{ x: -895, z: 1875, yaw: -2.75 },
	{ x: -1155, z: 2275, yaw: 0 },
	{ x: 1605, z: -1460, yaw: 3.14 },
	{ x: 1830, z: -1860, yaw: 1.57 },
	{ x: 2035, z: -1895, yaw: 1.18 }
];

/** The nearest bank where one can walk in now, and where one stands there. */
export function shoreFor(
	waters: Waters,
	space: Space,
	from: { x: number; z: number }
): (Shore & { y: number }) | null {
	const far = ({ x, z }: Shore) => Math.hypot(x - from.x, z - from.z);
	for (const s of [...SHORES].sort((a, b) => far(a) - far(b))) {
		const y = waters.bed.floor(s.x, 999, s.z);
		if (!waterAt(s.x, s.z, 0) && space.free(s.x, y, s.z, GIRTH, TALL)) return { ...s, y };
	}
	return null;
}
