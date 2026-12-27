// Whatever runs on rails and stops at a platform: the trains of the coaster, the logs of the
// flume, the cars of the ghost train. Each goes one lap and waits for its next guests.
import {
	type Body,
	box,
	type Carrier,
	fence,
	flat,
	type Mate,
	nook,
	type Riding,
	slope,
	slopeX
} from './kinds';
import { coasterRails, STATION } from './coaster';
import { flumeRails, QUAY } from './flume';
import { luck, within } from './pace';
import type { Rails } from './rails';

export type Line = {
	rails: Rails;
	/** Seconds one stands at the platform, trains on the line, cars in each and from car to car. */
	stands: number;
	trains: number;
	cars: number;
	gap: number;
};
export const cycleOf = ({ rails, stands }: Line): number => rails.lap + stands;
/** Seconds since train `t` came to a stand at the platform. */
export const sinceStop = (line: Line, t: number, time: number): number => {
	const cycle = cycleOf(line);
	return within(time + (t * cycle) / line.trains, cycle);
};
/** Metres of its middle from the platform. */
export const gone = (line: Line, t: number, time: number): number =>
	line.rails.at(sinceStop(line, t, time) - line.stands);
export const carAt =
	(line: Line, t: number, car: number): Body['at'] =>
	(time, out) =>
		line.rails.place(gone(line, t, time) + ((line.cars - 1) / 2 - car) * line.gap, out);
export const onRound = (line: Line, t: number, time: number): number => {
	const cycle = cycleOf(line);
	return Math.floor((time + (t * cycle) / line.trains - 7) / cycle);
};
export const openAt =
	(line: Line, t: number, shuts = 4.5): Carrier['open'] =>
	(time) => {
		const s = sinceStop(line, t, time);
		return s > 0.6 && s < line.stands - shuts;
	};
const list = (n: number): number[] => Array.from({ length: n }, (_, i) => i);

let coasterLineOf: Line | undefined;
export const coasterLine = (): Line =>
	(coasterLineOf ??= { rails: coasterRails(), stands: 25, trains: 2, cars: 5, gap: 2.55 });
/** The seats of a car: to the left, over the rails, ahead of its middle. */
export const CAR_SEATS = [
	[0.3, 0.52, 0.42],
	[-0.3, 0.52, 0.42],
	[0.3, 0.52, -0.62],
	[-0.3, 0.52, -0.62]
] as const;
/** Which seats stay free: the very first row, one in the middle, one at the end. */
const KEPT: readonly (readonly [car: number, seat: number])[] = [
	[0, 1],
	[2, 1],
	[4, 3]
];
export function coasterRide(): Riding {
	const line = coasterLine();
	const { rails } = line;
	const carriers: Carrier[] = [];
	const mates: Mate[] = [];
	for (const t of list(line.trains))
		for (const car of list(line.cars)) {
			const at = carAt(line, t, car);
			CAR_SEATS.forEach((seat, k) => {
				if (KEPT.some(([c, s]) => c === car && s === k)) {
					carriers.push({
						...{ id: `coaster ${t} ${car} ${k}`, at, open: openAt(line, t) },
						room: nook({
							...{ seat, size: [1.35, 1.7, 2.4], turn: 1.5, deep: 0.36 },
							doors: [{ at: [-0.62, 0.2, seat[2] + 0.12], wide: 0.7, side: -1 }]
						})
					});
					return;
				}
				mates.push({
					...{ body: { at }, seat, seed: 5000 + t * 100 + car * 8 + k, pose: 'bar' },
					round: (time) => onRound(line, t, time),
					cheers: (time) => {
						const s = gone(line, t, time);
						return s > 58 && s < rails.long - 60 && luck(car, k, t) < 0.55;
					}
				});
			});
		}
	const { x, z, long, y } = STATION;
	const high = y + 0.2;
	const deck: [number, number] = [x - long / 2, x + long / 2 + 1.5];
	return {
		...{ name: 'coaster', kind: 'fair coaster', sign: 'Wilder Föhn', carriers, mates },
		decks: [
			flat(deck, [z - 4.6, z - 0.72], high),
			slopeX([deck[1], deck[1] + 5], [z - 4.6, z - 2.2], high, 0)
		],
		blocks: [
			...fence([44.6, 27], [41, 44.6]),
			box([deck[0] - 0.1, deck[0]], [z - 4.6, z - 0.8], high + 1.1, high),
			box(deck, [z - 4.75, z - 4.6], high + 1.1, 0)
		],
		numbers: {
			...{ high: Math.max(...rails.spots.map((s) => s.p.y)) + 0.5, pace: Math.max(...rails.v) },
			...{ lasts: rails.lap, felt: Math.max(...rails.felt) }
		},
		holds: {
			hands: { at: [0.15, 0.26, 0.4], way: [1, 0, 0], thick: 0.018 },
			feet: [0.12, -0.34, 0.62]
		},
		way: [
			[43, 0, 29],
			[43, 0, 20],
			[43, 0, z - 3.4],
			[deck[1] + 4.6, 0, z - 3.4],
			[deck[1] - 1, high, z - 3.4],
			[x + 5.6, high, z - 1.8]
		]
	};
}

