// The tower of the Neues Rathaus: 85 m to the head of the Muenchner Kindl. Its stages change at
// the heights the map gives: 40, 60 and 70 m. The carillon hangs on the front over the roofs.
import type { Clay, V2, V3 } from '../kit/clay';
import { arches } from '../kit/gothic';
import { type Opening, surround, wall } from '../kit/openings';
import { clock, figure, finial, lump, parapet, pinnacle } from '../kit/ornament';
import {
	box,
	cap,
	cornice,
	lathe,
	ledge,
	moulding,
	polygon,
	prism,
	rectangle
} from '../kit/shapes';
import { BRONZE, COPPER, DARK, dim, GOLD, LEAD, skin } from '../kit/skins';
import { FLOORS, LIME, SMOOTH, TRACERY } from './rathaus-bays';

const [WIDE, DEEP] = [12.3, 11.3];
const HOLLOW = { glass: DARK, deep: 0.7 };

/** The four sides of a square stage; `front` is true for the one over Marienplatz. */
function sides(
	c: Clay,
	w: number,
	d: number,
	make: (w: number, front: boolean, back: boolean) => void
): void {
	const ring = rectangle(w, d);
	ring.forEach((a, i) => c.along(a, ring[(i + 1) % 4]!, 0, (l) => make(l, i === 0, i === 2)));
}

/** The gate to the courtyard, and two floors of tall windows over it. */
function lower(c: Clay): void {
	sides(c, WIDE, DEEP, (w, front, back) => {
		const gate: Opening = { x: w / 2, y: 0, w: 4.6, h: 7.4, head: 'point' };
		// Behind the porch the passage to the Prunkhof begins (rathaus-ways.ts) and leaves at the back.
		const inner: Opening = { x: w / 2, y: 0, w: 3.8, h: 5.8, head: 'point' };
		const out = { ...inner, w: 4, h: 5.95, fill: { through: true, deep: 0.02 } };
		wall(
			c,
			[0, -1.5, w, 9.4],
			front ? [{ ...gate, fill: { through: true, deep: 2.6 } }] : back ? [out] : [],
			LIME
		);
		if (front) {
			surround(c, gate, 0.55, 0.3, SMOOTH, false);
			c.at(0, 0, -2.45, 0, () => {
				const through = { ...inner, fill: { through: true, deep: 0.3 } };
				wall(c, [w / 2 - 2.4, -1.5, w / 2 + 2.4, 7.6], [through], LIME);
				surround(c, inner, 0.28, 0.1, SMOOTH, false);
			});
		}
		const tall = [0.2, 0.5, 0.8].map(
			(x): Opening => ({ x: w * x, y: 10.6, w: 1.9, h: 5.4, head: 'point' })
		);
		const upper = [0.2, 0.5, 0.8].map(
			(x): Opening => ({ x: w * x, y: 17.3, w: 1.9, h: 4.6, head: 'point' })
		);
		const bars = { lights: 2, bars: [0.5], tracery: true, frame: SMOOTH, deep: 0.6, glass: LEAD };
		wall(c, [0, 9.4, w, 16.8], front ? tall : [], LIME, bars);
		wall(c, [0, 16.8, w, 23], front ? upper : [], LIME, bars);
		if (front) for (const o of [...tall, ...upper]) surround(c, o, 0.28, 0.14, SMOOTH);
		// Over the roofs the tower stands free on every side.
		const slits = [0.18, 0.82].map(
			(x): Opening => ({ x: w * x, y: 26, w: 1.05, h: 9.5, head: 'point' })
		);
		wall(c, [0, 23, w, 40], slits, LIME, { ...bars, glass: LEAD, lights: 1, bars: [0.33, 0.66] });
		if (c.detail) arches(c, [0.9, w - 0.9], 38, 1.6, 0.3, 0.8, SMOOTH);
		if (front) {
			c.at(w / 2 - 3.6, 0, 1.6, 0, () => parapet(c, 7.2, 9.4, 1.1, SMOOTH, TRACERY));
			box(c, [w / 2, 9, 0.8], [7.2, 0.4, 1.6], SMOOTH, 'n');
		}
	});
	const ring = rectangle(WIDE, DEEP);
	for (const y of [9.1, 16.6, 22.8]) moulding(c, ring, y, ledge(0.4, 0.6), SMOOTH);
	for (const [x, z] of ring) {
		prism(c, polygon(8, 1.15, Math.PI / 8, x * 0.96, z * 0.96), -1.5, 41.5, SMOOTH);
		if (c.detail)
			for (const y of [9.1, 16.6, 22.8, 30])
				moulding(c, polygon(8, 1.15, Math.PI / 8, x * 0.96, z * 0.96), y, ledge(0.25, 0.6), SMOOTH);
		pinnacle(c, [x * 0.96, 41.4, z * 0.96], 1.5, 8.6, SMOOTH);
	}
}

