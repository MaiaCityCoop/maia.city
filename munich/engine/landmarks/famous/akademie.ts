// The Alte Akademie, the Jesuits' college of 1585-1597 beside Sankt Michael: a long quiet front on
// Neuhauser Strasse, four wings around their courts, and the head building of 1955 at the corner.
// Metres along the long front from west (x 0) to east, z out over the street.
import type { Clay, V2 } from '../kit/clay';
import { dormer } from '../kit/ornament';
import { box, cornice, gable, ledge } from '../kit/shapes';
import { dim, LEAD, type Skin, skin } from '../kit/skins';
import type { Famous } from '.';
import { head, ledges, longFront, PLASTER, STONE } from './akademie-front';
import { type Gate, type Hole, lidAround, mouthsOn, oblong, pierced, run } from './kit-neuhauser';

const FRONT: [V2, V2] = [
	[-457.4, -153.7],
	[-407.6, -136.9]
];
export const EAVES = 17.2;
const RISE = 7;
const TILES = skin('tiles', 0x9a5b4a);
const BROWN = skin('tiles', 0x6b4f46);

/** A point of the city in the front's own frame. */
function local([x, z]: V2): V2 {
	const [[ax, az], [bx, bz]] = FRONT;
	const l = Math.hypot(bx - ax, bz - az);
	const [ux, uz] = [(bx - ax) / l, (bz - az) / l];
	return [(x - ax) * ux + (z - az) * uz, (z - az) * ux - (x - ax) * uz];
}
const gate = (from: V2, to: V2, wide: number, high: number, at: V2, vault: boolean): Gate => ({
	...{ from: local(from), to: local(to), wide, high, low: at[0], far: at[1], vault }
});
const GATES: readonly Gate[] = [
	gate([-407.22, -265.75], [-411.21, -251.07], 3.33, 3.67, [-0.76, -0.78], true),
	gate([-475.06, -266], [-461.32, -261.33], 2.61, 3.54, [-0.69, -0.74], false),
	gate([-391.64, -195], [-395.77, -182.72], 3.57, 2.92, [-0.48, -0.4], false)
];

/** The walls on side streets and in the courts, each seen from outside from its left to its right. */
const WALLS: readonly V2[][] = [
	[
		[52.6, -17.3],
		[9.4, -17.2],
		[9.4, -45.4],
		[45.4, -45.4],
		[45.4, -47.2],
		[52.9, -47.2]
	],
	[
		[52.9, -60.2],
		[9.5, -60.1],
		[10.2, -106.9],
		[56.4, -109.6],
		[56.4, -113.5],
		[70.3, -114.2],
		[76.5, -114.5],
		[76, -126],
		[69.9, -125.7],
		[-46.9, -118.7],
		[-52.5, -118.4],
		[-52.6, -106],
		[-52.8, -45.9],
		[-51.8, -17.3],
		[-40.1, -18.7],
		[-40.5, -45.8],
		[-4.4, -45.6],
		[-4.4, -18.4],
		[-18.1, -18.4]
	],
	[
		[-4.7, -60],
		[-38.3, -60.2],
		[-38.1, -104.7],
		[-4.2, -106],
		[-4.7, -60]
	]
];
/** The wings under their roofs, each by the line under its ridge, its width and how far its two ends
 * slope back: orange tiles on the street side, where they are new, and nearly brown ones around the
 * northern courts. The wing at the back runs aslant, along Maxburgstrasse. */
type Wing = { line: [V2, V2]; wide: number; tiles: Skin; hips?: [number, number] };
const [BACK_A, BACK_B, BACK_C]: V2[] = [
	[-52.6, -112.1],
	[45, -117.9],
	[76.3, -119.8]
];
const WINGS: readonly Wing[] = [
	{
		line: [
			[0, -8.6],
			[52.6, -8.6]
		],
		wide: 17.2,
		tiles: TILES
	},
	{
		line: [
			[-9.05, -18.4],
			[-9.05, 24.4]
		],
		wide: 18.1,
		tiles: TILES,
		hips: [0, 7]
	},
	{
		line: [
			[2.5, -60],
			[2.5, -4]
		],
		wide: 13.8,
		tiles: TILES
	},
	{
		line: [
			[2.1, -52.8],
			[52.9, -52.8]
		],
		wide: 14.6,
		tiles: TILES
	},
	{
		line: [
			[-45.8, -119],
			[-45.8, -17.6]
		],
		wide: 13.4,
		tiles: BROWN,
		hips: [5, 5]
	},
	{
		line: [
			[-52, -52.9],
			[9.4, -52.9]
		],
		wide: 14.4,
		tiles: BROWN
	},
	{
		line: [
			[3, -118],
			[3, -52]
		],
		wide: 14.4,
		tiles: BROWN
	},
	{ line: [BACK_A!, BACK_B!], wide: 13.4, tiles: BROWN, hips: [5, 0] },
	{ line: [BACK_B!, BACK_C!], wide: 13, tiles: TILES }
];

