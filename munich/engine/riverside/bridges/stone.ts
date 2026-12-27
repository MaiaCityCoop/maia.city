// The stone arches: Ludwigsbrücke, Maximiliansbrücke, Corneliusbrücke, Luitpoldbrücke and
// Max-Joseph-Brücke. Spans are the published clear widths, laid between the map's own ends.
import type { Clay, V3 } from '../../landmarks/kit/clay';
import { wheel } from '../../landmarks/kit/classic';
import { figure, limb } from '../../landmarks/kit/ornament';
import { box, cornice, moulding, rectangle } from '../../landmarks/kit/shapes';
import { BRONZE, dim, skin } from '../../landmarks/kit/skins';
import type { Section, Strip } from '../tops';
import { edges, LEDGE, soaked, WALL } from './rail';
import { bothSides, cutwater, span } from './span';
import { arch, bodyOf, type Bridge, every, SHELL, SHELL_CUT, type Site } from './types';

const PLINTH = skin('plain', 0xaca087);
const FIGURE = skin('plain', 0xa99d86);

/** A block with a foot and a cap, for a figure or a lamp to stand on; its top is returned. */
export function pedestal(c: Clay, [x, y, z]: V3, w: number, h: number, stone = PLINTH): number {
	box(c, [x, y - 0.4, z], [w * 1.16, h * 0.16 + 0.4, w * 1.16], stone);
	box(c, [x, y + h * 0.16, z], [w, h * 0.7, w], stone, 'down up');
	moulding(c, rectangle(w, w, x, z), y + h * 0.84, cornice(w * 0.09, h * 0.12), stone);
	box(c, [x, y + h * 0.95, z], [w * 1.02, h * 0.05, w * 1.02], stone);
	return y + h;
}

/** The part of a street from railing to railing: walk, ride, drive, and the same back again. */
const avenue = (half: number, road: number, ride: number): Strip[] => [
	{ to: -road - ride - 0.14, kind: 'slabs' },
	{ to: -road - 0.14, kind: 'cycle' },
	{ to: -road, kind: 'kerb' },
	{ to: road, kind: 'asphalt', low: true },
	{ to: road + 0.14, kind: 'kerb' },
	{ to: road + ride + 0.14, kind: 'cycle' },
	{ to: half, kind: 'slabs' }
];

const LUDWIG: Section = {
	left: -14.1,
	strips: avenue(14.1, 8.4, 2.6),
	lines: [
		{ at: -3.15, wide: 0.12, dash: [3, 6] },
		{ at: 3.05, wide: 0.12, dash: [3, 6] },
		{ at: -8.05, wide: 0.12 },
		{ at: 8.05, wide: 0.12 }
	]
};

function ludwig(c: Clay, site: Site, spans: readonly (readonly [number, number])[]): void {
	const arches = spans.map((s) => arch(site, s, { thick: 1.15, rise: (s[1] - s[0]) / 8.5 }));
	const body = bodyOf(site, { arches, stone: SHELL, ring: [0.85, 1.35], lip: 0.42 });
	span(c, body);
	edges(c, body, LEDGE(0.24, 0.46), SHELL_CUT);
	edges(c, body, WALL(1.02, 0.46), SHELL);
	for (let i = 1; i < spans.length; i++)
		cutwater(
			c,
			body,
			[spans[i - 1]![1], spans[i]![0]],
			{ top: arches[i]!.spring + 0.7, reach: 1.7 },
			soaked(SHELL)
		);
}

export const ludwigInner: Bridge = {
	name: 'Innere Ludwigsbrücke',
	over: 8,
	section: LUDWIG,
	lamps: { at: every(45.6, 2), off: 13.6, kind: 'lantern' },
	piers: [],
	build(c, site) {
		ludwig(c, site, [[1.3, 44.3]]);
		// Art and Industry have sat at the old town's end since the bridge before this one.
		for (const side of [-1, 1]) {
			const z = side * (site.wide / 2 - 0.6);
			const top = pedestal(c, [0.9, site.laid.level(0.9, z), z], 1.7, 2.7);
			figure(c, [0.9, top, z], 2.9, FIGURE, side > 0 ? Math.PI : 0);
		}
	}
};
export const ludwigOuter: Bridge = {
	name: 'Äußere Ludwigsbrücke',
	over: 8,
	section: LUDWIG,
	lamps: { at: every(67.9, 3), off: 13.6, kind: 'lantern' },
	piers: [{ from: 32.8, to: 35.1 }],
	build: (c, site) =>
		ludwig(c, site, [
			[0, 32.8],
			[35.1, 67.9]
		])
};

