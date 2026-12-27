// The slender ones: the Kabelsteg's two shallow concrete arches, the footbridge along the weir,
// the Mariannenbrücke, and the beams that lead onto the museum's island and over the Praterwehr.
// How many supports the beams have is assumed; their ends and widths are the map's.
import type { Clay, V2, V3 } from '../../landmarks/kit/clay';
import { box, cornice, lathe, moulding, prism, rectangle } from '../../landmarks/kit/shapes';
import { dim, type Skin, skin } from '../../landmarks/kit/skins';
import type { Section, Strip } from '../tops';
import { edges, IRON, LEDGE, lamp, railings, soaked, STEEL } from './rail';
import { type Arch, bothSides, cutwater, span } from './span';
import {
	arch,
	bodyOf,
	type Bridge,
	CONCRETE,
	CONCRETE_OLD,
	every,
	GRANITE,
	level,
	type Pier,
	type Site
} from './types';

const PALE = skin('plaster', 0xbdb8aa);
const PAINTED = skin('plain', 0x56655c);

const walk = (half: number, edge = 0): Section => ({
	left: -half,
	strips: edge
		? [
				{ to: -half + edge, kind: 'kerb' },
				{ to: half - edge, kind: 'path' },
				{ to: half, kind: 'kerb' }
			]
		: [{ to: half, kind: 'path' }]
});
const street = (half: number, road: number): Section => ({
	left: -half,
	strips: [
		{ to: -road - 0.14, kind: 'slabs' },
		{ to: -road, kind: 'kerb' },
		{ to: road, kind: 'asphalt', low: true },
		{ to: road + 0.14, kind: 'kerb' },
		{ to: half, kind: 'slabs' }
	] satisfies Strip[]
});

/** Ribs under a vault or a slab, which is what one sees from a boat. */
function ribs(c: Clay, site: Site, arches: readonly Arch[], n: number, deep: number, skin: Skin) {
	if (!c.detail) return;
	for (const { from, to, crown, spring } of arches)
		for (let k = 0; k < n; k++) {
			const z = ((k + 0.5) / n - 0.5) * (site.wide - 1.2);
			const y = Math.min(crown, spring + (crown - spring) * 0.8) - deep;
			box(c, [(from + to) / 2, y, z], [to - from, deep + 0.35, 0.4], dim(skin, 0.6), 'up e w');
		}
}

/** The stout post at the middle of the Kabelsteg: a stele that swells and carries a lamp. */
function stele(c: Clay, [x, y, z]: V3): void {
	const swell: V2[] = [
		[0.62, -1.2],
		[0.62, 0],
		[0.5, 0.35],
		[0.42, 1.5],
		[0.52, 1.85],
		[0.4, 2.1],
		[0.16, 2.3],
		[0, 2.34]
	];
	c.at(x, y, z, 0, () => lathe(c, swell, PALE, { sides: c.detail ? 14 : 6 }));
	lamp(c, [x, y + 2.25, z], 'globe');
}

const KABEL_PIER: Pier = { from: 39.4, to: 41.9 };
export const kabelsteg: Bridge = {
	name: 'Kabelsteg',
	over: 6.2,
	section: walk(1.95),
	lamps: { at: [3, 78.3], off: 2.15, kind: 'globe' },
	piers: [KABEL_PIER],
	build(c, site) {
		const spans = [
			[2.4, KABEL_PIER.from],
			[KABEL_PIER.to, 78.9]
		] as const;
		const arches = spans.map((s): Arch => {
			const a = arch(site, s, { thick: 0.62, rise: 3.6, round: 0.75 });
			return a;
		});
		const body = bodyOf(site, { arches, stone: PALE, ring: [0.3, 0.42], lip: 0.18 });
		span(c, body);
		edges(c, body, LEDGE(0.2, 0.22), PALE);
		cutwater(c, body, [39.4, 41.9], { top: arches[0]!.spring + 1.1, reach: 1.6, cap: 1.2 }, PALE);
		railings(c, body, { high: 1.05, posts: 2.6, bars: 0.13, skin: PAINTED, inset: 0.14 }, [
			[1.4, 40],
			[41.3, 80]
		]);
		bothSides(c, site, (along, side) =>
			stele(c, [along(40.65), level(site)(40.65, (side * site.wide) / 2), 0.35])
		);
	}
};

