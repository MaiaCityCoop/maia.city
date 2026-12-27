// Müllersches Volksbad, 1901, by Carl Hocheder: white walls by the Isar, two great halls, a tower
// that carries the clock and hides the water tank, and a round dome over the steam bath. Plan and
// heights of the roofs are the map's.
import type { Clay, V2 } from '../../landmarks/kit/clay';
import { shaped as shapedWall, sheet, surround, wall } from '../../landmarks/kit/openings';
import { clock, finial } from '../../landmarks/kit/ornament';
import { box, cap, cornice, lathe, ledge, moulding } from '../../landmarks/kit/shapes';
import { dim, PANES, skin } from '../../landmarks/kit/skins';
import type { Model } from '../../landmarks/models/model';
import { type Face, house, type Rect, ringOf, round, storeys, walls } from './kit';

const WHITE = skin('plaster', 0xe4ddca);
const STONE = skin('plain', 0xc9bea6);
const TILES = skin('tiles', 0x84503c);
const GREEN = skin('copper', 0x6d9080);
const FOOT = -3;
const FACE: Face = {
	stone: WHITE,
	trim: STONE,
	every: 3.6,
	fill: { glass: PANES, lights: 2, bars: [0.6], thin: true },
	rows: storeys(2, 1.4, 4.4, 1.4, 2.5, 'low')
};

const [AT, TURN]: [V2, number] = [[960, 585], Math.atan2(0.417, 0.909)];
/** The whole house on the map, in its own frame: the plain bodies leave out the lower ranges. */
const PLAN: V2[] = [
	[-34.4, -26.4],
	[-34.5, 28],
	[-34.2, 29.3],
	[-32.4, 31.4],
	[-29.9, 32.7],
	[-27.1, 33],
	[-24.5, 32.2],
	[-22.3, 30.4],
	[-21.3, 28.1],
	[-12.5, 28.1],
	[-12.5, 15.6],
	[-5.2, 15.7],
	[-4.8, 17.7],
	[-3.7, 19.4],
	[-2, 20.5],
	[0, 20.9],
	[2, 20.5],
	[4.8, 18.3],
	[8.6, 18.4],
	[8.5, 31.5],
	[19.8, 31.5],
	[20, 10.5],
	[19.1, 10.4],
	[19.2, -5.2],
	[10.9, -5.2],
	[11.1, -50.5],
	[-10.4, -50.6],
	[-10.5, -46.1],
	[-34.1, -46.2],
	[-34.2, -38.2],
	[-35.1, -38.2],
	[-35.3, -26.5]
];
export const OUTLINE = PLAN.map(
	([x, z]): V2 => [
		AT[0] + x * Math.cos(TURN) - z * Math.sin(TURN),
		AT[1] + x * Math.sin(TURN) + z * Math.cos(TURN)
	]
);

/** The men's hall: a high curved gable with one great window, and lunettes along the sides. */
function hall(c: Clay): void {
	const [x0, z0, x1, z1] = [-10.4, -50.5, 10.9, -5.3];
	const eaves = 13.4;
	house(
		c,
		[x0, z0, x1, z1],
		FOOT,
		eaves,
		{
			...FACE,
			every: 5.6,
			rows: [
				{ y: 1.4, w: 1.6, h: 2.6, head: 'low' },
				{ y: 7, w: 3.6, h: 4.2, head: 'round' }
			],
			blind: [0, 2]
		},
		{ rise: 7.8, skin: TILES, over: 0.5, hips: 1.4 }
	);
	c.along([x1, z0 - 0.02], [x0, z0 - 0.02], 0, (w) => {
		const m = w / 2;
		const n = c.detail ? 10 : 4;
		const swell = Array.from({ length: n + 1 }, (_, i): V2 => {
			const t = i / n;
			// The gable swings up in two curves, the way the baroque did it.
			const y = eaves + 8.6 * (0.5 - 0.5 * Math.cos(Math.min(t * 1.25, 1) * Math.PI));
			return [w - (w / 2 - 2.4) * t, y];
		});
		const left = swell.map(([x, y]): V2 => [w - x, y]).reverse();
		const edge: V2[] = [[0, FOOT], [w, FOOT], ...swell, ...left];
		const great = { x: m, y: 6.4, w: 8.4, h: 9.4, head: 'round' as const };
		c.at(0, 0, 0.35, 0, () => {
			front(c, edge, great, w);
		});
	});
}
function front(
	c: Clay,
	edge: V2[],
	great: { x: number; y: number; w: number; h: number; head: 'round' },
	w: number
) {
	// A wall of its own outline, so it is a sheet with one hole and not a rectangle.
	const doors = [0.24, 0.5, 0.76].map((t) => ({
		x: w * t,
		y: 0,
		w: 2,
		h: 3.6,
		head: 'round' as const
	}));
	const fill = { glass: PANES, lights: 5, bars: [0.4], frame: STONE };
	shapedWall(c, edge, [great, ...doors], WHITE, fill);
	// The gable swings up free over the roof: it has a back, and an edge half a metre thick.
	const thick = 0.7;
	c.at(w, 0, -thick, Math.PI, () => sheet(c, edge, [], WHITE));
	for (let i = 1; i < edge.length; i++) {
		const [a, b] = [edge[i]!, edge[(i + 1) % edge.length]!];
		c.flat(
			[
				[...a, 0],
				[...a, -thick],
				[...b, -thick],
				[...b, 0]
			],
			STONE
		);
	}
	surround(c, great, 0.5, 0.16, STONE);
	for (const o of doors) surround(c, o, 0.3, 0.12, STONE);
	box(c, [w / 2, 4.7, 0.2], [w, 0.4, 0.4], STONE, 'n');
}