/** Two open stages with turning figures: a tournament above, the coopers' dance below. */
function carillon(c: Clay): void {
	const bay: V2[] = [
		[-3.4, 0],
		[-2.3, 2.5],
		[2.3, 2.5],
		[3.4, 0]
	];
	const ring: V2[] = [...bay];
	c.at(0, 0, DEEP / 2, 0, () => {
		lathe(
			c,
			[
				[0.5, 20.4],
				[1.7, 21.8],
				[3.3, 23.4]
			],
			SMOOTH,
			{ sides: 6, from: 0, to: Math.PI, faces: true }
		);
		for (const [y, h] of [
			[23.4, 4.1],
			[28.3, 4.3]
		] as const) {
			moulding(c, ring, y - 0.5, cornice(0.35, 0.7), SMOOTH, false);
			c.flat(
				[
					[-3.4, y + 0.2, 0],
					[-2.3, y + 0.2, 2.5],
					[2.3, y + 0.2, 2.5],
					[3.4, y + 0.2, 0]
				],
				SMOOTH
			);
			c.flat(
				[
					[3.4, y + h, 0],
					[2.3, y + h, 2.5],
					[-2.3, y + h, 2.5],
					[-3.4, y + h, 0]
				],
				dim(SMOOTH, 0.5)
			);
			c.flat(
				[
					[-3.4, y, 0.06],
					[3.4, y, 0.06],
					[3.4, y + h, 0.06],
					[-3.4, y + h, 0.06]
				],
				dim(BRONZE, 0.7)
			);
			for (let i = 0; i < 3; i++)
				c.along(bay[i]!, bay[i + 1]!, y, (w) => {
					const n = i === 1 ? 3 : 1;
					const holes = Array.from({ length: n }, (_, k): Opening & { fill: object } => ({
						x: ((k + 0.5) * w) / n,
						y: 0.95,
						w: w / n - 0.42,
						h: h - 1.7,
						head: 'round',
						fill: { through: false }
					}));
					openFront(c, w, h, holes);
				});
			for (const [x, z] of bay) prism(c, polygon(6, 0.24, 0, x, z), y - 0.3, y + h + 0.4, SMOOTH);
			troupe(c, y + 0.95, y > 25);
		}
		crown(c, ring);
	});
}

/** An arcade one can see through, so the figures behind it show. */
function openFront(c: Clay, w: number, h: number, holes: Opening[]): void {
	const first = holes[0]!;
	box(c, [w / 2, 0, -0.12], [w, first.y, 0.24], TRACERY, 'down');
	const top = first.y + first.h;
	const each = holes.map((o) => ({ ...o, y: first.y, fill: { through: true, deep: 0.24 } }));
	wall(c, [0, first.y, w, h], each, SMOOTH);
	box(c, [w / 2, top + 0.1, 0.05], [w, 0.12, 0.16], GOLD, 'n');
}

const COATS = [0xb8322c, 0xe2d8c0, 0x2c5a94, 0xd9a63a, 0x3d6b44].map((h) => skin('plain', h));
function troupe(c: Clay, y: number, riders: boolean): void {
	if (!c.detail) return;
	const n = riders ? 5 : 8;
	for (let i = 0; i < n; i++) {
		const a = (0.08 + (0.84 * i) / (n - 1)) * Math.PI;
		const [x, z] = [Math.cos(a) * 2.5, 0.25 + Math.sin(a) * 1.55];
		const coat = COATS[(i * 2 + (riders ? 1 : 0)) % COATS.length]!;
		if (riders) {
			lump(c, [x, y + 0.75, z], [0.62, 0.36, 0.28], COATS[(i + 1) % 2]!, 6);
			box(c, [x, y, z], [0.8, 0.5, 0.25], dim(COATS[1]!, 0.7), 'down');
		}
		figure(c, [x, riders ? y + 0.8 : y, z], riders ? 1.5 : 1.85, coat, -a);
	}
}

/** The carillon's stone crown, and the golden cockerel that closes the show. */
function crown(c: Clay, ring: V2[]): void {
	moulding(c, ring, 32.4, cornice(0.4, 0.8), SMOOTH, false);
	const roof: V3[] = ring.map(([x, z]) => [x, 33.2, z]);
	for (let i = 0; i < 3; i++) c.flat([roof[i]!, roof[i + 1]!, [0, 37.6, 0.1]], COPPER);
	for (const [x, z] of ring) pinnacle(c, [x, 33, z], 0.5, 2.8, SMOOTH);
	lump(c, [0, 34.4, 2.2], [0.35, 0.42, 0.22], GOLD, 7);
	box(c, [0, 33.2, 2.2], [0.5, 0.8, 0.5], SMOOTH);
}

