// The road motorcycle that waits at the end of the bicycle racks, with or without its rider.
import { motorcycleShape, riderShape } from '../../engine/move/things/motorcycle';
import { paintOf } from '../../engine/traffic/look/stuff';
import { chance } from '../../engine/traffic/sim/kinds';
import type { Family } from '../families';
import { ask, YES_NO } from './alone';
import { type Ride, standing } from './wheels';

export type Motorcycle = { rider: string; steer: number; fine: number };

export const motorcycles: Family<Motorcycle> = {
	name: 'traffic.motorcycle',
	version: 1,
	about: {
		family: 'motorcycles',
		grown: 'all',
		from: 'wheelbase, wheels, steering head, engine, tank and seat (engine/move/things/motorcycle.ts); paint from the seed',
		lacks:
			'one model only, its measures are constants in that file; none drives in the traffic, they stand and wait for the walker'
	},
	says: 'In: whether somebody sits on it and how the bar is turned. Out: one or two bodies in the batch of all vehicles.',
	own: { road: { rider: 'yes', steer: 0, fine: 0 } },
	limits: { rider: YES_NO, steer: [-0.7, 0.7], fine: [0, 1] },
	wrong: ({ fine }) => (Number.isInteger(fine) ? [] : ['fine is a whole number']),
	most: { calls: 1, triangles: 20_000, mb: 3 },
	cost: (thing, key) => ask(motorcycles.show!(thing, 1, key)),
	show({ rider, steer, fine }, seed) {
		const colour = paintOf(chance(seed, 54));
		const rides: Ride[] = [{ shape: motorcycleShape(fine as 0 | 1).build(48), colour, steer }];
		if (rider === 'yes')
			rides.push({ shape: riderShape(false).build(70), colour: 0x23262b, steer });
		return standing(rides, seed);
	}
};
