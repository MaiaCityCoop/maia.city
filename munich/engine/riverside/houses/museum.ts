// The Deutsches Museum on its island: the house of the collections with its two observatories and
// the round Ehrensaal between them, the tower that shows the weather instead of the hour, the
// halls behind it, and the library across the court. x runs along the front of the collections,
// z away from the court. Corners, storeys and the 65 metres of the tower are the map's.
import type { Clay, V2 } from '../../landmarks/kit/clay';
import { finial } from '../../landmarks/kit/ornament';
import { box, cap, cornice, lathe, ledge, moulding } from '../../landmarks/kit/shapes';
import { BRONZE, dim, GOLD, PANES, skin } from '../../landmarks/kit/skins';
import { wheel } from '../../landmarks/kit/classic';
import type { Model } from '../../landmarks/models/model';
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

/** Rammed concrete, one of the first great houses of it, rough and the colour of river gravel. */
const WALL = skin('plaster', 0xc3bba6);
const TRIM = skin('plain', 0xb5ac96);
const PALE = skin('plaster', 0xcfc9b8);
/** Copper that has gone brown on the long roofs and green on the domes. */
const ROOF = skin('copper', 0x59645b);
const GREEN = skin('copper', 0x6d9080);
const GLASS = { glass: PANES, lights: 2, bars: [0.55], thin: true };
const FOOT = -3;

