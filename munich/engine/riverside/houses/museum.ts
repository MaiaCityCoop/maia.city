// The Deutsches Museum on its island: the house of the collections with its two observatories and
// the round Ehrensaal between them, the halls behind it, and the library across the court. The
// tower is in tower.ts, the south end with the entrance in entrance.ts. x runs along the front of
// the collections, z away from the court. Corners are the map's; heights come from a photograph.
import type { Clay, V2 } from '../../landmarks/kit/clay';
import { finial } from '../../landmarks/kit/ornament';
import { box, cap, cornice, lathe, ledge, moulding } from '../../landmarks/kit/shapes';
import { dim, PANES, skin } from '../../landmarks/kit/skins';
import type { Model } from '../../landmarks/models/model';
import { pavilion, pillared, range, terrace } from './entrance';
import {
	type Face,
	FLAT_ROOF,
	house,
	pitched,
	type Rect,
	ringOf,
	round,
	storeys,
	walls
} from './kit';
import { gatehouse, tower } from './tower';

/** Rammed concrete, one of the first great houses of it, rough and the colour of river gravel. */
const WALL = skin('plaster', 0xc3bba6);
const TRIM = skin('plain', 0xb5ac96);
const PALE = skin('plaster', 0xcfc9b8);
/** Dark slates on the long roofs, green copper on the round ones, as in photographs. */
const ROOF = skin('tiles', 0x3a3b3e);
const GREEN = skin('copper', 0x86b09b);
const GLASS = { glass: PANES, lights: 2, bars: [0.55], thin: true };
const FOOT = -3;

/**
 * Heights over the ground. The map gives the whole house 24 metres; they are measured instead in a
 * photograph from the Corneliusbrücke, whose place follows from six corners the map knows.
 */
const [EAVES, OUTER, WALK, DOME] = [27.4, 21.8, 26.6, 31.6];

const collections = (n: number, every = 4.6): Face => ({
	stone: WALL,
	trim: TRIM,
	every,
	fill: GLASS,
	rows: [
		{ y: 1.6, w: 2.2, h: 3, head: 'flat' as const },
		{ y: 6.9, w: 2.2, h: 3.6, head: 'flat' as const },
		{ y: 12.4, w: 2.2, h: 3.6, head: 'flat' as const },
		{ y: 17.6, w: 2.2, h: 2.8, head: 'flat' as const },
		{ y: 22.6, w: 2.2, h: 2.6, head: 'flat' as const }
	].slice(0, n)
});
const HALL: Face = {
	stone: PALE,
	trim: PALE,
	every: 5,
	fill: { ...GLASS, lights: 4, bars: [0.33, 0.66] },
	rows: [{ y: 1.4, w: 3.9, h: 8.2, head: 'flat' }]
};

/** The body that everyone knows from the river: four ranges, courts, and low halls around them. */
function sammlung(c: Clay): void {
	const eaves = EAVES;
	const face = collections(5);
	const roof = { rise: 4.4, skin: ROOF, over: 0.7 };
	house(c, [-45, -0.6, 46.6, 14], FOOT, eaves, face, roof);
	house(c, [-45.6, 76, 47, 91.2], FOOT, eaves, face, roof);
	house(c, [-45.6, 13, -28.4, 77], FOOT, eaves, { ...face, blind: [0, 2] }, roof);
	house(c, [31, 13, 46.8, 77], FOOT, eaves, { ...face, blind: [0, 2] }, roof);
	const middle = { ...collections(4, 5.4), blind: [0, 2] };
	house(c, [-13.8, 13, 16.3, 77], FOOT, 23.5, middle, roof);
	// The courts between them are roofed low, with skylights.
	for (const rect of [
		[-28.4, 14, -13.8, 76],
		[16.3, 14, 31, 76]
	] as Rect[]) {
		cap(c, ringOf(rect), 4.1, FLAT_ROOF);
		const [x0, z0, x1, z1] = rect;
		for (let z = z0 + 6; z < z1 - 6; z += 9)
			box(c, [(x0 + x1) / 2, 4.1, z], [x1 - x0 - 4, 1.1, 4], PANES, 'down', dim(PANES, 0.8));
	}
	// The ranges towards the water are a storey lower and keep their own roof edge.
	const low = collections(4);
	house(c, [-52.6, 15, -45.6, 85], FOOT, OUTER, { ...low, blind: [1] });
	house(c, [46.8, 7, 52, 101.4], FOOT, OUTER, { ...low, blind: [3] });
}

