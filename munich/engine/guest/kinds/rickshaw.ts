// A bicycle rickshaw: a bench for two under a small roof behind whoever pedals. It comes in the
// place of a bicycle that nobody sees, and keeps to where bicycles ride.
import { BIKE } from '../../traffic/network/lanes';
import { saddle, type Taker } from './taker';

/** Metres; the back wheels are 1.05 m apart, the bench lies between them. */
export const RICKSHAW = { length: 2.62, width: 1.12, height: 1.98, nose: 0.34, base: 1.84 };
export const BENCH = { up: 0.68, ahead: -0.72 };

const room = saddle(
	RICKSHAW,
	{ at: [-0.24, BENCH.up, BENCH.ahead], face: 0, sit: true, eye: 0.77, turn: 1.9 },
	[
		{
			...{ at: [-RICKSHAW.width / 2, 0.36, BENCH.ahead + 0.42], wide: 0.95, side: -1 },
			...{ high: 1.4, takes: 1.7 }
		}
	]
);

export const rickshaw: Taker = {
	kind: 'rickshaw',
	from: ['bike', 'cargo'],
	stranger: true,
	willing: 0.8,
	opens: 0.5,
	settles: 1,
	leans: false,
	body: () => ({ ...RICKSHAW, use: BIKE, top: 5 }),
	room: () => room
};
