// The two great road bridges of the southern Isar, both of 1903 to 1905: the Reichenbachbrücke with
// its shallow vaults under a slab, its iron railing and the masts of the tram, and the
// Wittelsbacherbrücke with stone walls to lean on and a rider in bronze high over the river pier.
// Clear widths are the published ones; how the openings lie between the map's banks is by eye.
import type { Clay } from '../../landmarks/kit/clay';
import { box, cornice, moulding, prism, rectangle } from '../../landmarks/kit/shapes';
import { dim, skin } from '../../landmarks/kit/skins';
import { edges, LEDGE, railings, soaked, WALL } from '../../riverside/bridges/rail';
import { type Body, bothSides, cutwater, span } from '../../riverside/bridges/span';
import {
	arch,
	bodyOf,
	type Bridge,
	every,
	type Pier,
	type Site
} from '../../riverside/bridges/types';
import type { Section, Strip } from '../../riverside/tops';
import { rider } from './rider';

/** Shell limestone that has stood in the weather for a hundred and twenty years. */
const OLD = skin('ashlar', 0x9b9280);
const SLAB = skin('plaster', 0x9d9a90);
const GREY = skin('ashlar', 0x8f8b80);
const GREY_CUT = skin('plain', 0x969286);
const RAILS = skin('plain', 0x47504c);

const road = (half: number, lane: number, ride: number): Strip[] => [
	{ to: -lane - ride - 0.14, kind: 'slabs' },
	...(ride ? ([{ to: -lane - 0.14, kind: 'cycle' }] satisfies Strip[]) : []),
	{ to: -lane, kind: 'kerb' },
	{ to: lane, kind: 'asphalt', low: true },
	{ to: lane + 0.14, kind: 'kerb' },
	...(ride ? ([{ to: lane + ride + 0.14, kind: 'cycle' }] satisfies Strip[]) : []),
	{ to: half, kind: 'slabs' }
];

const REICHENBACH: Section = {
	left: -10.4,
	strips: road(10.4, 6.9, 1.7),
	lines: [
		{ at: -3.4, wide: 0.12, dash: [3, 6] },
		{ at: 3.9, wide: 0.12, dash: [3, 6] },
		{ at: -6.6, wide: 0.12 },
		{ at: 6.6, wide: 0.12 }
	]
};
const RIVER: Pier = { from: 47, to: 50.2 };
const MEADOW: Pier = { from: 78.2, to: 81 };

/** The broad flat pillar in which a pier rises up the face to the slab. */
function pillar(c: Clay, body: Body, { from, to }: Pier, out: number): void {
	bothSides(c, body, (along, side) => {
		const x = along((from + to) / 2);
		const top = body.level((from + to) / 2, (side * body.wide) / 2) - 0.5;
		box(c, [x, body.foot, out / 2], [to - from, top - body.foot, out], OLD, 'n down');
		box(c, [x, top - 0.34, out / 2 + 0.05], [to - from + 0.2, 0.34, out + 0.1], SLAB, 'n');
	});
}

/** Blocks of stone at the four corners, where the walls of the banks begin. */
function posts(c: Clay, site: Site, high: number): void {
	bothSides(c, site, (along, side) => {
		for (const s of [0.9, site.long - 0.9]) {
			const y = site.laid.level(s, (side * site.wide) / 2);
			const x = along(s);
			box(c, [x, site.water - 4, 0.1], [2, y - site.water + 4, 1.5], OLD, 'down');
			box(c, [x, y, 0.1], [1.8, high, 1.3], OLD);
			moulding(c, rectangle(1.8, 1.3, x, 0.1), y + high, cornice(0.14, 0.22), SLAB);
			box(c, [x, y + high + 0.2, 0.1], [1.9, 0.16, 1.4], SLAB);
		}
	});
}