/** Openings of the weir under the Wehrsteg, all alike. */
const WEIR = 9;
const weirPiers = (long: number): Pier[] =>
	Array.from({ length: WEIR - 1 }, (_, i) => {
		const at = ((i + 1) * long) / WEIR;
		return { from: at - 0.55, to: at + 0.55 };
	});
export const wehrsteg: Bridge = {
	name: 'Wehrsteg',
	over: 5,
	section: walk(1.45),
	lamps: { at: every(143.1, 5), off: 1.62, kind: 'globe', sides: [1] },
	piers: weirPiers(143.1),
	build(c, site) {
		const { long, wide } = site;
		for (const { from, to } of weirPiers(long)) {
			const mid = (from + to) / 2;
			const top = level(site)(mid, 0) - 0.62;
			// Piers of the old weir: broad below, pointed against the river, and a slim head.
			const nose: V2[] = [
				[mid - 0.55, -3],
				[mid + 0.55, -3],
				[mid + 0.55, 2.6],
				[mid, 3.7],
				[mid - 0.55, 2.6]
			];
			prism(
				c,
				[...nose].reverse(),
				site.water - 4,
				Math.min(site.water + 1.5, top - 0.3),
				soaked(GRANITE),
				{
					top: GRANITE
				}
			);
			box(c, [mid, site.water, 0], [0.7, top - site.water, wide - 0.5], CONCRETE_OLD);
		}
		// Two steel beams carry the slab from pier to pier.
		const n = Math.round(long / 6);
		for (let i = 0; i < n; i++) {
			const [a, b] = [(i * long) / n, ((i + 1) * long) / n];
			const [ya, yb] = [level(site)(a, 0), level(site)(b, 0)];
			for (const z of [-wide / 2 + 0.35, wide / 2 - 0.35])
				beam(c, [a, ya - 0.12, z], [b, yb - 0.12, z], 0.24, 0.5, PAINTED);
			beam(c, [a, ya, 0], [b, yb, 0], wide, 0.14, CONCRETE);
		}
		railings(c, bodyOf(site, { arches: [], stone: PAINTED }), {
			high: 1.1,
			posts: 2.4,
			bars: 0.12,
			skin: PAINTED,
			inset: 0.1
		});
	}
};

/** A beam from a to b by the middles of its upper side. */
export function beam(c: Clay, a: V3, b: V3, w: number, h: number, skin: Skin): void {
	const [z0, z1] = [a[2] - w / 2, a[2] + w / 2];
	const [ax, ay, bx, by] = [a[0], a[1], b[0], b[1]];
	c.flat(
		[
			[ax, ay - h, z1],
			[bx, by - h, z1],
			[bx, by, z1],
			[ax, ay, z1]
		],
		skin
	);
	c.flat(
		[
			[bx, by - h, z0],
			[ax, ay - h, z0],
			[ax, ay, z0],
			[bx, by, z0]
		],
		skin
	);
	c.flat(
		[
			[ax, ay, z1],
			[bx, by, z1],
			[bx, by, z0],
			[ax, ay, z0]
		],
		skin
	);
	c.flat(
		[
			[ax, ay - h, z0],
			[bx, by - h, z0],
			[bx, by - h, z1],
			[ax, ay - h, z1]
		],
		skin,
		{
			shade: [0.6, 0.6, 0.6, 0.6]
		}
	);
}

export const marianne: Bridge = {
	name: 'Mariannenbrücke',
	over: 5.6,
	section: walk(2.65),
	lamps: { at: [2.2, 32], off: 2.8, kind: 'globe' },
	piers: [],
	build(c, site) {
		const arches = [arch(site, [1, 33.2], { thick: 0.7, rise: 2.9 })];
		const body = bodyOf(site, { arches, stone: CONCRETE_OLD, ring: [0.42, 0.7], lip: 0.22 });
		span(c, body);
		edges(c, body, LEDGE(0.2, 0.26), CONCRETE_OLD);
		railings(c, body, { high: 1.08, posts: 2.3, bars: 0.13, inset: 0.14 });
	}
};

