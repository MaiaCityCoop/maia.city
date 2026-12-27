// The ghost train of the Twelve Nights: cars for two go through a dark house of boards, up to a
// gallery over the entrance where everybody sees them for a moment, and down again.
import type { V3 } from '../look/clay';
import { box, type Carrier, fence, flat, type Mate, nook, type Riding, slope } from './kinds';
import { Rails } from './rails';
import { carAt, type Line, onRound, openAt } from './trains';

export const HOUSE = { w: 14, front: 5.5, back: -8.6, high: 6.9, upper: 3.55 } as const;
export const STOP = { x: 1, z: 7, y: 0.42 } as const;
export const ghostKnots: readonly V3[] = [
	[STOP.x, STOP.y, STOP.z],
	[-5, STOP.y, STOP.z],
	[-9, 0.42, 6.4],
	[-11.8, 0.42, 3.4],
	[-12.2, 0.5, -1.6],
	[-10.4, 0.9, -5.6],
	[-5.6, 1.6, -7],
	[0, 2.3, -7],
	[6, 3.05, -7],
	[10.4, 3.5, -5.8],
	[12.3, 3.62, -2],
	[12, 3.62, 2.6],
	[9.2, 3.62, 6],
	[4, 3.62, 6.7],
	[-2, 3.62, 6.7],
	[-6.4, 3.62, 5.4],
	[-8.2, 3.62, 1.6],
	[-6.4, 3.62, -2.2],
	[-2, 3.5, -3.7],
	[3, 2.9, -3.6],
	[7, 1.7, -1.8],
	[7.8, 0.75, 1.4],
	[5.2, 0.45, 3.6],
	[0.6, 0.42, 3],
	[-3.6, 0.42, 1.2],
	[-3.8, 0.42, -1.8],
	[-0.6, 0.42, -2.4],
	[2.6, 0.42, -4],
	[6, 0.42, -5.2],
	[9.6, 0.42, -4.4],
	[12, 0.42, -1.4],
	[12.2, 0.42, 2],
	[10.2, 0.42, 5.8],
	[6, 0.42, STOP.z]
];
let line: Line | undefined;
export const ghostLine = (): Line =>
	(line ??= {
		rails: new Rails(ghostKnots, {
			...{ step: 0.3, soft: 1.1, leans: 0 },
			pace: (v, fall, step, _p, s, long) => {
				if (s < 5) return Math.min(Math.sqrt(2 * 0.6 * s + 0.0004), 1.7);
				// A motor under the floor holds the pace; only the steep bit is quicker.
				const steep = Math.max(fall / step, 0);
				const wish = 1.7 + (steep > 0.2 ? 3.4 * steep : 0);
				const most = Math.sqrt(2 * 0.7 * Math.max(long - s, 0) + 0.0004);
				return Math.min(v + Math.max(Math.min(wish - v, 0.12), -0.1), most);
			}
		}),
		...{ stands: 13, trains: 5, cars: 1, gap: 0 }
	});
export const COUPE = { side: 0.29, up: 0.46, back: -0.18 } as const;
/** The bar both hold on to: over the cushion, and ahead of it, where eyes that look out see it. */
export const HOLD = { up: 0.39, ahead: 0.53 } as const;
export function ghostsRide(): Riding {
	const own = ghostLine();
	const { rails } = own;
	const { side, up, back } = COUPE;
	const list = Array.from({ length: own.trains }, (_, t) => t);
	return {
		...{ name: 'ghosts', kind: 'fair ghosts', sign: 'Rauhnacht' },
		carriers: list.map(
			(t): Carrier => ({
				...{ id: `ghosts ${t}`, at: carAt(own, t, 0), open: openAt(own, t, 3.5) },
				room: nook({
					// Whoever waits on the boards before the house is at its left.
					...{ seat: [side, up, back], size: [1.3, 1.6, 1.7], deep: 0.36, turn: 2.2 },
					doors: [{ at: [0.62, 0.12, back + 0.3], wide: 0.9, side: 1 }]
				})
			})
		),
		mates: list.map(
			(t): Mate => ({
				...{ body: { at: carAt(own, t, 0) }, seat: [-side, up, back], seed: 9300 + t },
				...{ round: (time) => onRound(own, t, time), pose: 'bar', sure: true }
			})
		),
		decks: [flat([-9, 9], [STOP.z + 0.72, 9.4], 0.4), slope([-9, 9], [9.4, 10.2], 0.4, 0)],
		blocks: [
			box([-14.2, 14.2], [HOUSE.back, HOUSE.front], HOUSE.high),
			...fence([14.4, 8.7], [-99, 99]).slice(2, 4)
		],
		numbers: {
			...{ high: 5.2, pace: Math.max(...rails.v), lasts: rails.lap },
			felt: Math.max(...rails.felt)
		},
		holds: {
			hands: { at: [0.16, HOLD.up, HOLD.ahead], way: [1, 0, 0], thick: 0.022 },
			feet: [0.12, -0.33, 0.6]
		},
		way: [
			[STOP.x, 0, 11.4],
			[STOP.x, 0, 10.3],
			[STOP.x, 0.4, 8.6]
		]
	};
}
