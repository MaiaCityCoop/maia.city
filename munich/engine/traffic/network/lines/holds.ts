// Where a tram waits for a knot of points and crossings. Not in a junction in front of it: cars and
// cyclists there would wait for the tram, and the tram in the knot for them, for ever.
import type { Contact } from '../contacts';
import type { Knot } from './rails';

/** A tram that stands closer behind a junction than this has its tail in it. */
const TRAIN = 38;
/** Metres before the first crossing of a junction where the nose of a waiting tram may be. */
const LINE = 2;
/** Metres of a turning in the open after which it comes onto the rails from the side. */
const JOINS = 4;

/** Places in metres of one route, in the order of its knots. */
export type Holds = {
	/** Where a tram waits for each knot. */
	at: number[];
	/** The last knot it has to be given together with each one, as it cannot wait in between. */
	last: number[];
};

type Crossing = { line: number; end: number };
/** The junctions where others cross a track or join it: where a tram may wait before each, and
 * where it is through. */
function crossingsOf(list: Contact[], junctionOf: (path: number) => number): Crossing[] {
	const all: Crossing[] = [];
	const last = new Map<number, Crossing>();
	for (const c of list) {
		const junction = junctionOf(c.path);
		// Who only follows the track waits behind the tram. Who joins it from the side waits in the
		// junction, and all who have to pass there wait for them.
		if (junction < 0 || (c.same && c.p0 < JOINS)) continue;
		const was = last.get(junction);
		// A loop may pass one junction twice.
		if (was && c.t0 < was.end + TRAIN) {
			was.end = Math.max(was.end, c.t1);
			continue;
		}
		const crossing = { line: c.t0 - LINE, end: c.t1 };
		last.set(junction, crossing);
		all.push(crossing);
	}
	return all;
}

export function holdsOf(
	knots: Knot[],
	list: Contact[],
	stops: number[],
	junctionOf: (path: number) => number
): Holds {
	const crossings = crossingsOf(list, junctionOf);
	const at = knots.map(({ from }) => {
		let hold = from;
		for (const { line, end } of crossings.toReversed()) {
			if (line >= hold || end + TRAIN < hold) continue;
			// At a stop in between it stands anyway.
			if (stops.some((s) => s > line && s < hold + 0.5)) break;
			hold = line;
		}
		return hold;
	});
	for (let k = at.length - 2; k >= 0; k--) at[k] = Math.min(at[k]!, at[k + 1]!);
	const last = knots.map((_, k) => k);
	for (let k = knots.length - 2; k >= 0; k--)
		if (at[k + 1]! < knots[k]!.to + TRAIN) last[k] = last[k + 1]!;
	return { at, last };
}
