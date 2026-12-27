// The swing boats: two people face each other and drive theirs higher with their knees, until the
// brake comes up under the keel. Every boat has its own turn, so one always waits.
import { type Body, box, type Carrier, flat, type Mate, nook, type Riding, slope } from './kinds';
import { G, soft, within } from './pace';

export const BOATS = { pivot: 6.2, keel: 5.1, each: 3.2, count: 7, floor: 0.5 } as const;
const [CYCLE, STANDS] = [98, 24] as const;
const GOES = CYCLE - STANDS;
/** Thirty half swings while it goes: a pendulum of five metres takes that long. */
const BEAT = (30 * Math.PI) / GOES;
const HIGH = [0.98, 0.9, 1.02, 0.92, 0.96, 0.89, 1.04] as const;

const own = (k: number, time: number): number => within(time + (k * CYCLE) / BOATS.count, CYCLE);
export function swingOf(k: number, time: number): number {
	const t = own(k, time) - STANDS;
	if (t < 0) return 0;
	return HIGH[k]! * soft(t / 38) * soft((GOES - t) / 17) * Math.sin(BEAT * t);
}
export const boatAt =
	(k: number): Body['at'] =>
	(time, out) =>
		out.makeRotationX(-swingOf(k, time)).setPosition((k - 3) * BOATS.each, BOATS.pivot, 0);

/** The cushions: metres from the pivot down, and from the middle to either end. */
export const BENCH = { up: -BOATS.keel + 0.62, out: 1.02 } as const;
export function boatsRide(): Riding {
	const list = Array.from({ length: BOATS.count }, (_, k) => k);
	const pace = Math.max(...HIGH) * BEAT * BOATS.keel;
	return {
		...{ name: 'boats', kind: 'fair boat', sign: 'Schiffschaukel' },
		carriers: list.map(
			(k): Carrier => ({
				...{ id: `boat ${k}`, at: boatAt(k) },
				open: (time) => {
					const t = own(k, time);
					return t > 0.5 && t < STANDS - 4;
				},
				room: nook({
					...{ seat: [0, BENCH.up, -BENCH.out], size: [0.95, 1.8, 3.9], turn: 1.9 },
					doors: [
						{ at: [0.4, -BOATS.keel + 0.25, -0.5], wide: 0.9, side: 1, takes: 2.6 },
						{ at: [-0.4, -BOATS.keel + 0.25, -0.5], wide: 0.9, side: -1, takes: 2.6 }
					]
				})
			})
		),
		mates: list.map(
			(k): Mate => ({
				body: { at: boatAt(k) },
				...{ seat: [0, BENCH.up, BENCH.out], face: Math.PI, seed: 4000 + k, sure: true },
				...{ round: (time) => Math.floor((time + (k * CYCLE) / 7 - 8) / CYCLE), pose: 'rods' }
			})
		),
		decks: [flat([-13.5, 13.5], [-5.5, 5.5], BOATS.floor), slope([-13, 13], [5.5, 6.7], 0.5, 0)],
		blocks: [
			box([-13.2, 13.2], [-5, -4.7], 7),
			...Array.from({ length: 8 }, (_, k) => {
				const x = -11.2 + k * 3.2;
				return [box([x - 0.1, x + 0.1], [2.3, 2.7], 2), box([x - 0.1, x + 0.1], [-2.7, -2.3], 2)];
			}).flat()
		],
		numbers: {
			...{ high: BOATS.pivot - Math.cos(HIGH[6]) * (BOATS.keel - 0.6), pace },
			...{ lasts: CYCLE - 6, felt: 1 + (pace * pace) / BOATS.keel / G }
		},
		holds: {
			hands: { at: [0.335, 0.42, 0.196], way: [-0.034, 1, 0.183], thick: 0.016 },
			feet: [0.14, -0.42, 0.42]
		},
		way: [
			[-1.1, 0, 8.4],
			[-1.1, 0, 6.9],
			[-1.1, 0.5, 3.4],
			[-1.1, 0.5, 0]
		]
	};
}