/** A plain side: four floors of small windows in stone frames, one above the other. */
function plain(c: Clay, w: number, ways: Hole[]): void {
	const n = Math.max(Math.round(w / 3.4), w > 3 ? 1 : 0);
	const floors = c.detail || w > 70 ? [1.3, 5.6, 9.6, 13.4] : [5.6, 9.6, 13.4];
	const holes = Array.from({ length: n }, (_, i) => ((i + 0.5) * w) / n).flatMap((x) =>
		floors.map((y): Hole => ({ x, y, w: 1.15, h: y < 5 ? 2.2 : 1.95, head: 'flat' }))
	);
	const free = holes.filter((o) => ways.every((g) => o.y > 5 || Math.abs(o.x - g.x) > g.w / 2 + 1));
	pierced(c, oblong(0, -2, w, EAVES), [...ways, ...free], PLASTER, {
		deep: 0.28,
		sill: STONE,
		blinds: 30
	});
	run(c, 0, w, 4.5, ledge(0.12, 0.3), STONE);
	run(c, 0, w, EAVES - 0.55, cornice(0.5, 0.55), STONE);
	if (!c.detail) return;
	// The plinth stops where a way leads through, or one would have to climb it.
	const ends = ways.flatMap(({ x, w: wide }) => [x - wide / 2, x + wide / 2]).sort((p, q) => p - q);
	const line = [0, ...ends, w];
	for (let i = 0; i < line.length; i += 2) {
		const [p, q] = [line[i]!, line[i + 1]!];
		box(c, [(p + q) / 2, -1, 0.05], [q - p, 1.7, 0.1], dim(STONE, 0.8), 'n down e w');
	}
}

/** A dormer from afar: its pale front, and its lid. */
function bump(c: Clay, pitch: number, tiles: Skin): void {
	const [w, h] = [0.55, 1.5];
	c.flat(
		[
			[-w, 0, 0.02],
			[w, 0, 0.02],
			[w, h, 0.02],
			[-w, h, 0.02]
		],
		dim(PLASTER, 0.7)
	);
	c.flat(
		[
			[-w - 0.15, h, 0.1],
			[w + 0.15, h, 0.1],
			[0, h, (-1.25 * h) / pitch]
		],
		tiles
	);
}

/** The two ends a neighbour's house was meant to hide, and the ledge between walls and roofs. */
function ends(c: Clay): void {
	const [south, north, yard] = WALLS;
	const open: [V2, V2][] = [
		[[52.6, 0], south![0]!],
		[south!.at(-1)!, north![0]!]
	];
	for (const [a, b] of open)
		c.along(a, b, 0, (w) => pierced(c, oblong(0, -2, w, EAVES), [], PLASTER));
	const street: V2[] = [
		[-18.1, 24.4],
		[0, 24.4],
		[0, 0],
		[52.6, 0]
	];
	lidAround(c, [...street, ...south!, ...north!], [yard!.slice(1)], EAVES, BROWN);
}

function roofs(c: Clay): void {
	for (const { line, wide, tiles, hips = [0, 0] } of WINGS)
		c.along(...line, 0, (l) => {
			// The ridge of each wing is as high as the others', whatever the wing's width.
			gable(c, [0, -wide / 2, l, wide / 2], EAVES, RISE, tiles, {
				hips: [Math.max(hips[0], 0.01), Math.max(hips[1], 0.01)],
				...{ over: 0.5, gables: PLASTER }
			});
			const pitch = RISE / (wide / 2);
			const n = Math.round(l / 9.5);
			for (const s of [0, 1])
				c.at(s * l, 0, 0, s * Math.PI, () => {
					for (let i = 1; i < n - 1; i++)
						c.at(((i + 0.5) * l) / n, EAVES + 1.3, wide / 2 - 1.3 / pitch, 0, () =>
							c.detail ? dormer(c, 1.05, 0.95, pitch, PLASTER, tiles, LEAD) : bump(c, pitch, tiles)
						);
				});
		});
}

export const akademie: Famous = {
	patch: {
		name: 'Alte Akademie',
		ring: [
			[-430, -240],
			[-416, -240],
			[-416, -226],
			[-429, -160],
			[-441, -160],
			[-441, -180],
			[-430, -226]
		],
		least: 2000
	},
	model: {
		name: 'Alte Akademie',
		at: [-425, -206],
		reach: 98,
		near: 100,
		make(c, ground) {
			const y = ground(-432, -140);
			c.flood = { ground: y, reach: 26, level: 0.2 };
			c.along(...FRONT, y, (w) => {
				longFront(c, w);
				head(c);
				ledges(c, w);
				for (const line of WALLS)
					line.slice(1).forEach((b, i) => {
						const a = line[i]!;
						c.along(a, b, 0, (l) => plain(c, l, mouthsOn(GATES, a, b, y)));
					});
				ends(c);
				roofs(c);
			});
		}
	}
};
