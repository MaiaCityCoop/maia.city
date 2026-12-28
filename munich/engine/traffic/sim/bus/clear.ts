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
const BOTH: readonly number[] = [1, -1];
/** How far it has to go on one side; a side that is shut at one place is no way round. */
const farthest = (moves: readonly number[]) =>
	Math.max(...moves.map((by) => Math.abs(by) || MOST * 2));

/** Metres to the right at every place of a finished way that keep everybody apart. */
export function* clearOf(
	line: readonly Pt[],
	dirs: readonly Pt[],
	streets: BusStreets,
	blocked: Blocked,
	slant: number
): Generator<void, Float64Array> {
	const n = line.length;
	const [right, left] = [new Float64Array(n), new Float64Array(n)];
	const shut = (i: number, off: number, room: number) => {
		const [p, d] = [line[i]!, dirs[i]!];
		const at: Pt = [p[0] - d[1] * off, p[1] + d[0] * off];
		const meets = streets.track(at, [-d[0], -d[1]]);
		return (meets !== null && Math.abs(meets) < PASS) || blocked(at[0], at[1], room);
	};
	const move = (i: number, sides = BOTH): number => {
		for (const room of ROOM)
			for (let by = 0; by <= MOST; by += TRY)
				for (const side of sides) if (!shut(i, by * side, room)) return by * side;
		return 0;
	};
	for (let i = 0; i < n; i++) {
		if (i % 32 === 31) yield;
		const moves: number[] = [];
		for (let by = move(i); by; by = i + moves.length < n ? move(i + moves.length) : 0)
			moves.push(by);
		const [one, other] = [1, -1].map((side) => moves.map((_, k) => move(i + k, [side])));
		const mixed = moves.some((by) => by > 0) && moves.some((by) => by < 0);
		// Half round a thing on the left and half on the right would lead through its middle.
		const taken = mixed ? (farthest(one!) <= farthest(other!) ? one! : other!) : moves;
		taken.forEach((by, k) => {
			right[i + k] = Math.max(by, 0);
			left[i + k] = Math.max(-by, 0);
		});
		i += moves.length;
	}
	// It moves over before the place and back once it has passed.
	for (const one of [right, left]) {
		for (let i = 1; i < n; i++) one[i] = Math.max(one[i]!, one[i - 1]! - slant);
		for (let i = n - 2; i >= 0; i--) one[i] = Math.max(one[i]!, one[i + 1]! - slant);
	}
	return right.map((r, i) => r - left[i]!);
}
