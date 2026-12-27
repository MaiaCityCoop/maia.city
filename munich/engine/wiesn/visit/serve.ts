// The waitress who brings the walker's litre: from the aisle to the end of their bench and back,
// through nobody and nothing (the plan's own way to the place). She is one more on the rounds of the
// hall (inside/life/rounds.ts) whose round is written anew for every order.
import { floorAt, type Hall, type Place, type Pt, PORCH, wayTo } from '../inside/plan';
import { STEP } from '../inside/measure';
import { ROUND, SLOT } from '../inside/life/clips';

/** Samples of her round, metres from one to the next, and metres a second: whole laps in a round
 * of the hall's clock, like everybody else's. */
export const LAP = { count: 160, step: 0.5, laps: 15 } as const;
const LONG = LAP.count * LAP.step;
export const PACE = (LONG * LAP.laps) / ROUND;
/** Metres before the table from which on she is there. */
const FROM = 21;

export type Service = {
	hall: Hall;
	/** Where she is at each half metre: the hall's own x, y, z. */
	at: (readonly [number, number, number])[];
	/** The number of the first of them on her round. */
	first: number;
	/** City seconds: she sets out, puts the glass down, has gone. */
	begins: number;
	comes: number;
	ends: number;
};

/** A way as points evenly apart, the last one included. */
export function paced(way: readonly Pt[], each: number): Pt[] {
	const out: Pt[] = [];
	const back = [...way].reverse();
	let left = 0;
	for (let i = 1; i < back.length; i++) {
		const [a, b] = [back[i - 1]!, back[i]!];
		const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
		let s = left;
		for (; s < long; s += each)
			out.push([a[0] + ((b[0] - a[0]) * s) / long, a[1] + ((b[1] - a[1]) * s) / long]);
		left = s - long;
	}
	return out.reverse();
}

/** The hall's own clock, as inside/life/when.ts has it. */
const clockOf = (hall: number, time: number): number =>
	(((time + hall * 5 * SLOT) % ROUND) + ROUND) % ROUND;

export function serviceFor(hall: Hall, place: Place, time: number): Service {
	const all = paced(wayTo(hall, place), LAP.step);
	// Not out of the porch: she comes from inside.
	const way = all.slice(
		Math.max(
			all.findIndex(([, z]) => z < -PORCH - 1),
			0
		)
	);
	const there = way.slice(-Math.round(FROM / LAP.step) - 1);
	let y = floorAt(hall, ...feet(there, there.length - 1, place.y + STEP)) ?? place.y;
	const up = there
		.map((_, i) => {
			const k = there.length - 1 - i;
			y = floorAt(hall, ...feet(there, k, y + STEP)) ?? y;
			return y;
		})
		.reverse();
	const come = there.map(([x, z], i) => [x, up[i]!, z] as const);
	const at = [...come, ...come.slice(0, -1).reverse()];
	const gone = (PACE * clockOf(hall.n, time)) % LONG;
	const first = Math.floor(gone / LAP.step) + 1;
	const when = (k: number) => time + ((first + k) * LAP.step - gone) / PACE;
	return {
		...{ hall, at, first: first % LAP.count },
		...{ begins: when(0), comes: when(come.length - 1), ends: when(at.length - 1) }
	};
}
const feet = (way: readonly Pt[], k: number, y: number): [number, number, number] => [
	way[k]![0],
	y,
	way[k]![1]
];

/**
 * Writes her way into the table of ways: four numbers a sample, the city's x, y, z and heading.
 * `put` brings the hall's metres to the city's.
 */
export function writes(
	{ at, first }: Service,
	into: Float32Array,
	start: number,
	put: (x: number, y: number, z: number) => readonly [number, number, number]
): void {
	const city = at.map((p) => put(...p));
	for (let k = 0; k < LAP.count; k++) {
		const i = Math.min(k, city.length - 1);
		const [a, b] = [city[Math.max(i - 1, 0)]!, city[Math.min(i + 1, city.length - 1)]!];
		// Where she turns round the way back begins.
		const [dx, dz] =
			Math.hypot(b[0] - a[0], b[2] - a[2]) > 0.01 ? [b[0] - a[0], b[2] - a[2]] : [1, 0];
		into.set([...city[i]!, Math.atan2(dx, -dz)], (start + ((first + k) % LAP.count)) * 4);
	}
}