/** Pallas Athene with her lance and shield, looking down the river from above the island. */
function athene(c: Clay, site: Site): void {
	const [x, z] = [105, -site.wide / 2 - 1.1];
	const y = site.laid.level(x, -site.wide / 2);
	box(c, [x, site.water - 4, z], [3.6, y - site.water + 3.9, 3.4], SHELL);
	const top = pedestal(c, [x, y, z], 2.3, 5.2, SHELL_CUT);
	figure(c, [x, top, z], 4.4, FIGURE);
	if (!c.detail) return;
	box(c, [x + 0.95, top, z + 0.2], [0.07, 5.6, 0.07], BRONZE);
	c.at(x - 0.85, top + 1.5, z + 0.35, 0, () =>
		moulding(
			c,
			rectangle(0.9, 0.16),
			-0.5,
			[
				[0, 0],
				[0.12, 0.3],
				[0.12, 0.8],
				[0, 1.1]
			],
			BRONZE
		)
	);
}

const MAX_ARCHES = [
	{ at: [12.1, 20.3], thick: 1.1, full: 1.75, rise: 2.2 },
	{ at: [24.1, 38], thick: 1.05, full: 1.75, rise: 2.3 },
	{ at: [40.1, 54], thick: 1.05, full: 1.75, rise: 2.3 },
	{ at: [135, 180.8], thick: 1.15, full: 1.3, rise: 5.6 },
	{ at: [185.2, 231], thick: 1.15, full: 1.3, rise: 5.6 }
] as const;
export const maximilian: Bridge = {
	name: 'Maximiliansbrücke',
	over: 8.4,
	section: {
		left: -10.75,
		strips: [
			{ to: -6.29, kind: 'slabs' },
			{ to: -6.15, kind: 'kerb' },
			{ to: 6.15, kind: 'setts', low: true },
			{ to: 6.29, kind: 'kerb' },
			{ to: 10.75, kind: 'slabs' }
		]
	},
	lamps: { at: [8, 31, 57, 81, 129, 158, 208], off: 10.95, kind: 'twin' },
	piers: [
		{ from: 20.3, to: 24.1 },
		{ from: 38, to: 40.1 },
		{ from: 180.8, to: 185.2 }
	],
	build(c, site) {
		const arches = MAX_ARCHES.map(({ at, ...how }) => arch(site, at, how));
		const body = bodyOf(site, { arches, stone: SHELL, ring: [0.95, 1.2], lip: 0.5 });
		span(c, body);
		edges(c, body, LEDGE(0.3, 0.55), SHELL_CUT);
		edges(c, body, WALL(1.08, 0.5, 0.07), SHELL);
		for (const [i, { from, to }] of maximilian.piers.entries()) {
			const spring = arches[i < 2 ? i : 3]!.spring;
			const big = i === 2;
			cutwater(
				c,
				body,
				[from, to],
				{ top: spring + (big ? 1.4 : 0.6), reach: big ? 2.9 : 1.5 },
				soaked(SHELL)
			);
		}
		pulpits(c, site, 183, 3.4);
		athene(c, site);
		if (c.detail) reliefs(c, site, body.long);
	}
};

/** Over the river pier the walls step out into a small bay where one can stand and look. */
function pulpits(c: Clay, site: Site, at: number, wide: number): void {
	bothSides(c, site, (along, side) => {
		const y = site.laid.level(at, (side * site.wide) / 2);
		const x = along(at);
		box(c, [x, site.water - 4, 0.6], [wide, y - site.water + 3.6, 1.2], SHELL, 'n down');
		box(c, [x, y - 0.5, 0.72], [wide + 0.3, 0.45, 1.44], SHELL_CUT, 'n');
		box(c, [x, y - 0.05, 0.62], [wide, 1.24, 1.24], SHELL, 'n');
		box(c, [x, y + 1.19, 0.62], [wide + 0.16, 0.16, 1.4], SHELL_CUT);
	});
}

