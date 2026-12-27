// The ways up the hill of the Monopteros, and how they are cut into it. This file knows nothing of
// the hill itself, because the hill asks it: a way that runs across a slope has to be dug level
// first, or every step on it would hang in the air on one side.
import type { Pt } from '../../../city/geo';

/** Metres from a point to a line of corners. */
export function toLine(line: readonly Pt[], x: number, z: number): number {
	// Asked a hundred thousand times while the garden is laid out, so nothing is made on the way.
	let least = Infinity;
	for (let i = 1; i < line.length; i++) {
		const a = line[i - 1]!;
		const b = line[i]!;
		const dx = b[0] - a[0];
		const dz = b[1] - a[1];
		const t = ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1);
		const f = Math.min(Math.max(t, 0), 1);
		const u = x - a[0] - dx * f;
		const v = z - a[1] - dz * f;
		least = Math.min(least, u * u + v * v);
	}
	return Math.sqrt(least);
}

/** The ways up the hill: gravel with a stone step wherever it is steep, and a ring at the top. */
export type Climb = { line: readonly Pt[]; wide: number; steps: boolean };
export const CLIMBS: readonly Climb[] = [
	{
		...{ wide: 1.9, steps: true },
		line: [
			[1099.4, -1366.2],
			[1107.2, -1367],
			[1111.5, -1366.7],
			[1117.1, -1365.2],
			[1130.1, -1360.2],
			[1132.9, -1359.7],
			[1141, -1359.8],
			[1145.8, -1361.5],
			[1150.8, -1364.9],
			[1155, -1367.9],
			[1159.9, -1372],
			[1165.7, -1378.3]
		]
	},
	{
		...{ wide: 1.9, steps: true },
		line: [
			[1193.5, -1402.5],
			[1182.3, -1392.7],
			[1173.4, -1385.1],
			[1165.7, -1378.3]
		]
	},
	{
		...{ wide: 2, steps: true },
		line: [
			[1165.7, -1378.3],
			[1164.8, -1382.8],
			[1164.5, -1385.7],
			[1163.9, -1388],
			[1162.6, -1390.6],
			[1160.9, -1393.1],
			[1158.4, -1395.1],
			[1155.5, -1395]
		]
	},
	// Nobody built this one: feet have worn it straight up from the big meadow.
	{
		...{ wide: 0.9, steps: false },
		line: [
			[1098, -1398],
			[1108, -1396.4],
			[1117, -1394.6],
			[1127, -1391.2],
			[1136, -1389.4],
			[1140.8, -1388.4]
		]
	},
	{
		...{ wide: 0.8, steps: false },
		line: [
			[1118, -1430],
			[1124, -1420],
			[1131, -1410],
			[1137.5, -1401.5],
			[1143, -1395.2]
		]
	}
];
/** The same line with its corners cut off, and those cut off once more. */
export function rounded(line: readonly Pt[]): Pt[] {
	let now = [...line];
	for (let n = 0; n < 2; n++)
		now = now.flatMap((p, i): Pt[] => {
			const q = now[i + 1];
			if (!q) return [p];
			const at = (t: number): Pt => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
			return i ? [at(0.25), at(0.75)] : [p, at(0.75)];
		});
	return now;
}

/** Level so far beyond a way's edge. */
const LEDGE = 0.25;
/** From there the bank is so many times as steep as the hill, until it has caught up with it: no
 * steeper, or nobody could walk over it. */
const STEEPER = 1.24;
const wideOf = (half: number) => ((half + LEDGE) * STEEPER) / (STEEPER - 1);

const CUTS = CLIMBS.filter((c) => c.steps).map(({ line, wide }) => {
	const round = rounded(line);
	const [xs, zs] = [round.map((p) => p[0]), round.map((p) => p[1])];
	const more = wideOf(wide / 2);
	return {
		line: round,
		half: wide / 2,
		bank: more,
		x0: Math.min(...xs) - more,
		x1: Math.max(...xs) + more,
		z0: Math.min(...zs) - more,
		z1: Math.max(...zs) + more
	};
});
type Cut = (typeof CUTS)[number];

/** The place on a line that is nearest to a point, and how far that is. */
function nearest({ line }: Cut, x: number, z: number): { x: number; z: number; off: number } {
	// Asked for every blade of grass beside a way, so distances stay squared until the end.
	let [bx, bz, least] = [x, z, Infinity];
	for (let i = 1; i < line.length; i++) {
		const a = line[i - 1]!;
		const b = line[i]!;
		const dx = b[0] - a[0];
		const dz = b[1] - a[1];
		const t = ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1);
		const f = Math.min(Math.max(t, 0), 1);
		const px = a[0] + dx * f;
		const pz = a[1] + dz * f;
		const off = (x - px) * (x - px) + (z - pz) * (z - pz);
		if (off >= least) continue;
		bx = px;
		bz = pz;
		least = off;
	}
	return { x: bx, z: bz, off: Math.sqrt(least) };
}
const outside = (c: Cut, x: number, z: number) => x < c.x0 || x > c.x1 || z < c.z0 || z > c.z1;

/** Where the three ways meet each would dig the next one's edge away. The last one, up to the
 * temple, stays level; the other two follow the slope there. */
export const FORK = { x: 1165.7, z: -1378.3, from: 4, until: 16 } as const;
const LAST = CUTS[2];
function clear(x: number, z: number): number {
	const far = Math.sqrt((x - FORK.x) * (x - FORK.x) + (z - FORK.z) * (z - FORK.z));
	const t = Math.min(Math.max((far - FORK.from) / (FORK.until - FORK.from), 0), 1);
	return t * t * (3 - 2 * t);
}

/** A slope with the ways dug into it: each takes the height of its own middle line from edge to
 * edge, and a short bank leads back to the grass. */
export function dug(x: number, z: number, slope: (x: number, z: number) => number): number {
	let [sum, all, most] = [0, 0, 0];
	for (const cut of CUTS) {
		if (outside(cut, x, z)) continue;
		const at = nearest(cut, x, z);
		if (at.off >= cut.bank) continue;
		const risen = Math.max(at.off - cut.half - LEDGE, 0) * STEEPER;
		const share = (1 - risen / Math.max(at.off, 0.01)) * (cut === LAST ? 1 : clear(at.x, at.z));
		if (share <= 0) continue;
		// Where two ways come close, the nearer one has nearly all the say.
		const say = share ** 6;
		sum += say * slope(at.x, at.z);
		all += say;
		most = Math.max(most, share);
	}
	if (!all) return slope(x, z);
	return slope(x, z) * (1 - most) + (most * sum) / all;
}

/** Metres to where the ground beside a way is bent and needs fine triangles; negative within. */
export function toCut(x: number, z: number): number {
	let least = Infinity;
	for (const cut of CUTS) {
		if (x < cut.x0 - 3 || x > cut.x1 + 3 || z < cut.z0 - 3 || z > cut.z1 + 3) continue;
		least = Math.min(least, nearest(cut, x, z).off - cut.half - 1.2);
	}
	return least;
}
