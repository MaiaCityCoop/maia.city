// The back seat of a motorcycle. The traffic has none of its own: one comes in the place of a car
// that nobody sees, and drives as that car would have done.
import { MAKES } from '../../move/makes';
import { CAR } from '../../traffic/network/lanes';
import { saddle, type Taker } from './taker';

const { length, width, height, base } = MAKES.motorcycle;
const room = saddle(
	{ length, width, height },
	{ at: [0.15, 0.84, -0.52], face: -0.1, sit: true, eye: 0.84, turn: 2.5 },
	[{ at: [-0.42, 0.1, -0.5], wide: 1, side: -1, takes: 1.7 }]
);

export const motorcycle: Taker = {
	kind: 'motorcycle',
	from: ['compact', 'saloon'],
	stranger: true,
	willing: 0.5,
	opens: 0.5,
	settles: 0.9,
	leans: true,
	body: () => ({ length, width, nose: (length - base) / 2, base, use: CAR, top: 60 }),
	room: () => room
};
