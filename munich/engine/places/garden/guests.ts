// The garden's people: guests on the benches, queues at the counters with somebody behind each,
// and the brass band on the tower's first floor.
import { place } from '../../lake/seehaus/plan';
import { type Person, someone } from '../../people/crowd';
import { chance } from '../../people/random';
import { lookOf } from '../../people/wardrobe';
import { made } from '../../render/queue';
import { type Hut, HUTS, TOWER } from '../site';
import type { Seat } from './plan';

const SEED = 7_000_000;

/** One in four has the mug in hand, a few laugh, the rest talk or listen. */
export function doingOf(seat: Seat): 'dine' | 'talk' | 'rest' | 'sit' {
	const luck = chance(seat.seed, 21);
	if (seat.child) return luck < 0.5 ? 'sit' : 'talk';
	return luck < 0.27 ? 'dine' : luck < 0.52 ? 'talk' : luck < 0.68 ? 'rest' : 'sit';
}
/** Small people sit a little higher, so that their elbows come to lie on the boards. */
const lift = (scale: number, child: boolean): number =>
	child ? 0.475 - 0.46 * scale : 0.822 - 0.805 * scale;

function guest(seat: Seat): Person {
	const one = someone(seat.seed + SEED, {
		...{ x: seat.x, z: seat.z, heading: seat.heading, rank: seat.rank },
		...{ kind: seat.child ? 'child' : 'adult', doing: doingOf(seat) },
		...{ place: 'table', seated: true }
	});
	return { ...one, y: lift(lookOf(one, 'summer').scale, seat.child) };
}

/** From a hut's own frame to the city's: `u` along it, `v` out of the wall that sells. */
export function before(h: Hut, side: 1 | -1, u: number, v: number): readonly [number, number] {
	return place({ x: h.x, z: h.z, turn: h.turn }, u, side * (h.deep + v));
}

/** What the hands of somebody who waits do. */
const ARMS = ['', '', 'pockets', 'phone', 'folded', 'behind', 'strap'];
function atTheCounters(): Person[] {
	const out: Person[] = [];
	HUTS.forEach((h, n) =>
		h.sells.forEach((side, k) => {
			const heading = h.turn + (side > 0 ? 0 : Math.PI);
			const lines = h.kind === 'hall' ? 4 : h.kind === 'stall' ? 2 : 1;
			for (let l = 0; l < lines; l++) {
				const seed = SEED + 900_000 + ((n * 2 + k) * 8 + l) * 32;
				const u = ((l + 0.5) / lines - 0.5) * h.long * 1.7;
				const [bx, bz] = before(h, side, u + 0.25, -0.75);
				out.push(
					someone(seed + 20, {
						...{ x: bx, z: bz, heading: heading + Math.PI, rank: 0.02 },
						...{ doing: 'stand', arms: 'push', place: 'table' }
					})
				);
				const long = 1 + Math.floor(chance(seed, 6) * 4.4);
				for (let i = 0; i < long; i++) {
					const [x, z] = before(
						...([h, side] as const),
						u + (chance(seed + i, 7) - 0.5) * 0.5,
						0.95 + i * 0.78 + chance(seed + i, 8) * 0.2
					);
					out.push(
						someone(seed + i, {
							...{ x, z, heading: heading + (chance(seed + i, 9) - 0.5) * 0.7 },
							...{ rank: 0.08 + 0.17 * i, place: 'table' },
							...{ doing: 'stand', arms: ARMS[Math.floor(chance(seed + i, 10) * ARMS.length)]! }
						})
					);
				}
			}
		})
	);
	return out;
}

/** Metres from the ground to the floor the band sits on. */
export const STAGE = 7.02;
/** Who plays what: turned out over the railing in a half ring, the low brass at the ends. */
export type Player = { x: number; z: number; heading: number; plays: 'tuba' | 'horn' | 'trumpet' };
export const BAND: readonly Player[] = Array.from({ length: 9 }, (_, n) => {
	const a = 0.35 + (n - 4) * 0.3;
	const r = 4.55;
	return {
		x: TOWER.x + Math.cos(a) * r,
		z: TOWER.z + Math.sin(a) * r,
		heading: a + Math.PI / 2,
		plays: n === 0 || n === 8 ? 'tuba' : n % 2 ? 'trumpet' : 'horn'
	};
});

function band(): Person[] {
	return BAND.map(({ x, z, heading }, n) =>
		someone(SEED + 990_000 + n, {
			...{ x, z, y: STAGE, heading, rank: 0.12, doing: 'sit', arms: 'photo' },
			...{ place: 'table', seated: true }
		})
	);
}

/** A hundred of them at a time. */
export function* gathering(seats: readonly Seat[]): Generator<void, Person[]> {
	const out: Person[] = [];
	for (const [i, seat] of seats.entries()) {
		out.push(guest(seat));
		if (i % 100 === 99) yield;
	}
	return [...out, ...atTheCounters(), ...band()];
}
export const inTheGarden = (seats: readonly Seat[]): Person[] => made(gathering(seats));
