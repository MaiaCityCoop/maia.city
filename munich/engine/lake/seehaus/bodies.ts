// What stands in the beer garden of the Seehaus and stops somebody, beside its tables (solid/parks.ts):
// the stalls with their counters, clipped hedges, bushes, tubs, flag poles and the umbrellas' masts.
// All of it asks the lists the garden is drawn from.
import { type Body, box, post } from '../../body';
import { canopies, FLAGS } from './cover';
import { floorAt, gravelAt, SLABS } from './floor';
import { BUSHES, HEDGES, TUBS } from './green';
import { HUTS } from './site';
import { RAILS, serves } from './stalls';

const stall = (h: (typeof HUTS)[number]): Body => {
	const [out, wide, deep] = [
		(way: 'west' | 'east' | 'north' | 'south') => (serves(h, way) ? RAILS : 0),
		h.wide / 2,
		h.deep / 2
	];
	const [w, e, n, s] = [
		h.x - wide - out('west'),
		h.x + wide + out('east'),
		h.z - deep - out('north'),
		h.z + deep + out('south')
	];
	const at = [(w + e) / 2, gravelAt(h.x, h.z), (n + s) / 2] as const;
	return box('stall', at, [(e - w) / 2, (s - n) / 2, 2.6], 0);
};

export const seehausBodies = (): Body[] => [
	...HUTS.map(stall),
	...HEDGES.map(([[ax, az], [bx, bz]]) => {
		const half = Math.hypot(bx - ax, bz - az) / 2;
		const middle = [(ax + bx) / 2, SLABS, (az + bz) / 2] as const;
		return box('hedge', middle, [half, 0.36, 1], Math.atan2(bz - az, bx - ax));
	}),
	...BUSHES.map(([x, z, r, high]) => post('bush', x, floorAt(x, z), z, r * 0.85, high)),
	...TUBS.map(([x, z]) => post('tub', x, floorAt(x, z), z, 0.3, 0.9)),
	...FLAGS.map(([x, z]) => post('flag pole', x, floorAt(x, z), z, 0.05, 7)),
	...canopies().map(
		({ x, z }): Body => ({
			...post('umbrella', x, SLABS, z, 0.05, 3),
			seasons: ['spring', 'summer', 'autumn']
		})
	)
];