/**
 * The Ehrensaal: the front swells out round, and over it rises a drum in two steps to a low hood of
 * copper. Its hood and its width are seen in the photograph, the steps below it are assumed.
 */
function ehrensaal(c: Clay): void {
	const [body, broad, drum] = [round(-0.5, -2.9, 10.3, 24), round(0, 0, 8.6), round(0, 0, 6.2)];
	walls(c, body, [FOOT, 29], {
		stone: WALL,
		every: 2.7,
		fill: { glass: PANES, lights: 2, bars: [0.35, 0.7] },
		trim: TRIM,
		rows: [
			{ y: 0.3, w: 1.35, h: 3.7, head: 'round' },
			{ y: 6.6, w: 1.4, h: 9.5, head: 'round' },
			{ y: 20, w: 1.4, h: 3.6, head: 'flat' }
		]
	});
	moulding(c, body, 5.2, ledge(0.3, 0.55), TRIM);
	moulding(c, body, 18, ledge(0.3, 0.55), TRIM);
	moulding(c, body, 27.9, cornice(0.7, 1.2), TRIM);
	cap(c, body, 29.1, FLAT_ROOF);
	for (const [x, z] of body) if (z < -4) box(c, [x, FOOT, z], [0.7, 27.8 - FOOT, 0.7], TRIM);
	const light = { glass: PANES, lights: 2 };
	const rows = (y: number) => [{ y, w: 1.3, h: 2.4, head: 'flat' as const }];
	walls(c, broad, [29, 39], { stone: WALL, every: 2.7, fill: light, rows: rows(33.5) });
	moulding(c, broad, 38.2, cornice(0.5, 0.8), TRIM);
	cap(c, broad, 39, FLAT_ROOF);
	walls(c, drum, [39, 46.6], { stone: WALL, every: 1.95, fill: light, rows: rows(42.6) });
	moulding(c, drum, 46, cornice(0.4, 0.6), TRIM);
	const hood: V2[] = [
		[6.7, 46.6],
		[5.6, 47.8],
		[3.4, 49.4],
		[1.6, 50.3],
		[1.5, 50.8],
		[0, 51.4]
	];
	lathe(c, hood, GREEN, { sides: c.detail ? 20 : 10, faces: true });
	finial(c, [0, 51.3, 0], 0.3, 1.2);
}

/**
 * An observatory: a drum, a walk around it with a gallery of small windows under the roof, and a
 * dome with its slit, which turns after the stars.
 */
function observatory(c: Clay, [x, z]: V2, r: number, turn: number): void {
	const ring = round(x, z, r);
	const [walk, eaves] = [WALK, DOME];
	const white = { glass: PANES, lights: 2, frame: PALE, thin: true };
	walls(c, ring, [FOOT, walk], {
		stone: WALL,
		trim: TRIM,
		every: 2,
		fill: { ...white, bars: [0.3, 0.65] },
		rows: [
			{ y: 1.6, w: 1, h: 2.8, head: 'flat' },
			{ y: 8.4, w: 1, h: 3.4, head: 'flat' },
			{ y: 15.6, w: 1, h: 3.4, head: 'flat' },
			{ y: 22.2, w: 1, h: 2.1, head: 'flat' }
		]
	});
	moulding(c, ring, walk - 0.6, cornice(0.5, 0.6), TRIM);
	cap(c, round(x, z, r + 0.4), walk, FLAT_ROOF);
	const rim: V2[] = [
		[0, 0],
		[0, 0.85],
		[-0.18, 0.85],
		[-0.18, 0]
	];
	moulding(c, round(x, z, r + 0.42), walk, rim, TRIM);
	const inner = round(x, z, r * 0.9, 16);
	walls(c, inner, [walk, eaves], {
		stone: WALL,
		every: 1.2,
		fill: white,
		rows: [{ y: walk + 2, w: 1.05, h: 1.7, head: 'flat' }]
	});
	for (const [px, pz] of inner) box(c, [px, walk, pz], [0.34, eaves - walk - 0.1, 0.34], TRIM);
	moulding(c, inner, eaves - 0.5, cornice(0.45, 0.5), TRIM);
	cap(c, round(x, z, r + 0.1), eaves, FLAT_ROOF);
	const q = r * 0.98;
	c.at(x, eaves, z, turn, () => {
		const dome = Array.from({ length: 9 }, (_, i): V2 => {
			const a = (i / 8) * (Math.PI / 2);
			return [Math.cos(a) * q, 1.1 + Math.sin(a) * q];
		});
		lathe(c, [[q, 0], ...dome], GREEN, { sides: c.detail ? 28 : 12 });
		// The shutter over the slit, a band a little proud of the dome.
		const wide = q * 0.2;
		for (let i = 0; i + 1 < dome.length; i++) {
			const [[r0, y0], [r1, y1]] = [dome[i]!, dome[i + 1]!];
			c.flat(
				[
					[-wide, y0, r0 + 0.12],
					[wide, y0, r0 + 0.12],
					[wide, y1 + 0.08, r1 + 0.12],
					[-wide, y1 + 0.08, r1 + 0.12]
				],
				dim(GREEN, 0.72)
			);
		}
	});
}

