// On the rack of somebody's bicycle, legs to both sides, looking past a shoulder; on a cargo bike
// one sits in the box in front and sees the street come.
import { BIKE } from '../../traffic/network/lanes';
import { SIZE } from '../../traffic/sim/kinds';
import type { Way } from '../offer';
import { saddle, type Taker } from './taker';

const from = (ahead: number): Way[] => [
	{ at: [-0.3, 0.1, ahead], wide: 0.9, side: -1, takes: 1.6 }
];
/** A head's width to the left of the middle, or there would be nothing but a back to see. */
const rack = saddle(
	SIZE.bike,
	{ at: [0.17, 0.76, -0.62], face: -0.12, sit: true, eye: 0.82, turn: 2.6 },
	from(-0.62)
);
const box = saddle(
	SIZE.cargo,
	{ at: [0, 0.42, 0.42], face: 0, sit: true, eye: 0.74, turn: 2.6 },
	from(0.42)
);

export const bicycle: Taker = {
	kind: 'bicycle',
	from: ['bike', 'cargo'],
	willing: 0.6,
	opens: 0.4,
	settles: 0.8,
	leans: true,
	body: (kind) => ({ ...SIZE[kind], use: BIKE, top: 6.5 }),
	room: (kind) => (kind === 'cargo' ? box : rack)
};
