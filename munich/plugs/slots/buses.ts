// The city's twelve metre bus. Its measures still stand in engine/traffic/models/bus.ts, so a plug
// can only say how one bus stands there.
import { paintFor } from '../../engine/traffic/drive';
import { LAMP } from '../../engine/traffic/look/material';
import { BUS_LINES } from '../../engine/traffic/look/paper';
import { bus } from '../../engine/traffic/models/bus';
import type { Family } from '../families';
import { ask } from './alone';
import { standing, TRAMS } from './wheels';

export type Bus = {
	/** How far the front wheels are turned, in radians, and which board it shows; -1 by the seed. */
	steer: number;
	board: number;
	/** 0 is what stands before you, 3 what a tower sees. */
	fine: number;
};

export const buses: Family<Bus> = {
	name: 'traffic.bus',
	version: 1,
	about: {
		family: 'buses',
		grown: 'all',
		from: 'length, width, axles, window line, doors, nose and tail curve, all in engine/traffic/models/bus.ts; the board and the plate from the seed',
		lacks:
			'the measures are constants read when the file loads, so no slider reaches them yet: bus() has to take its row'
	},
	says: 'In: how the bus stands. Out: one body in the batch of all vehicles. As soon as bus(fine, row) takes its measures, they join this row and the version goes up.',
	own: { city: { steer: 0, board: -1, fine: 0 } },
	limits: { steer: [-0.7, 0.7], board: [-1, BUS_LINES.length - 1], fine: [0, 3] },
	wrong: ({ board, fine }) =>
		[board, fine].every(Number.isInteger) ? [] : ['board and fine are whole numbers'],
	most: { calls: 1, triangles: 16_000, mb: 2 },
	cost: (thing, key) => ask(buses.show!(thing, 1, key)),
	show: ({ steer, board, fine }, seed) =>
		standing(
			[
				{
					shape: bus(fine as 0 | 1 | 2 | 3).build(38),
					colour: paintFor('bus', seed).hex,
					dark: LAMP.low | LAMP.cabin,
					board: TRAMS.length + (board < 0 ? seed % BUS_LINES.length : board),
					steer
				}
			],
			seed
		)
};