/** Concrete beams that grow deeper towards their supports, as bridges of the twenties have them. */
function haunched(
	c: Clay,
	site: Site,
	spans: readonly (readonly [number, number])[],
	{ thick, rise, stone }: { thick: number; rise: number; stone: Skin }
): Arch[] {
	const arches = spans.map((s) => arch(site, s, { thick, rise, feet: 0.8 }));
	const body = bodyOf(site, { arches, stone, vault: CONCRETE, lip: 0.24 });
	span(c, body);
	edges(c, body, LEDGE(0.3, 0.3), stone);
	ribs(c, site, arches, Math.max(Math.round(site.wide / 2.2), 3), 0.32, CONCRETE);
	for (let i = 1; i < spans.length; i++)
		cutwater(
			c,
			body,
			[spans[i - 1]![1], spans[i]![0]],
			{ top: site.water + 1.5, reach: 1.1, cap: 0.5 },
			soaked(stone)
		);
	return arches;
}

const between = (spans: readonly (readonly [number, number])[]): Pier[] =>
	spans.slice(1).map(([to], i) => ({ from: spans[i]![1], to }));

const BOSCH = [
	[0.9, 23.2],
	[25.2, 47.5]
] as const;
export const bosch: Bridge = {
	name: 'Boschbrücke',
	over: 7,
	section: street(4.25, 2.9),
	lamps: { at: every(48.4, 2), off: 4.1, kind: 'globe' },
	piers: between(BOSCH),
	build(c, site) {
		haunched(c, site, BOSCH, { thick: 0.95, rise: 1.5, stone: CONCRETE });
		railings(c, bodyOf(site, { arches: [], stone: IRON }), { high: 1.05, posts: 2, bars: 0.12 });
	}
};
const ZENNECK = [
	[0.9, 20.6],
	[22, 44.6],
	[46, 65.7]
] as const;
export const zenneck: Bridge = {
	name: 'Zenneckbrücke',
	over: 7.6,
	section: street(4.15, 2.8),
	lamps: { at: every(66.6, 3), off: 4, kind: 'globe' },
	piers: between(ZENNECK),
	build(c, site) {
		haunched(c, site, ZENNECK, { thick: 0.95, rise: 1.4, stone: CONCRETE });
		railings(c, bodyOf(site, { arches: [], stone: IRON }), { high: 1.05, posts: 2, bars: 0.12 });
	}
};

const PRATER = [
	[0.4, 7.6],
	[9.2, 16.2],
	[17.4, 24.4],
	[25.6, 32.6],
	[33.8, 38]
] as const;
export const praterwehr: Bridge = {
	name: 'Praterwehrbrücke',
	over: 6.5,
	section: street(4.05, 2.8),
	lamps: { at: every(38.4, 2), off: 3.9, kind: 'globe', sides: [1] },
	piers: between(PRATER),
	build(c, site) {
		const arches = haunched(c, site, PRATER, { thick: 0.7, rise: 0.3, stone: CONCRETE_OLD });
		railings(c, bodyOf(site, { arches: [], stone: STEEL }), {
			high: 1.1,
			posts: 2,
			bars: 0.13,
			skin: STEEL
		});
		// The gates of the weir hang between the piers on the upstream side, with their hoists above.
		for (const { from, to } of arches)
			box(
				c,
				[(from + to) / 2, site.water - 3, site.wide / 2 + 1.6],
				[to - from, 3.4, 0.35],
				PAINTED
			);
		for (const { from, to } of between(PRATER)) {
			const mid = (from + to) / 2;
			const y = level(site)(mid, site.wide / 2);
			box(
				c,
				[mid, site.water - 4, site.wide / 2 + 1.6],
				[1.2, y - site.water + 5.6, 3.2],
				CONCRETE_OLD
			);
			moulding(
				c,
				rectangle(1.2, 3.2, mid, site.wide / 2 + 1.6),
				y + 1.5,
				cornice(0.14, 0.26),
				CONCRETE
			);
		}
	}
};
