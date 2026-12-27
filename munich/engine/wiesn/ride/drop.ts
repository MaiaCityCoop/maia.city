// The drop tower: slowly up and once round, a look over the city, and then nothing holds the ring
// but the air, until magnets catch it sixteen metres over the ground.
import {
	type Body,
	box,
	type Carrier,
	fence,
	type Mate,
	nook,
	type Riding,
	round,
	slope
} from './kinds';
import { G, run, soft, TAU, within } from './pace';

export const DROP = 48;
const [LOW, HIGH, CATCH] = [0.95, DROP - 3, 16.5] as const;
const [STANDS, CLIMBS, WAITS, CYCLE] = [20, 21, 3.8, 52] as const;
const FALLS = Math.sqrt((2 * (HIGH - CATCH)) / G);
const SPEED = G * FALLS;
const BRAKES = (2 * (CATCH - LOW)) / SPEED;
export const TOWER = {
	cycle: CYCLE,
	falls: STANDS + CLIMBS + WAITS,
	deck: LOW,
	seats: 16
} as const;

/** Metres of the ring over the ground. */
export function dropHeight(time: number): number {
	const t = within(time, CYCLE) - STANDS;
	if (t < 0) return LOW;
	if (t < CLIMBS + WAITS) return LOW + run(t, CLIMBS, HIGH - LOW, 3);
	const fall = t - CLIMBS - WAITS;
	if (fall < FALLS) return HIGH - (G * fall * fall) / 2;
	const left = Math.max(1 - (fall - FALLS) / BRAKES, 0);
	return LOW + (CATCH - LOW) * left * left;
}
/** Once round on the way up, so that everybody sees all of the city. */
export const facing = (time: number): number =>
	run(within(time, CYCLE) - STANDS - 1, CLIMBS - 2, TAU, 4);

/** The middle of a cushion: metres from the mast, and over the ring's own foot. */
export const CHAIR = { out: 2.5, up: 0.55 } as const;
export const chairAt =
	(k: number): Body['at'] =>
	(time, out) => {
		const a = facing(time) + (k / TOWER.seats) * TAU;
		return out
			.makeRotationY(a)
			.setPosition(Math.sin(a) * CHAIR.out, dropHeight(time) + CHAIR.up, Math.cos(a) * CHAIR.out);
	};
/** Whether the ring is let go now, and nobody has a hand left for the bar. */
export const falling = (time: number): boolean => {
	const t = within(time, CYCLE) - TOWER.falls;
	return t > -0.7 && t < FALLS + BRAKES + 0.5;
};

export function dropRide(): Riding {
	const seats = Array.from({ length: TOWER.seats }, (_, k) => k);
	const roundOf = (time: number) => Math.floor((time - 6) / CYCLE);
	return {
		...{ name: 'drop', kind: 'fair drop', sign: 'Freier Fall' },
		carriers: seats
			.filter((k) => k % 4 === 0)
			.map(
				(k): Carrier => ({
					...{ id: `drop ${k}`, at: chairAt(k) },
					open: (time) => {
						const t = within(time, CYCLE);
						return t > 0.6 && t < STANDS - 5;
					},
					room: nook({
						...{ seat: [0, 0, 0], size: [0.8, 1.7, 0.9], deep: 0.5, turn: 1.7 },
						doors: [{ at: [0, -0.55, 0.42], wide: 0.7, side: 1, turn: 0 }]
					})
				})
			),
		mates: seats
			.filter((k) => k % 4)
			.map(
				(k): Mate => ({
					...{ body: { at: chairAt(k) }, seat: [0, 0, 0], seed: 3000 + k, round: roundOf },
					...{ pose: 'bar', cheers: (time) => falling(time) && k % 3 !== 0 }
				})
			),
		decks: [round(5.4, LOW, 1.9), slope([-1.8, 1.8], [5.3, 7.4], LOW, 0)],
		blocks: [box([-1.9, 1.9], [-1.9, 1.9], DROP), ...fence([8.4, 8.4], [-2, 2])],
		numbers: { high: DROP, pace: SPEED, lasts: CYCLE - 6, felt: 1 + SPEED / BRAKES / G },
		holds: {
			hands: { at: [0.13, 0.4, 0.27], way: [0, 1, 0], thick: 0.016 },
			feet: [0.12, -0.44, 0.36]
		},
		way: [
			[0, 0, 10],
			[0, 0, 7.6],
			[0, LOW, 4.4],
			[0, LOW, 3.9]
		]
	};
}
/** How far the bows over the shoulders are up, 0 to 1. */
export function lifted(time: number): number {
	const t = within(time, CYCLE);
	return Math.min(soft((t - 0.2) / 1.1), soft((STANDS - 2.6 - t) / 1.4));
}
