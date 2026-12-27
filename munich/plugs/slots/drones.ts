// The palm-sized drone one flies through the city with. It hovers at the height of a hand.
import { droneShape } from '../../engine/move/things/drone';
import type { Family } from '../families';
import { ask, read } from './alone';
import { standing } from './wheels';

export type Drone = { colour: string; up: number };

export const drones: Family<Drone> = {
	name: 'move.drone',
	version: 1,
	about: {
		family: 'drones',
		grown: 'all',
		from: 'a body of 14 cm, four arms, four rotors and a gimbal (engine/move/things/drone.ts)',
		lacks: 'its measures are constants in that file',
		alike: true
	},
	says: 'In: its colour and how high it hovers, in metres. Out: one body in the batch of all vehicles.',
	own: { palm: { colour: '#6e7276', up: 1.4 } },
	limits: { colour: 'colour', up: [0.06, 1.49] },
	most: { calls: 1, triangles: 6_000, mb: 1 },
	cost: (thing, key) => ask(drones.show!(thing, 1, key)),
	// Its share of chance is fixed, for the city has one drone and its lamps blink in one rhythm.
	show: ({ colour, up }) =>
		standing([{ shape: droneShape().build(50), colour: read(colour), up }], 1)
};