/** The women's hall: a square block with cut corners, a steep tent of tiles and a lantern. */
function dome(c: Clay): void {
	const [mx, mz] = [-22.35, -32.1];
	const ring: V2[] = [
		[-28, -24],
		[-16.7, -24],
		[-14.4, -26.4],
		[-14.4, -37.8],
		[-16.6, -40.1],
		[-28.1, -40.2],
		[-30.3, -38],
		[-30.4, -26.4]
	];
	walls(c, ring, [FOOT, 17], {
		...FACE,
		every: 4,
		rows: [{ y: 9.6, w: 2.4, h: 4.6, head: 'round' }]
	});
	moulding(c, ring, 16.2, cornice(0.6, 0.9), STONE);
	cap(c, ring, 17.1, TILES);
	const r = 8.7;
	const tent: V2[] = [
		[r + 0.5, 17],
		[r - 0.8, 19.6],
		[r - 3.3, 22.6],
		[r - 5.6, 24.4],
		[2.9, 25]
	];
	c.at(mx, 0, mz, 0, () => {
		lathe(c, tent, TILES, { sides: 8, faces: true, phase: Math.PI / 8 });
		walls(c, round(0, 0, 2.6, 8), [24.6, 27.6], {
			...FACE,
			every: 1.9,
			rows: [{ y: 25.1, w: 1.1, h: 1.9, head: 'round' }]
		});
		lathe(
			c,
			[
				[3.1, 27.5],
				[2.6, 28.8],
				[1, 29.8],
				[0, 30.3]
			],
			GREEN,
			{ sides: 8, faces: true, phase: Math.PI / 8 }
		);
		finial(c, [0, 30.5, 0], 0.22, 1.6);
	});
}

/** The tower: a plain white shaft, clocks, an eight-sided belfry and a hood of green copper. */
function tower(c: Clay): void {
	const half = 5;
	const ring = ringOf([-half, -half, half, half]);
	const top = 33.4;
	for (let k = 0; k < 4; k++) {
		const [a, b] = [ring[k]!, ring[(k + 1) % 4]!];
		c.along(a, b, 0, (w) => {
			const slits = [6, 11.5, 17, 22.5].map((y) => ({
				x: w / 2,
				y,
				w: 0.9,
				h: 2.4,
				head: 'round' as const
			}));
			wall(c, [0, FOOT, w, top], slits, WHITE, { glass: PANES });
			for (const s of [0.4, w - 0.4])
				box(c, [s, FOOT, 0.06], [0.8, top - FOOT, 0.12], STONE, 'n up down');
			clock(c, [w / 2, 29.4, 0.12], 1.75);
		});
	}
	moulding(c, ring, 26.2, ledge(0.25, 0.5), STONE);
	moulding(c, ring, top - 0.6, cornice(0.8, 1.1), STONE);
	const skirt: V2[] = [
		[7.6, top + 0.3],
		[6.6, top + 1.5],
		[6.1, top + 2.3]
	];
	lathe(c, skirt, GREEN, { sides: 4, faces: true, phase: Math.PI / 4 });
	const bell = round(0, 0, 4.5, 8);
	walls(c, bell, [top + 1, 41.4], {
		stone: WHITE,
		trim: STONE,
		every: 3.4,
		fill: { glass: dim(PANES, 0.7), deep: 0.6 },
		rows: [{ y: top + 2.8, w: 1.6, h: 3.9, head: 'round' }]
	});
	moulding(c, bell, 40.6, cornice(0.6, 0.9), STONE);
	const hood: V2[] = [
		[5.2, 41.4],
		[5, 42.6],
		[4.1, 44],
		[2.6, 45],
		[2, 45.4],
		[2, 47],
		[2.3, 47.2],
		[1.5, 48.5],
		[0.3, 49.6],
		[0, 50]
	];
	lathe(c, hood, GREEN, { sides: c.detail ? 16 : 8, faces: true });
	finial(c, [0, 50.2, 0], 0.35, 2.6);
}

