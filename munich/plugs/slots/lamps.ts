// The four street lamps of the old town, with their shine after dark.
import { thing, type ThingKind } from '../../engine/people/catalog';
import { LIGHT_AT } from '../../engine/people/models/lamps';
import type { Family } from '../families';
import { ask } from './alone';
import { LAMPS, rowOf } from './furniture';
import { put } from './street';
import { chance } from '../../engine/plants/species';

export type Lamp = {
	/** Metres from the foot to the light. A hung one has its wire over the street instead. */
	light: number;
	/** How far down the dusk it comes on: 0 the first, 1 the last. -1 lets the seed choose. */
	wakes: number;
	fine: number;
	seen: number;
};

export const lamps: Family<Lamp> = {
	name: 'street.lamp',
	version: 1,
	about: {
		family: 'lamps',
		grown: 'all',
		from: 'turned masts, lofted lanterns and globes (engine/people/models/lamps.ts), height of the light, the minute of dusk it wakes at from the seed',
		lacks:
			'reach and strength of its light stand in REACH in engine/people/lamplight.ts, which is not exported; the pool on the ground is a full-screen step, so here only the lamp itself shines'
	},
	says: 'In: metres and shares. Out: one thing in the table of all furniture, and a shine that never gets smaller than a pixel. `light` only moves the light, not the mast.',
	own: Object.fromEntries(
		LAMPS.map((kind) => {
			const { fine, seen } = rowOf(kind);
			return [kind, { light: LIGHT_AT[kind], wakes: -1, fine, seen }];
		})
	),
	limits: { light: [0, 14], wakes: [-1, 1], fine: [2, 100], seen: [10, 2000] },
	most: { calls: 3, triangles: 12_000, mb: 2 },
	cost: (row, key) => ask(lamps.show!(row, 1, key)),
	show(row, seed, key) {
		const kind = key as (typeof LAMPS)[number];
		// A hung lamp needs its wire, or it would float.
		const high = kind === 'hung' ? 1.3 : 0;
		const extra = row.wakes < 0 ? chance(seed, 7) : row.wakes;
		const own = LIGHT_AT[kind];
		const table = LIGHT_AT as Record<ThingKind, number>;
		table[kind] = row.light;
		try {
			const lamp = thing(kind, 0, 0, { heading: Math.PI, y: high, extra });
			return put(kind === 'hung' ? [lamp, thing('wire', 0, 0, { y: high, long: 5 })] : [lamp]);
		} finally {
			table[kind] = own;
		}
	}
};
