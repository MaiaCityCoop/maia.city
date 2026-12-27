// The Brudermühlbrücke, which carries the middle ring road over the Isar below Giesing: a plain
// beam of prestressed concrete on three piers, 138 m long and 36 m wide by the city's own account.
// How the spans divide that length is assumed.
import { edges, LEDGE, railings, soaked, STEEL } from '../../riverside/bridges/rail';
import { cutwater, span } from '../../riverside/bridges/span';
import {
	arch,
	bodyOf,
	type Bridge,
	CONCRETE,
	CONCRETE_OLD,
	every,
	type Pier
} from '../../riverside/bridges/types';
import type { Section } from '../../riverside/tops';

/** Two carriageways of three lanes with a strip between them, and paths at both edges. */
const RING: Section = {
	left: -17.2,
	strips: [
		{ to: -15.6, kind: 'slabs' },
		{ to: -13.74, kind: 'cycle' },
		{ to: -13.6, kind: 'kerb' },
		{ to: -2.8, kind: 'asphalt', low: true },
		{ to: -2.66, kind: 'kerb' },
		{ to: 0.56, kind: 'slabs' },
		{ to: 0.7, kind: 'kerb' },
		{ to: 11.5, kind: 'asphalt', low: true },
		{ to: 11.64, kind: 'kerb' },
		{ to: 14.2, kind: 'cycle' },
		{ to: 17.2, kind: 'slabs' }
	],
	lines: [-13.3, -3.1, 1, 11.2]
		.map((at): { at: number; wide: number; dash?: [number, number] } => ({ at, wide: 0.15 }))
		.concat([-9.95, -6.45, 4.35, 7.85].map((at) => ({ at, wide: 0.12, dash: [3, 6] })))
};
const SPANS = [
	[1.2, 34],
	[35.6, 69.7],
	[71.3, 105.4],
	[107, 139.1]
] as const;
const PIERS: readonly Pier[] = SPANS.slice(1).map(([to], i) => ({ from: SPANS[i]![1], to }));

export const brudermuehl: Bridge = {
	name: 'Brudermühlbrücke',
	over: 4.6,
	section: RING,
	lamps: { at: every(140.4, 2), off: 16.9, kind: 'mast' },
	piers: PIERS,
	build(c, site) {
		const arches = SPANS.map((s) => ({
			...arch(site, s, { thick: 1.3, rise: 0.8, feet: 0.8 }),
			bend: 0.24
		}));
		const body = bodyOf(site, { arches, stone: CONCRETE, vault: CONCRETE_OLD, lip: 0.4 });
		span(c, body);
		// From far away a railing is thinner than a pixel, and the riverside's budget is small.
		if (!c.detail) return;
		edges(c, body, LEDGE(0.55, 0.5), CONCRETE);
		railings(c, body, { high: 1.1, posts: 2, bars: 0.13, skin: STEEL, inset: 0 });
		for (const { from, to } of PIERS)
			cutwater(
				c,
				body,
				[from, to],
				{ top: site.water + 1.6, reach: 1.1, cap: 0.5 },
				soaked(CONCRETE)
			);
	}
};