/** The steam bath under its flat dome at the river's corner. */
function steam(c: Clay): void {
	const [x, z] = [-28, 25.6];
	const ring = round(x, z, 6.7, 24);
	walls(c, ring, [FOOT, 10.4], {
		...FACE,
		every: 1.7,
		rows: [{ y: 5.2, w: 1, h: 2.6, head: 'round' }]
	});
	moulding(c, ring, 9.6, cornice(0.5, 0.8), STONE);
	c.at(x, 0, z, 0, () => {
		const shell: V2[] = [
			[7.1, 10.4],
			[6.8, 11.4],
			[5.9, 13.4],
			[4.4, 15.2],
			[2.7, 16.4],
			[1.7, 16.8]
		];
		lathe(c, shell, GREEN, { sides: c.detail ? 28 : 12 });
		walls(c, round(0, 0, 1.6, 8), [16.4, 18.4], {
			...FACE,
			every: 1.2,
			trim: undefined,
			rows: [{ y: 16.9, w: 0.6, h: 1.1, head: 'flat' }]
		});
		lathe(
			c,
			[
				[2, 18.3],
				[1.5, 19.2],
				[0, 20]
			],
			GREEN,
			{ sides: 8, faces: true }
		);
	});
}

function ranges(c: Clay): void {
	const tiled = (rise: number) => ({ rise, skin: TILES, over: 0.5 });
	const low = (rect: Rect, top: number, rise: number) =>
		house(c, rect, FOOT, top, FACE, tiled(rise));
	low([-34.2, -45.8, -10.6, -39.8], 9.6, 2.6);
	low([-34.6, -40, -30, -26], 9.6, 2);
	low([-34.2, -26.4, -26.5, 22], 10.4, 3.2);
	low([-18.6, -24.4, -10.6, 15.4], 10.4, 3.2);
	low([-27, -24.4, -18, -14.4], 10.4, 3.4);
	low([-27, 4.6, -12.7, 15.6], 10.4, 3.6);
	low([-22, 15, -12.7, 27.9], 10.4, 3.4);
	low([5, -5, 19.1, 11.6], 13.6, 4.4);
	low([8.7, 11, 19.7, 31.2], 12.2, 4);
	// The round end of the stair behind the tower.
	const apse = round(0, 13.4, 5.1, 16);
	walls(c, apse, [FOOT, 14.4], {
		...FACE,
		every: 2,
		rows: [{ y: 6, w: 1, h: 5.4, head: 'round' }]
	});
	moulding(c, apse, 13.6, cornice(0.5, 0.8), STONE);
	c.at(0, 0, 13.4, 0, () =>
		lathe(
			c,
			[
				[5.6, 14.4],
				[3.4, 17.2],
				[0, 18.6]
			],
			TILES,
			{ sides: 16 }
		)
	);
	house(c, [-5.1, 4, 5.1, 13.4], FOOT, 14.4, FACE);
	cap(c, ringOf([-26.4, -14.2, -18.6, 4.4]), 0.02, STONE);
}

export const volksbad: Model = {
	name: 'Müllersches Volksbad',
	at: [951, 577],
	reach: 62,
	make(c, ground) {
		const y = ground(...AT);
		c.flood = { ground: y, reach: 40, level: 0.62 };
		c.at(AT[0], y, AT[1], TURN, () => {
			hall(c);
			dome(c);
			tower(c);
			steam(c);
			ranges(c);
		});
	}
};