let flumeLineOf: Line | undefined;
export const flumeLine = (): Line =>
	(flumeLineOf ??= { rails: flumeRails(), stands: 12.5, trains: 5, cars: 1, gap: 0 });
/** Three behind each other, astride a bench of the log. */
export const LOG_SEATS = [
	[0, 0.5, 0.92],
	[0, 0.5, 0.05],
	[0, 0.5, -0.82]
] as const;
/** The bar before every seat of a log, over its cushion. */
export const LOG_BAR = { up: 0.35, ahead: 0.52 } as const;
export function flumeRide(): Riding {
	const line = flumeLine();
	const { rails } = line;
	const carriers: Carrier[] = [];
	const mates: Mate[] = [];
	for (const t of list(line.trains)) {
		const at = carAt(line, t, 0);
		LOG_SEATS.forEach((seat, k) => {
			if (k === (t % 2 ? 1 : 0)) {
				carriers.push({
					...{ id: `flume ${t}`, at, open: openAt(line, t, 3.5) },
					room: nook({
						...{ seat, size: [1.2, 1.7, 3.2], turn: 2, deep: 0.36 },
						doors: [{ at: [0.6, 0.55, seat[2]], wide: 0.8, side: 1, takes: 2.4 }]
					})
				});
				return;
			}
			mates.push({
				...{ body: { at }, seat, seed: 6000 + t * 8 + k, pose: 'bar' },
				round: (time) => onRound(line, t, time),
				cheers: (time) => {
					const s = rails.paceAt(gone(line, t, time));
					return s > 5 && k === 2;
				}
			});
		});
	}
	const { x, z, y, long } = QUAY;
	return {
		...{ name: 'mouse', kind: 'fair flume', sign: 'Wildbach', carriers, mates },
		decks: [
			flat([x - long / 2, x + long / 2], [z + 1.05, z + 3.6], y),
			slope([x - 2, x + 2], [z + 3.6, z + 6.6], y, 0)
		],
		blocks: [
			...fence([33, 21.8], [x - 3, x + 3]),
			box([x - long / 2, x - 2], [z + 3.6, z + 3.7], y + 1.1, 0),
			box([x + 2, x + long / 2], [z + 3.6, z + 3.7], y + 1.1, 0)
		],
		numbers: {
			...{ high: Math.max(...rails.spots.map((s) => s.p.y)) + 0.5, pace: Math.max(...rails.v) },
			...{ lasts: rails.lap, felt: Math.max(...rails.felt) }
		},
		holds: {
			hands: { at: [0.17, LOG_BAR.up, LOG_BAR.ahead], way: [1, 0, 0], thick: 0.02 },
			feet: [0.13, -0.33, 0.5]
		},
		way: [
			[x, 0, 24],
			[x, 0, z + 6.7],
			[x, y, z + 2.6],
			[x, y, z + 1.9]
		]
	};
}