export const reichenbach: Bridge = {
	name: 'Reichenbachbrücke',
	over: 5,
	section: REICHENBACH,
	lamps: { at: [6, 32, 58, 84], off: 10.15, kind: 'mast' },
	piers: [RIVER, MEADOW],
	build(c, site) {
		const arches = [
			arch(site, [2.4, RIVER.from], { thick: 0.95, rise: 4.6 }),
			arch(site, [RIVER.to, MEADOW.from], { thick: 0.95, rise: 3.6 })
		];
		const body = bodyOf(site, { arches, stone: OLD, ring: [0.75, 1.5], lip: 0.4 });
		span(c, body);
		// A thin slab lies on the stone and throws a hard shadow on it.
		edges(c, body, LEDGE(0.5, 0.42), SLAB);
		railings(c, body, { high: 1.1, posts: 2.4, bars: 0.13, skin: RAILS, inset: 0 });
		for (const pier of reichenbach.piers) pillar(c, body, pier, 0.8);
		cutwater(c, body, [47, 50.2], { top: arches[0]!.spring + 0.6, reach: 1.9 }, soaked(OLD));
		posts(c, site, 1.5);
	}
};

const WITTELSBACH: Section = {
	left: -9.2,
	strips: road(9.2, 5.4, 0),
	lines: [
		{ at: 0, wide: 0.12, dash: [3, 6] },
		{ at: -3.7, wide: 0.12 },
		{ at: 3.7, wide: 0.12 }
	]
};
const HORSE: Pier = { from: 46, to: 50 };

/** The tall block of stone over the pier, and Otto on his horse, looking down the river. */
function monument(c: Clay, site: Site): void {
	const [s, z] = [(HORSE.from + HORSE.to) / 2, -site.wide / 2 - 1];
	const y = site.laid.level(s, -site.wide / 2);
	box(c, [s, site.water - 4, z], [4, y - site.water + 3.4, 3.4], GREY, 'down');
	moulding(c, rectangle(4, 3.4, s, z), y - 0.6, cornice(0.25, 0.4), GREY_CUT);
	box(c, [s, y - 0.4, z], [3.8, 1.7, 3.2], GREY);
	prism(c, rectangle(3.1, 2.5, s, z), y + 1.3, y + 6.4, GREY, { taper: 0.86, top: GREY_CUT });
	moulding(c, rectangle(2.7, 2.2, s, z), y + 6.3, cornice(0.22, 0.36), GREY_CUT);
	box(c, [s, y + 6.6, z], [2.9, 0.3, 2.3], GREY_CUT);
	c.at(s, y + 6.9, z, 0, () => rider(c, 4.4));
}

export const wittelsbach: Bridge = {
	name: 'Wittelsbacherbrücke',
	over: 5,
	section: WITTELSBACH,
	lamps: { at: every(84.5, 4), off: 9.1, kind: 'twin' },
	piers: [HORSE],
	build(c, site) {
		const arches = [
			arch(site, [2, HORSE.from], { thick: 1, rise: 4.8 }),
			arch(site, [HORSE.to, 78], { thick: 1, rise: 3.8 })
		];
		const body = bodyOf(site, { arches, stone: GREY, ring: [0.85, 1.4], lip: 0.42 });
		span(c, body);
		edges(c, body, LEDGE(0.3, 0.46), GREY_CUT);
		edges(c, body, WALL(1.02, 0.42), GREY);
		cutwater(
			c,
			body,
			[HORSE.from, HORSE.to],
			{ top: arches[0]!.spring + 0.8, reach: 2.6, point: true },
			soaked(GREY)
		);
		monument(c, site);
		if (!c.detail) return;
		// The broad stones over the pillars break the long line of the wall.
		bothSides(c, site, (along, side) => {
			for (const s of [1, 23.5, 64, 83.5]) {
				const y = site.laid.level(s, (side * site.wide) / 2);
				box(c, [along(s), y - 0.05, -0.2], [1.5, 1.2, 0.62], dim(GREY_CUT, 0.95));
			}
		});
	}
};