const collections = (eaves: number): Face => ({
	stone: WALL,
	trim: TRIM,
	every: 4.3,
	fill: GLASS,
	rows: [
		{ y: 1.6, w: 2.2, h: 3, head: 'flat' },
		{ y: 6.2, w: 2.2, h: 3.6, head: 'flat' },
		{ y: 11.4, w: 2.2, h: eaves - 13, head: 'round' }
	]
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
	const eaves = 16;
	const face = collections(eaves);
	const roof = { rise: 7.8, skin: ROOF, over: 0.7 };
	house(c, [-45, -0.6, 46.6, 14], FOOT, eaves, face, { ...roof, rise: 7 });
	house(c, [-45.6, 76, 47, 91.2], FOOT, eaves, face, roof);
	house(c, [-45.6, 13, -28.4, 77], FOOT, eaves, { ...face, blind: [0, 2] }, roof);
	house(c, [31, 13, 46.8, 77], FOOT, eaves, { ...face, blind: [0, 2] }, roof);
	house(
		c,
		[-13.8, 13, 16.3, 77],
		FOOT,
		13.4,
		{ ...face, rows: face.rows!.slice(0, 2), blind: [0, 2] },
		{
			...roof,
			rise: 5.6
		}
	);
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
	const low: Face = {
		stone: PALE,
		trim: PALE,
		every: 4.4,
		fill: GLASS,
		rows: storeys(2, 1.2, 5, 2.4, 3.4)
	};
	house(c, [-52.6, 15, -45.6, 85], FOOT, 11.6, low);
	house(c, [46.8, 7, 52, 101.4], FOOT, 11.6, low);
}

/** The Ehrensaal: the front swells out round, and over it stands a drum with a cone of copper. */
function ehrensaal(c: Clay): void {
	const [body, drum] = [round(-0.5, -2.9, 10.3, 24), round(0, 0, 8.3)];
	walls(c, body, [FOOT, 18], {
		stone: WALL,
		every: 2.7,
		fill: { glass: PANES, lights: 2, bars: [0.35, 0.7] },
		trim: TRIM,
		rows: [
			{ y: 0.3, w: 1.35, h: 3.7, head: 'round' },
			{ y: 6.6, w: 1.4, h: 8, head: 'round' }
		]
	});
	moulding(c, body, 5.2, ledge(0.3, 0.55), TRIM);
	moulding(c, body, 17, cornice(0.7, 1.2), TRIM);
	cap(c, body, 18.1, FLAT_ROOF);
	moulding(c, body, 18, ledge(0.15, 0.9), TRIM);
	for (const [x, z] of body) if (z < -4) box(c, [x, FOOT, z], [0.7, 16.9 - FOOT, 0.7], TRIM);
	walls(c, drum, [18, 21.4], {
		stone: WALL,
		every: 2.6,
		fill: { glass: PANES, lights: 2 },
		rows: [{ y: 18.9, w: 1.3, h: 1.6, head: 'flat' }]
	});
	moulding(c, drum, 20.7, cornice(0.6, 0.8), TRIM);
	const hood: V2[] = [
		[9, 21.4],
		[7.2, 22.7],
		[4.4, 24.3],
		[2.3, 25],
		[2.2, 25.9],
		[0, 26.7]
	];
	lathe(c, hood, GREEN, { sides: c.detail ? 20 : 10, faces: true });
	finial(c, [0, 27, 0], 0.35, 2.4);
}

/** An observatory: a drum with a gallery and a dome with its slit, which turns after the stars. */
function observatory(c: Clay, [x, z]: V2, r: number, eaves: number, turn: number): void {
	const ring = round(x, z, r);
	walls(c, ring, [FOOT, eaves], {
		stone: WALL,
		trim: TRIM,
		every: 2,
		fill: { glass: PANES, lights: 2 },
		rows: [
			{ y: 2, w: 0.9, h: 2.2, head: 'flat' },
			{ y: 7, w: 0.9, h: 2.4, head: 'flat' },
			{ y: 12, w: 0.9, h: 2.2, head: 'round' }
		]
	});
	moulding(c, ring, eaves - 0.9, cornice(0.7, 0.9), TRIM);
	cap(c, round(x, z, r + 0.1), eaves, FLAT_ROOF);
	const q = r * 0.88;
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

/** What the tower tells: a round face with ticks and one hand, no numbers. */
function dial(c: Clay, y: number, z: number, r: number, turn: number): void {
	c.at(0, y, z, 0, () => {
		wheel(c, [0, 0, 0.08], r, 0.16, skin('plain', 0x23303a), 28);
		wheel(c, [0, 0, 0.02], r * 1.1, 0.1, GOLD, 28);
		if (!c.detail) return;
		for (let k = 0; k < 24; k++) {
			const a = (k / 24) * Math.PI * 2;
			const long = k % 6 ? 0.1 : 0.2;
			const [x, u] = [Math.cos(a) * r * (0.95 - long / 2), Math.sin(a) * r * (0.95 - long / 2)];
			box(c, [x, u - 0.05, 0.18], [0.1, 0.1, 0.03], GOLD, 'n');
		}
		const [dx, du] = [Math.cos(turn) * r * 0.7, Math.sin(turn) * r * 0.7];
		c.flat(
			[
				[-du * 0.05, dx * 0.05, 0.22],
				[du * 0.05, -dx * 0.05, 0.22],
				[dx, du, 0.22]
			],
			GOLD
		);
	});
}

/** The tower of 65 metres: barometer, hygrometer, thermometer and wind, readable from the bridges. */
function tower(c: Clay): void {
	const [w, shaft] = [10.4, 49];
	const rect = (half: number): Rect => [-half, -half, half, half];
	c.at(-49, 0, 91.4, 0, () => {
		walls(c, ringOf(rect(w / 2)), [FOOT, shaft], {
			stone: PALE,
			trim: TRIM,
			every: 5.2,
			fill: { glass: PANES, lights: 1 },
			rows: [4, 9, 14, 19, 24, 29].map((y) => ({ y, w: 0.8, h: 2.1, head: 'flat' as const }))
		});
		for (let k = 0; k < 4; k++)
			c.at(0, 0, 0, (k * Math.PI) / 2, () => {
				dial(c, 40.6, w / 2, 3.1, 0.9 + k * 1.3);
				for (const s of [-1, 1])
					box(
						c,
						[s * (w / 2 - 0.65), FOOT, w / 2],
						[1.3, shaft - FOOT - 1, 0.24],
						PALE,
						'down up n'
					);
			});
		const ring = ringOf(rect(w / 2));
		moulding(c, ring, 34.6, ledge(0.25, 0.5), TRIM);
		moulding(c, ring, shaft - 1.5, cornice(1.15, 1.7), TRIM);
		cap(c, ringOf(rect(w / 2 + 1.1)), shaft + 0.15, FLAT_ROOF);
		moulding(c, ringOf(rect(w / 2 + 0.8)), shaft + 0.15, ledge(0.18, 1.1), TRIM);
		// The lookout: a smaller storey with open arches on every side.
		const top = 57.4;
		walls(c, ringOf(rect(3.7)), [shaft, top], {
			stone: PALE,
			trim: TRIM,
			every: 2.4,
			fill: { glass: dim(PANES, 0.8), deep: 0.7 },
			rows: [{ y: shaft + 1.1, w: 1.5, h: 5.2, head: 'round' }]
		});
		moulding(c, ringOf(rect(3.7)), top - 0.9, cornice(0.7, 0.9), TRIM);
		const hood: V2[] = [
			[6.2, top],
			[5.2, top + 1.6],
			[3.3, top + 3.2],
			[2.1, top + 4],
			[1.9, top + 5.6],
			[0, top + 7.4]
		];
		lathe(c, hood, GREEN, { sides: 4, faces: true, phase: Math.PI / 4 });
		box(c, [0, top + 7, 0], [0.12, 6, 0.12], BRONZE);
	});
}

/** Air and space travel, the ships' yard and what came in the nineties: long low halls. */
function halls(c: Clay): void {
	house(
		c,
		[-51.6, 98, -36.6, 131.8],
		FOOT,
		8.2,
		{ ...HALL, rows: [{ y: 1.2, w: 3.6, h: 5.4, head: 'flat' }] },
		{
			rise: 4,
			skin: ROOF,
			hips: 0
		}
	);
	house(c, [-36, 92.6, 34.4, 140.2], FOOT, 12, HALL);
	for (let k = 0; k < 6; k++)
		c.at(-29 + k * 11.6, 0, 116, 0, () =>
			pitched(c, [-3.4, -19, 3.4, 19], 12, { rise: 2, skin: PANES }, PALE)
		);
	house(
		c,
		[-52.2, 141.4, -21.6, 194],
		FOOT,
		8.6,
		{ ...HALL, rows: [{ y: 1.4, w: 3.7, h: 5.6, head: 'flat' }] },
		{
			rise: 3.8,
			skin: ROOF
		}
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
		13.8,
		{ ...face, rows: storeys(3, 1.4, 4.1, 1.5, 2.5) },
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
			observatory(c, [-51.4, 8.5], 5.5, 18.6, -0.6);
			observatory(c, [54.3, 2.3], 4.3, 17.8, 2.4);
			halls(c);
			library(c);
			pillars(c);
			c.flood = { ground: y, reach: 66, level: 0.75 };
			tower(c);
		});
	}
};