/** Ships, engines and aeroplanes under rows of skylights. */
function halls(c: Clay): void {
	house(c, [-36, 92.6, 34.4, 140.2], FOOT, 12, HALL);
	for (let k = 0; k < 6; k++)
		c.at(-29 + k * 11.6, 0, 116, 0, () =>
			pitched(c, [-3.4, -19, 3.4, 19], 12, { rise: 2, skin: PANES }, PALE)
		);
}

/** The library of 1932: four quiet storeys around a court, and tall pillars where one goes in. */
function library(c: Clay): void {
	const face: Face = {
		stone: PALE,
		trim: TRIM,
		every: 3.5,
		fill: { glass: PANES, lights: 2, bars: [0.6], thin: true },
		rows: storeys(4, 1.4, 4.1, 1.5, 2.5)
	};
	const roof = { rise: 5.4, skin: ROOF, over: 0.6 };
	const [x0, z0, x1, z1] = [-49.8, -167.2, 17.4, -66.9];
	const inside = { ...face, blind: [0, 2] };
	// Two courts, as the map has them, between three ranges and two sides.
	house(c, [x0, -82, x1, z1], FOOT, 17.4, face, roof);
	house(c, [x0, -121.4, x1, -111.1], FOOT, 17.4, inside, roof);
	house(c, [x0, z0, x1, -151], FOOT, 17.4, face, roof);
	house(c, [x0, z0 + 15, -33.8, -81], FOOT, 17.4, inside, roof);
	house(c, [2.4, z0 + 15, x1, -81], FOOT, 17.4, inside, roof);
	house(c, [17, -82.4, 38.4, -68], FOOT, 17.4, face, roof);
	// The wing along the river ties both houses together.
	house(
		c,
		[-49, -67, -34.8, -5],
		FOOT,
		20,
		{ ...face, rows: storeys(4, 1.4, 4.6, 1.5, 2.6) },
		{
			...roof,
			rise: 5
		}
	);
	const open: Face = {
		stone: PALE,
		trim: TRIM,
		every: 4.2,
		fill: { ...GLASS, deep: 1 },
		rows: [{ y: 0.4, w: 2.9, h: 6.2, head: 'round' }]
	};
	house(c, [-35, -5.6, -9, -0.8], FOOT, 9.4, open);
}

/** Tall half pillars around the library's doors: the map shows no porch, so they hug the wall. */
function pillars(c: Clay): void {
	const z = -66.85;
	for (let k = 0; k < 7; k++)
		box(c, [-19.4 + k * 3.8, FOOT, z + 0.3], [1.3, 13.6, 0.6], TRIM, 'n down');
	box(c, [-8, 10.6, z + 0.4], [26, 1.4, 0.8], TRIM, 'n');
}

export const museum: Model = {
	name: 'Deutsches Museum',
	at: [575, 830],
	reach: 205,
	near: 90,
	make(c, ground) {
		const y = ground(587, 834.7);
		c.flood = { ground: y, reach: 26, level: 0.3 };
		c.at(587, y, 834.7, Math.atan2(0.797, 0.604), () => {
			sammlung(c);
			ehrensaal(c);
			observatory(c, [-51.4, 8.5], 5.5, -0.6);
			observatory(c, [54.3, 2.3], 4.3, 2.4);
			halls(c);
			library(c);
			pillars(c);
			c.flood = { ground: y, reach: 66, level: 0.75 };
			tower(c);
			gatehouse(c);
			c.flood = { ground: y, reach: 26, level: 0.35 };
			range(c);
			pillared(c);
			pavilion(c);
			terrace(c);
		});
	}
};
