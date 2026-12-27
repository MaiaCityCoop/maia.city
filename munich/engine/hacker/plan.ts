// The Hackerbrücke in numbers: six arches of 29 m in a row, 174 m without what leads up to it (the
// city's own building office), the arches 8 m high, a carriageway of 7 m between them and the
// pavements outside, about 15 m in all. Where the piers stand comes from the map: only one way of
// setting them down in steps of 29 m puts every pier between two tracks (gates/hacker.test.ts).
//
// Everything is told in the bridge's own frame: `s` metres north along the road from the southern
// abutment, `t` metres to the right of it (east), and heights as the city counts them.
import type { Pt } from '../../city/geo';

/** The southern bearing on the middle line of the street, and the way north. */
export const SOUTH: Pt = [-2021.149, -382.875];
const [UX, UZ] = [0.1067603, -0.9942848];

export const SPANS = 6;
export const SPAN = 29;
export const LONG = SPANS * SPAN;
/** Three vaults of concrete lead from the last pier to the ramp in the north. */
export const VAULTS = 3;
export const VAULT = 13;
export const NORTH = LONG + 1 + VAULTS * VAULT;

/** Half the width of the carriageway, where the arches stand, and where the pavements end. */
export const ROAD = 3.45;
export const ARCH = 4.0;
export const WALK = 4.42;
export const EDGE = 7.4;
/** Metres the carriageway lies under the pavement. */
export const KERB = 0.12;

/** Heights over the pavement: the tie at head height, the crown of the arch; its bearing below. */
export const TIE = 2.05;
export const CROWN = 7.05;
export const FOOT = -0.95;
/** Metres from the pavement down to the underside of the cross girders. */
export const DEEP = 1.05;

export const at = (s: number, t: number): Pt => [
	SOUTH[0] + UX * s - UZ * t,
	SOUTH[1] + UZ * s + UX * t
];
export const frame = (x: number, z: number): Pt => {
	const [dx, dz] = [x - SOUTH[0], z - SOUTH[1]];
	return [dx * UX + dz * UZ, dz * UX - dx * UZ];
};
/** Which way the bridge runs, as the people's code counts headings: 0 north, clockwise. */
export const HEADING = Math.atan2(UX, -UZ);
/** For matrices: how far a thing that looks north along x is turned. */
export const TURN = Math.atan2(UZ, UX);

/** The street on both sides, from the map: the ramp in the south bends west. */
const LINE: readonly Pt[] = [
	[-2110.83, -211.97],
	[-2100.63, -236.45],
	[-2091.85, -249.81],
	[-2083.08, -260.8],
	[-2075.03, -270.6],
	[-2032.47, -322.39],
	[-2029.27, -328.28],
	[-2027.11, -335.95],
	[-2025.5, -346.32],
	[-2023.01, -366.84],
	at(0, 0),
	at(NORTH, 0),
	[-1993.27, -632.83],
	[-1989.2, -663.94],
	[-1988.45, -676.3]
];
const FROM: number[] = [0];
for (let i = 1; i < LINE.length; i++)
	FROM.push(
		FROM[i - 1]! + Math.hypot(LINE[i]![0] - LINE[i - 1]![0], LINE[i]![1] - LINE[i - 1]![1])
	);
const ZERO = FROM[10]!;

/** Heights of the pavement at points of the street; between them it is a smooth line. */
const LEVELS: readonly Pt[] = [
	[-134, 0.35],
	[-118, 0.72],
	[-60, 1.95],
	[-18, 2.92],
	[0, 3.24],
	[40, 3.6],
	[87, 3.72],
	[134, 3.6],
	[LONG, 3.24],
	[NORTH, 2.02],
	[250, 0.55],
	[276, -0.72],
	[286, -0.98]
];
/** Where the ramps begin and end. */
export const RAMPS = { from: LEVELS[0]![0], to: LEVELS[LEVELS.length - 1]![0] } as const;

export function level(s: number): number {
	const n = LEVELS.length;
	if (s <= RAMPS.from) return LEVELS[0]![1];
	if (s >= RAMPS.to) return LEVELS[n - 1]![1];
	let i = 0;
	while (LEVELS[i + 1]![0] < s) i++;
	const [a, b] = [LEVELS[i]!, LEVELS[i + 1]!];
	const slope = (k: number): number => {
		const [p, q] = [LEVELS[Math.max(k - 1, 0)]!, LEVELS[Math.min(k + 1, n - 1)]!];
		return (q[1] - p[1]) / (q[0] - p[0]);
	};
	const w = b[0] - a[0];
	const u = (s - a[0]) / w;
	const [u2, u3] = [u * u, u * u * u];
	return (
		(2 * u3 - 3 * u2 + 1) * a[1] +
		(u3 - 2 * u2 + u) * w * slope(i) +
		(3 * u2 - 2 * u3) * b[1] +
		(u3 - u2) * w * slope(i + 1)
	);
}

/** The street's own frame, bends included: metres along it and to its right, or null far away. */
export function onStreet(x: number, z: number, reach = EDGE): Pt | null {
	let best: Pt | null = null;
	let least = reach;
	for (let i = 1; i < LINE.length; i++) {
		const [[ax, az], [bx, bz]] = [LINE[i - 1]!, LINE[i]!];
		const long = FROM[i]! - FROM[i - 1]!;
		const [ux, uz] = [(bx - ax) / long, (bz - az) / long];
		const u = Math.min(Math.max((x - ax) * ux + (z - az) * uz, 0), long);
		const off = Math.hypot(x - ax - ux * u, z - az - uz * u);
		if (off > least) continue;
		least = off;
		const side = (z - az) * ux - (x - ax) * uz;
		best = [FROM[i - 1]! + u - ZERO, side < 0 ? -off : off];
	}
	return best;
}

/** A place of the street, `t` to its right, with the way it runs there. */
export function street(s: number, t: number): { x: number; z: number; ux: number; uz: number } {
	const far = s + ZERO;
	let i = 1;
	while (i < LINE.length - 1 && FROM[i]! < far) i++;
	const way = (k: number): Pt => {
		const [a, b] = [LINE[k - 1]!, LINE[k]!];
		const long = FROM[k]! - FROM[k - 1]!;
		return [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
	};
	const own = way(i);
	const u = far - FROM[i - 1]!;
	const long = FROM[i]! - FROM[i - 1]!;
	// The way turns gently from one piece to the next, so kerbs do not cross in the bends.
	const other = u < long / 2 ? way(Math.max(i - 1, 1)) : way(Math.min(i + 1, LINE.length - 1));
	const near = Math.max(0.5 - Math.min(u, long - u) / Math.min(long, 16), 0);
	let [ux, uz] = [own[0] + (other[0] - own[0]) * near, own[1] + (other[1] - own[1]) * near];
	const size = Math.hypot(ux, uz);
	[ux, uz] = [ux / size, uz / size];
	const [ax, az] = LINE[i - 1]!;
	return { x: ax + own[0] * u - uz * t, z: az + own[1] * u + ux * t, ux, uz };
}

/** Whether open space lies under the street here: tracks, or the ways through the vaults. */
export const isBridge = (s: number): boolean => s > 0 && s < NORTH;

/** Where one can see the place from at all, and its middle. */
export const MIDDLE = at(LONG / 2, 0);
