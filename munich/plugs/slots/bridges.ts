// The bridges over the Isar, each alone: deck, arches, piers, rails and lamps.
import { BRIDGES } from '../../engine/riverside/bridges';
import { mould, siteOf } from '../../engine/riverside/bridges/raise';
import type { Family } from '../families';
import { ask } from './alone';
import { LIMITS, type Monument, stood, wrong } from './monuments';

export const bridges: Family<Monument> = {
	name: 'riverside.bridge',
	version: 1,
	about: {
		family: 'bridges',
		grown: 'all',
		from: 'deck from the map, spans, rise, thickness, piers, rails and lamps in metres (engine/riverside/bridges/)',
		lacks:
			'the street on top belongs to the city’s map and is not shown here; measures stand in each bridge’s own file, without sliders',
		alike: true
	},
	says: 'In: how fine, floodlight. Out: one body in the landmarks’ stone. It stands here as high over level ground as it does over the river.',
	own: Object.fromEntries(BRIDGES.map(({ name }) => [name, { fine: 1, flood: 1, bloom: 0 }])),
	limits: LIMITS,
	wrong,
	most: { calls: 1, triangles: 90_000, mb: 25 },
	cost: (row, key) => ask(bridges.show!(row, 1, key)),
	show(row, _seed, key) {
		const bridge = BRIDGES.find(({ name }) => name === key)!;
		const site = siteOf(bridge, () => 0);
		const { from, to } = site.laid.deck;
		const [x, z] = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
		const body = mould(bridge, site, row.fine as 0 | 1).translate(-x, 0, -z);
		// Along the river it is a wall; across it a bridge. So its deck runs from left to right.
		body.rotateY(Math.atan2(to[1] - from[1], to[0] - from[0]));
		return stood(body.translate(0, -site.water, 0), row);
	}
};
