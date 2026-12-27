// The ways of those who walk in a hall, waitresses above all: the plan's closed rounds with their
// corners cut, as samples every half metre, and who is on them. Everybody on a round has the same
// pace and is back at the start when the hall's clock is, so nobody ever runs into anybody.
import type { Matrix4 } from 'three';
import { type Hall, type Pt, roundsOf } from '../plan';
import { FLOOR } from '../measure';
import { luck } from '../tables';
import { LAP, PACE } from '../../visit/serve';
import { ROUND } from './clips';

export type Walker = {
	start: number;
	count: number;
	step: number;
	offset: number;
	pace: number;
	side: number;
	clip: 'laden' | 'tray' | 'stroll';
	rank: number;
	/** She who brings the walker what they have ordered: visit/serve.ts writes her way. */
	serves?: boolean;
};
export type Rounds = { at: number[]; walkers: Walker[] };

const EACH = 0.5;
/** Metres between two on a round. */
const APART = 7.5;

/** Cuts every corner twice: nobody turns on the spot with ten glasses. */
function cut(way: readonly Pt[]): Pt[] {
	let out = [...way];
	for (let k = 0; k < 2; k++)
		out = out.flatMap((a, i): Pt[] => {
			const b = out[(i + 1) % out.length]!;
			const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
			const t = Math.min(0.25, (k ? 0.35 : 0.9) / Math.max(long, 0.01));
			const at = (s: number): Pt => [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s];
			return [at(t), at(1 - t)];
		});
	return out;
}

/** The same way as points evenly apart. */
export function evenly(way: readonly Pt[], each = EACH): { at: Pt[]; step: number } {
	const legs = way.map((a, i) => {
		const b = way[(i + 1) % way.length]!;
		return Math.hypot(b[0] - a[0], b[1] - a[1]);
	});
	const long = legs.reduce((a, b) => a + b, 0);
	const n = Math.max(Math.round(long / each), 3);
	const at: Pt[] = [];
	let [i, gone] = [0, 0];
	for (let k = 0; k < n; k++) {
		const want = (k / n) * long;
		while (gone + legs[i]! < want && i < way.length - 1) gone += legs[i++]!;
		const s = legs[i]! ? (want - gone) / legs[i]! : 0;
		const [a, b] = [way[i]!, way[(i + 1) % way.length]!];
		at.push([a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s]);
	}
	return { at, step: long / n };
}

/** From a hall's own metres to the city's. */
export function cityOf({ elements: e }: Matrix4, x: number, z: number): Pt {
	return [e[0]! * x + e[8]! * z + e[12]!, e[2]! * x + e[10]! * z + e[14]!];
}

export function roundsFor(h: Hall, place: Matrix4): Rounds {
	const land = place.elements[13]!;
	const out: Rounds = { at: [], walkers: [] };
	roundsOf(h).forEach((way, r) => {
		const { at, step } = evenly(cut(way));
		const start = out.at.length / 4;
		const city = at.map(([x, z]) => cityOf(place, x, z));
		city.forEach(([x, z], i) => {
			const [a, b] = [city[(i + city.length - 1) % city.length]!, city[(i + 1) % city.length]!];
			out.at.push(x, land + FLOOR, z, Math.atan2(b[0] - a[0], -(b[1] - a[1])));
		});
		const long = at.length * step;
		// Whole laps in a round of the clock, at about one metre and ten a second.
		const pace = (long * Math.max(Math.round((ROUND * 1.1) / long), 1)) / ROUND;
		const n = Math.floor(long / APART);
		for (let i = 0; i < n; i++) {
			const roll = luck(h.n, r, i + 70);
			const kind = roll < 0.42 ? 'laden' : roll < 0.62 ? 'tray' : 'stroll';
			out.walkers.push({
				...{ start, count: at.length, step, pace, clip: kind },
				offset: ((i + 0.3 * luck(h.n, r, i + 170)) * long) / n,
				side: kind === 'laden' ? 0 : (luck(h.n, r, i + 270) - 0.5) * 0.3,
				rank: kind === 'stroll' ? 0.25 + 0.6 * luck(h.n, r, i + 370) : i % 2 ? 0.3 : 0.02
			});
		}
	});
	// One more, who is only there when the walker has ordered.
	const start = out.at.length / 4;
	for (let i = 0; i < LAP.count; i++) out.at.push(...out.at.slice(0, 4));
	const own = { start, count: LAP.count, step: LAP.step, offset: 0, pace: PACE, side: 0 };
	out.walkers.push({ ...own, clip: 'laden', rank: 2, serves: true });
	return out;
}
