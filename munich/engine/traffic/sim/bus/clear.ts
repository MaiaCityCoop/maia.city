// Keeps a bus clear of the houses and of the trams that come towards it: where the map draws a wall
// or the other track nearer than it is, the bus moves over, no further than it has to.
import type { Pt } from '../../../../city/geo';
import type { BusStreets } from './streets';

export type Blocked = (x: number, z: number, r: number) => boolean;

/** Metres around the middle of a bus without a wall, best first: some gaps leave no more. */
const ROOM = [1.45, 1.2, 0.95];
/** Metres up to the track of trams that meet it. */
const PASS = 2.6;
/** Metres between two places that are tried, and how far it moves over at most: beyond that the
 * way itself leads through a house. */
const TRY = 0.2;
const MOST = 4.2;

/** Metres to the right at every place of a finished way that keep everybody apart. */
export function clearOf(
	line: readonly Pt[],
	dirs: readonly Pt[],
	streets: BusStreets,
	blocked: Blocked,
	slant: number
): Float64Array {
	const n = line.length;
	const [right, left] = [new Float64Array(n), new Float64Array(n)];
	const shut = (i: number, off: number, room: number) => {
		const [p, d] = [line[i]!, dirs[i]!];
		const at: Pt = [p[0] - d[1] * off, p[1] + d[0] * off];
		const meets = streets.track(at, [-d[0], -d[1]]);
		return (meets !== null && Math.abs(meets) < PASS) || blocked(at[0], at[1], room);
	};
	const move = (i: number): number => {
		for (const room of ROOM)
			for (let by = 0; by <= MOST; by += TRY) {
				if (!shut(i, by, room)) return by;
				if (!shut(i, -by, room)) return -by;
			}
		return 0;
	};
	for (let i = 0; i < n; i++) {
		const by = move(i);
		right[i] = Math.max(by, 0);
		left[i] = Math.max(-by, 0);
	}
	// It moves over before the place and back once it has passed.
	for (const one of [right, left]) {
		for (let i = 1; i < n; i++) one[i] = Math.max(one[i]!, one[i - 1]! - slant);
		for (let i = n - 2; i >= 0; i--) one[i] = Math.max(one[i]!, one[i + 1]! - slant);
	}
	return right.map((r, i) => r - left[i]!);
}
