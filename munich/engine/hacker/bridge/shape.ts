// The line of one arch, told in shares of its span: two curved chords that stand on one bearing at
// each end, a metre apart at the crown, and a straight tie between them at head height.
import { CROWN, FOOT, SPAN, TIE } from '../plan';

/** Pieces of lattice in one arch; hangers go down at every second node. */
export const BAYS = 16;
export const BAY = SPAN / BAYS;
/** Width of the chords across the bridge: broad enough to sit on. */
export const BENCH = 0.62;
/** Metres from the bearing to where the arch is higher than a head. */
export const FEET = 2.6;
/** The plate that closes the gap between two arches over a pier: half its length and its height. */
export const SADDLE = 1.3;
export const SEAT = 0.46;
/** Metres between the chords, upright, at the crown and at the bearing. */
const DEPTH = { crown: 1.0, foot: 0.62 } as const;

const parabola = (u: number) => 4 * u * (1 - u);
/** Heights over the pavement of the upper and the lower chord. */
export const upper = (u: number): number => FOOT + (CROWN - FOOT) * parabola(u);
export const lower = (u: number): number =>
	upper(u) - DEPTH.foot - (DEPTH.crown - DEPTH.foot) * Math.sin(Math.PI * u);
/** Shares of the span at which the lower chord crosses the tie. */
export const tieEnds = (): [number, number] => {
	let [a, b] = [0, 0.5];
	for (let i = 0; i < 40; i++) {
		const m = (a + b) / 2;
		if (lower(m) < TIE) a = m;
		else b = m;
	}
	return [a, 1 - a];
};