/**
 * The wall one leans on, as Thiersch gave it and as a photograph of the inner bridge shows it: a
 * pillar every three metres on a carved head under the ledge, and a framed field between two.
 */
function reliefs(c: Clay, site: Site, long: number): void {
	bothSides(c, site, (along, side) => {
		for (let s = 2.4, i = 0; s < long - 2; s += 3.05, i++) {
			if (Math.abs(s - 183) < 3) continue;
			const y = site.laid.level(s, (side * site.wide) / 2);
			const v = Math.sin(i * 78.233 + side * 3.1) * 43758.5453;
			// Rain has run down some of them for a century and left others pale.
			const stone = dim(SHELL_CUT, 0.62 + 0.36 * (v - Math.floor(v)));
			box(c, [along(s), y - 0.05, 0.02], [0.78, 1.26, 0.28], stone, 'n');
			box(c, [along(s), y - 0.62, 0.02], [0.62, 0.56, 0.62], dim(stone, 0.9), 'n');
			box(c, [along(s), y - 0.78, 0.02], [0.44, 0.16, 0.36], dim(stone, 0.8), 'n');
			const mid = along(s + 1.52);
			if (s + 3 > long - 2) continue;
			box(c, [mid, y + 0.17, 0.01], [1.85, 0.66, 0.05], dim(SHELL_CUT, 0.9), 'n');
			// The carved garland in the field, no more than its relief.
			for (let k = -3; k <= 3; k++)
				box(
					c,
					[mid + k * 0.24, y + 0.36 + 0.1 * Math.cos(k * 1.9), 0.04],
					[0.16, 0.2, 0.06],
					dim(SHELL_CUT, 1.04),
					'n'
				);
		}
	});
}

const CORNELIUS: Section = {
	left: -8.65,
	strips: [
		{ to: -5.94, kind: 'slabs' },
		{ to: -5.8, kind: 'kerb' },
		{ to: 5.8, kind: 'asphalt', low: true },
		{ to: 5.94, kind: 'kerb' },
		{ to: 8.65, kind: 'slabs' }
	],
	lines: [
		{ at: -4.2, wide: 0.12 },
		{ at: 4.2, wide: 0.12 },
		{ at: 0, wide: 0.12, dash: [3, 6] }
	]
};
function cornelius(c: Clay, site: Site, spans: readonly (readonly [number, number])[]): void {
	const arches = spans.map((s) => arch(site, s, { thick: 1.05, rise: 4.4 }));
	const body = bodyOf(site, { arches, stone: SHELL, ring: [0.8, 1.3], lip: 0.4 });
	span(c, body);
	edges(c, body, LEDGE(0.26, 0.44), SHELL_CUT);
	edges(c, body, WALL(1.0, 0.42), SHELL);
	for (let i = 1; i < spans.length; i++)
		cutwater(
			c,
			body,
			[spans[i - 1]![1], spans[i]![0]],
			{ top: arches[i]!.spring + 0.8, reach: 1.9 },
			soaked(SHELL)
		);
}
export const corneliusInner: Bridge = {
	name: 'Innere Corneliusbrücke',
	over: 7,
	section: CORNELIUS,
	lamps: { at: every(44.3, 2), off: 8.3, kind: 'mast' },
	piers: [],
	build: (c, site) => cornelius(c, site, [[2.9, 41.4]])
};
export const corneliusOuter: Bridge = {
	name: 'Corneliusbrücke',
	over: 8,
	section: CORNELIUS,
	lamps: { at: every(81.7, 3), off: 8.3, kind: 'mast' },
	piers: [{ from: 39.7, to: 42 }],
	build: (c, site) =>
		cornelius(c, site, [
			[1.2, 39.7],
			[42, 80.5]
		])
};

