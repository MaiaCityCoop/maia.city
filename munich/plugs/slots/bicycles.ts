// The city bicycle and the cargo bike, alone at a rack or with somebody on them.
import type { BufferGeometry } from 'three';
import { alone as riderless, ridden } from '../../engine/move/things/bicycle';
import { paintFor } from '../../engine/traffic/drive';
import type { Family } from '../families';
import { ask, YES_NO } from './alone';
import { standing } from './wheels';

export type Bicycle = {
	rider: string;
	/** Radians the bar is turned and the pedals stand at. */
	steer: number;
	crank: number;
	fine: number;
};
type Kind = 'bike' | 'cargo';

export const bicycles: Family<Bicycle> = {
	name: 'traffic.bicycle',
	version: 1,
	about: {
		family: 'bicycles',
		grown: 'all',
		from: 'axles, wheel sizes, bar and pedals (engine/traffic/models/bikes.ts); the rider’s legs are two bones that follow the pedals; clothes and hair from the seed',
		lacks:
			'the frame’s measures are read from SIZE when the file loads, so no slider reaches them yet'
	},
	says: 'In: whether somebody rides, and how bar and pedals stand. Out: one body in the batch of all vehicles. The frame joins the row once bike(kind, fine, row) takes it.',
	own: {
		bike: { rider: 'yes', steer: 0, crank: 0.7, fine: 0 },
		cargo: { rider: 'yes', steer: 0, crank: 0.7, fine: 0 }
	},
	limits: { rider: YES_NO, steer: [-0.8, 0.8], crank: [0, 6.2832], fine: [0, 1] },
	wrong: ({ fine }) => (Number.isInteger(fine) ? [] : ['fine is a whole number']),
	most: { calls: 1, triangles: 9_000, mb: 1.5 },
	cost: (thing, key) => ask(bicycles.show!(thing, 1, key)),
	show({ rider, steer, crank, fine }, seed, key) {
		const make = rider === 'yes' ? ridden : riderless;
		const shape: BufferGeometry = make(key as Kind, fine as 0 | 1);
		return standing([{ shape, colour: paintFor(key as Kind, seed).hex, steer, crank }], seed);
	}
};