/** From the gallery at 40 m to the second one at 60: bells behind tall openings, four clocks. */
function middleStage(c: Clay): void {
	moulding(c, rectangle(WIDE, DEEP), 39.6, cornice(0.8, 1), SMOOTH);
	cap(c, rectangle(WIDE, DEEP), 40.2, SMOOTH);
	sides(c, WIDE + 1, DEEP + 1, (w) => parapet(c, w, 40.5, 1.25, SMOOTH, TRACERY));
	const size = 8;
	sides(c, size, size, (w) => {
		const bells = [0.31, 0.69].map(
			(x): Opening => ({ x: w * x, y: 48.4, w: 1.7, h: 8.6, head: 'point' })
		);
		wall(c, [0, 40, w, 47.6], [], LIME);
		wall(c, [0, 47.6, w, 60], bells, LIME, {
			...HOLLOW,
			lights: 2,
			bars: [0.5],
			tracery: true,
			frame: SMOOTH
		});
		for (const o of bells) surround(c, o, 0.22, 0.14, SMOOTH);
		clock(c, [w / 2, 44.5, 0.3], 1.95);
		if (c.detail) {
			c.flat(
				[
					[0.9, 57.4, 0.25],
					[w - 0.9, 57.4, 0.25],
					[w / 2, 62.8, 0.25]
				],
				TRACERY
			);
			moulding(
				c,
				[
					[0, 0],
					[w, 0]
				],
				47.3,
				ledge(0.35, 0.6),
				SMOOTH,
				false
			);
		}
	});
	const ring = rectangle(size, size);
	for (const [x, z] of ring) {
		prism(c, polygon(8, 0.85, Math.PI / 8, x, z), 40, 57.5, SMOOTH);
		if (c.detail)
			for (const y of [47, 53])
				moulding(c, polygon(8, 0.85, Math.PI / 8, x, z), y, ledge(0.2, 0.5), SMOOTH);
		pinnacle(c, [x, 57.4, z], 1.2, 7.4, SMOOTH);
	}
	moulding(c, ring, 59.4, cornice(0.6, 0.9), SMOOTH);
	cap(c, ring, 60, SMOOTH);
	sides(c, size + 0.6, size + 0.6, (w) => parapet(c, w, 60.2, 1.1, SMOOTH, TRACERY));
}

/** The eight-sided lantern, the pierced spire, and the monk's child on its tip. */
function upper(c: Clay): void {
	const ring = polygon(8, 3.35, Math.PI / 8);
	ring.forEach((a, i) => {
		c.along(a, ring[(i + 1) % 8]!, 0, (w) => {
			const o: Opening = { x: w / 2, y: 61.4, w: w * 0.52, h: 7, head: 'point' };
			wall(c, [0, 60, w, 70], [o], SMOOTH, { ...HOLLOW, lights: 2, bars: [0.5], frame: SMOOTH });
			if (c.detail)
				c.flat(
					[
						[0.2, 69, 0.14],
						[w - 0.2, 69, 0.14],
						[w / 2, 72.6, 0.14]
					],
					TRACERY
				);
		});
		pinnacle(c, [a[0] * 1.02, 67.4, a[1] * 1.02], 0.62, 5.4, SMOOTH);
	});
	moulding(c, ring, 69.6, cornice(0.35, 0.6), SMOOTH);
	const spire: V2[] = [
		[2.75, 70],
		[2.1, 73],
		[1.35, 77],
		[0.72, 80.6],
		[0.62, 81.2]
	];
	lathe(c, spire, TRACERY, { sides: 8, faces: true, phase: Math.PI / 8 });
	if (c.detail)
		for (let i = 0; i < 8; i++)
			for (let k = 0; k < 7; k++) {
				const y = 70.8 + k * 1.45;
				const r = 2.72 - ((y - 70) / 11) * 2.1;
				const a = Math.PI / 8 + (i * Math.PI) / 4;
				lump(c, [Math.cos(a) * r, y, Math.sin(a) * r], [0.2, 0.26, 0.2], SMOOTH, 4);
			}
	lathe(
		c,
		[
			[0.62, 81.2],
			[1, 81.7],
			[1, 82],
			[0.4, 82.3],
			[0, 82.3]
		],
		SMOOTH,
		{ sides: 8 }
	);
	figure(c, [0, 82.3, 0], 2.5, BRONZE);
	if (c.detail) finial(c, [0.42, 84.2, 0.35], 0.12, 0, GOLD);
}

export function rathausTower(c: Clay): void {
	lower(c);
	carillon(c);
	middleStage(c);
	upper(c);
	void FLOORS;
}