/** What makes a standing figure a seated one: thighs, shins, the cloth between them, a shield. */
function lap(c: Clay): void {
	for (const s of [-1, 1]) {
		limb(c, [s * 0.3, 1.35, 0.1], [s * 0.42, 1.4, 1.15], 0.3, FIGURE, 0.85, 8);
		limb(c, [s * 0.42, 1.4, 1.15], [s * 0.4, 0.05, 1.05], 0.24, FIGURE, 0.75, 8);
	}
	box(c, [0, 0.1, 0.6], [0.7, 1.15, 0.9], dim(FIGURE, 0.9), 'down n');
	box(c, [0, 1.1, -0.62], [1.7, 1.6, 0.3], dim(FIGURE, 0.92));
	c.at(1.05, 0.95, 0.55, 0.5, () => wheel(c, [0, 0, 0], 0.72, 0.16, dim(FIGURE, 1.05), 18));
}

/** Four seated figures, the tribes of Bavaria, guard the corners of the Luitpoldbrücke. */
function tribes(c: Clay, site: Site): void {
	for (const x of [-1.6, site.long + 1.6])
		for (const side of [-1, 1]) {
			const z = side * (site.wide / 2 + 1.2);
			const y = site.laid.level(Math.min(Math.max(x, 0), site.long), (side * site.wide) / 2);
			box(c, [x, site.water - 4, z], [4, y - site.water + 4, 3.6], SHELL);
			const top = pedestal(c, [x, y, z], 2.7, 2.3, SHELL_CUT);
			box(c, [x, top, z], [2, 1.2, 1.5], FIGURE);
			figure(c, [x, top + 0.7, z], 3.1, FIGURE, side > 0 ? 0 : Math.PI);
			if (c.detail) c.at(x, top, z, side > 0 ? 0 : Math.PI, () => lap(c));
		}
}
export const luitpold: Bridge = {
	name: 'Luitpoldbrücke',
	over: 7.8,
	section: {
		left: -8.25,
		strips: [
			{ to: -5.44, kind: 'slabs' },
			{ to: -5.3, kind: 'kerb' },
			{ to: 5.3, kind: 'asphalt', low: true },
			{ to: 5.44, kind: 'kerb' },
			{ to: 8.25, kind: 'slabs' }
		],
		lines: [{ at: 0, wide: 0.12 }]
	},
	lamps: { at: [6, 59], off: 7.9, kind: 'globe' },
	piers: [],
	build(c, site) {
		const [main] = [arch(site, [1.1, 64.1], { thick: 1.25, rise: 6.2 })];
		const body = bodyOf(site, { arches: [main!], stone: SHELL, ring: [1.0, 1.7], lip: 0.45 });
		span(c, body);
		edges(c, body, LEDGE(0.34, 0.5), SHELL_CUT);
		edges(c, body, WALL(1.02, 0.44, 0.06), SHELL);
		tribes(c, site);
		if (!c.detail) return;
		// The hinges: a steel joint across the whole vault at the crown and at both feet.
		bothSides(c, site, (along) => {
			const mid = along(32.6);
			box(c, [mid, main!.crown - 0.02, 0.09], [0.1, 1.05, 0.06], skin('plain', 0x4c4a45), 'n');
		});
	}
};

export const maxJoseph: Bridge = {
	name: 'Max-Joseph-Brücke',
	over: 7,
	section: {
		left: -8.75,
		strips: [
			{ to: -6.0, kind: 'slabs' },
			{ to: -5.84, kind: 'kerb' },
			{ to: 5.84, kind: 'asphalt', low: true },
			{ to: 6.0, kind: 'kerb' },
			{ to: 8.75, kind: 'slabs' }
		],
		lines: [
			{ at: -3.1, wide: 0.12, dash: [3, 6] },
			{ at: 3.7, wide: 0.12, dash: [3, 6] }
		]
	},
	lamps: { at: every(83.4, 3), off: 8.4, kind: 'lantern' },
	piers: [],
	build(c, site) {
		const main = arch(site, [1.8, 65.8], { thick: 1.2, rise: 6 });
		const side = arch(site, [71, 80.5], { thick: 1.4, rise: 2.6 });
		const body = bodyOf(site, { arches: [main, side], stone: SHELL, ring: [0.95, 1.5], lip: 0.45 });
		span(c, body);
		edges(c, body, LEDGE(0.3, 0.5), SHELL_CUT);
		edges(c, body, WALL(1.05, 0.44), SHELL);
	}
};
