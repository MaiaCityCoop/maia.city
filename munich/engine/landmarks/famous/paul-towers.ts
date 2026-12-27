// The three towers of St. Paul: two slender ones with stone spires, and the great one that turns
// from a square into eight sides and ends in a dome of ribs with a lantern, as in Frankfurt.
import type { Clay, V2, V3 } from '../kit/clay';
import { arches } from '../kit/gothic';
import { type Opening, wall } from '../kit/openings';
import { limb } from '../kit/ornament';
import { cap, cornice, lathe, ledge, polygon, prism, rectangle } from '../kit/shapes';
import { dim, OAK } from '../kit/skins';
import { buttress, flower, spire, trim, wimperg } from './kit-churches';
import { frame, spike } from './kit-gothic';
import { bandFar, churchWall } from './kit-yonder';
import { ASHLAR, GREEN, RIM, STONE, TRACERY } from './paul-parts';

const LOUVRE = dim(OAK, 0.45);
const FLAT = Math.PI / 8;
/** The corner radius of eight sides that lie `wide` metres apart. */
const corner = (wide: number) => wide / 2 / Math.cos(FLAT);

/** Every side of a ring as a wall of its own. */
function around(c: Clay, ring: readonly V2[], make: (w: number, i: number) => void): void {
	ring.forEach((a, i) => c.along(a, ring[(i + 1) % ring.length]!, 0, (w) => make(w, i)));
}

/** Tall sound openings, two to a side, behind boards. */
const sound = (w: number, y: number, h: number, n: number, wide: number): Opening[] =>
	Array.from({ length: n }, (_, i) => ({ x: ((i + 0.5) * w) / n, y, w: wide, h, head: 'point' }));

export function westTower(c: Clay, x: number, z: number): void {
	c.at(x, 0, z, 0, () => {
		const side = 7.3;
		const ring = rectangle(side, side);
		const floors = [-1.5, 12, 24.5, 38];
		around(c, ring, (w) => {
			const holes: Opening[][] = [
				[{ x: w / 2, y: 4, w: 1.7, h: 5.6, head: 'point' }],
				[{ x: w / 2, y: 14.4, w: 1.8, h: 7, head: 'point' }],
				sound(w * 0.66, 27, 8, 2, 1.35).map((o) => ({ ...o, x: o.x + w * 0.17 }))
			];
			if (!c.detail) {
				const two = { lights: 2 };
				const all = holes.flatMap((row, k) =>
					row.map((o) => ({ ...o, fill: k < 2 ? two : { glass: LOUVRE } }))
				);
				churchWall(c, [0, -1.5, w, 38], all, ASHLAR, {}, RIM);
				for (const y of [12, 24.5, 37.4]) bandFar(c, w, y - 0.4, 0.7, STONE);
			}
			for (let k = 0; k < 3 && c.detail; k++) {
				wall(c, [0, floors[k]!, w, floors[k + 1]!], holes[k]!, ASHLAR, {
					...(k === 2 ? { glass: LOUVRE } : {}),
					lights: k === 2 ? 1 : 2,
					bars: [0.5],
					tracery: k < 2,
					frame: TRACERY,
					deep: 0.6
				});
				for (const o of holes[k]!) frame(c, o, 0.2, 0.1, STONE, false);
				arches(c, [1, w - 1], floors[k + 1]! - 1.5, 1, 0.16, 0.72, STONE);
			}
			for (const u of [0.55, w - 0.55])
				buttress(
					c,
					u,
					1.1,
					[
						[8, 1.5],
						[17, 1.2],
						[26, 0.9],
						[35.5, 0.55]
					],
					ASHLAR,
					STONE
				);
		});
		for (const y of floors.slice(1)) trim(c, ring, y - 0.4, cornice(0.35, 0.7), STONE);
		cap(c, ring, 38, STONE);
		eight(c);
	});
}

/** The eight-sided top of a west tower: windows, a gable over each, corner pinnacles, the spire. */
function eight(c: Clay): void {
	const ring = polygon(8, corner(5.9), FLAT);
	around(c, ring, (w) => {
		const o: Opening = { x: w / 2, y: 39.4, w: 1.25, h: 8.2, head: 'point' };
		churchWall(c, [0, 38, w, 49.4], [o], ASHLAR, { glass: LOUVRE, deep: 0.5 }, RIM);
		frame(c, o, 0.2, 0.1, STONE, false);
		wimperg(c, [0, w], 48.6, 4, STONE, { buds: 3, field: STONE });
	});
	for (const [x, z] of ring) spike(c, [x * 1.03, 45, z * 1.03], 0.55, 7, STONE);
	for (const x of [-3, 3]) for (const z of [-3, 3]) spike(c, [x, 37.8, z], 1.1, 9.5, STONE);
	spire(c, { sides: 8, r: corner(5.5), phase: FLAT, rib: 0.12, buds: 7 }, [49.2, 74.6], GREEN);
	flower(c, [0, 74.2, 0], 1.8, STONE);
}

export function greatTower(c: Clay, x: number, z: number): void {
	c.at(x, 0, z, 0, () => {
		const ring = rectangle(14.6, 13.4);
		const [low, foot, top] = [14, 40, 66];
		around(c, ring, (w) => {
			const holes = sound(w - 4, 29, 8, 2, 1.7).map((o) => ({ ...o, x: o.x + 2 }));
			churchWall(
				c,
				[0, low, w, foot],
				holes,
				ASHLAR,
				{
					lights: 2,
					bars: [0.5],
					tracery: true,
					frame: TRACERY,
					deep: 0.7
				},
				RIM
			);
			for (const o of holes) frame(c, o, 0.25, 0.12, STONE, false);
			for (const u of [0.9, w - 0.9])
				buttress(
					c,
					u,
					1.8,
					[
						[27, 1.2],
						[37, 0.8]
					],
					ASHLAR,
					STONE,
					low
				);
			if (c.detail) arches(c, [2, w - 2], foot - 1.8, 1.2, 0.2, 0.8, STONE);
		});
		trim(c, ring, foot - 0.6, cornice(0.6, 1), STONE);
		trim(c, ring, 26.4, ledge(0.3, 0.6), STONE);
		cap(c, ring, foot, STONE);
		octagon(c, foot, top);
		for (const u of [-5.6, 5.6])
			for (const v of [-5, 5]) spike(c, [u, foot - 0.4, v], 1.9, 15, STONE);
		dome(c, top);
	});
}

function octagon(c: Clay, foot: number, top: number): void {
	const ring = polygon(8, corner(12), FLAT);
	const half = (foot + top) / 2 + 1;
	around(c, ring, (w) => {
		const low: Opening = { x: w / 2, y: foot + 1.6, w: 2.6, h: half - foot - 3.4, head: 'point' };
		const high: Opening = { x: w / 2, y: half + 1.2, w: 2.8, h: top - half - 3, head: 'point' };
		if (!c.detail) {
			churchWall(c, [0, foot, w, top], [low, high], ASHLAR, { glass: LOUVRE, lights: 2 }, RIM);
			for (const y of [half, top]) bandFar(c, w, y - 0.5, 0.9, STONE);
			return;
		}
		for (const [o, y0, y1] of [
			[low, foot, half],
			[high, half, top]
		] as const) {
			wall(c, [0, y0, w, y1], [o], ASHLAR, {
				glass: LOUVRE,
				lights: 2,
				bars: [0.5],
				tracery: true,
				frame: TRACERY,
				deep: 0.8
			});
			frame(c, o, 0.3, 0.16, STONE, false);
		}
		arches(c, [0.6, w - 0.6], half - 1.4, 0.9, 0.18, 0.7, STONE);
	});
	for (const y of [half, top]) trim(c, ring, y - 0.5, cornice(0.45, 0.9), STONE);
	for (const [x, z] of c.detail ? ring : []) {
		prism(c, rectangle(1.1, 1.1, x * 1.02, z * 1.02), foot, top - 2, ASHLAR);
		spike(c, [x * 1.03, top - 2, z * 1.03], 1, 7, STONE);
	}
	around(c, polygon(8, corner(12.3), FLAT), (w) =>
		wimperg(c, [0.7, w - 0.7], top - 0.2, 4.6, STONE, { buds: 3, field: ASHLAR, eye: 0.6 })
	);
}

/** The hood of ribs, the open lantern on it and the thin spire that ends the tower. */
function dome(c: Clay, y: number): void {
	const curve: V2[] = [
		[corner(11), y],
		[corner(10.6), y + 2.6],
		[corner(9.4), y + 5.2],
		[corner(7.2), y + 7.6],
		[corner(4.9), y + 9.6],
		[corner(4.3), y + 11]
	];
	lathe(c, c.detail ? curve : curve.filter((_, k) => k !== 1 && k !== 4), GREEN, {
		sides: 8,
		faces: true,
		phase: FLAT
	});
	for (let i = 0; i < 8 && c.detail; i++) {
		const a = FLAT + (i / 8) * Math.PI * 2;
		const at = ([r, h]: V2): V3 => [Math.cos(a) * r, h, Math.sin(a) * r];
		for (let k = 0; k + 1 < curve.length; k++)
			limb(c, at(curve[k]!), at(curve[k + 1]!), 0.18, STONE, 1);
	}
	const lamp = polygon(8, corner(4.2), FLAT);
	const foot = y + 11;
	around(c, lamp, (w) => {
		const o: Opening = { x: w / 2, y: foot + 0.8, w: w * 0.6, h: 4.2, head: 'point' };
		churchWall(c, [0, foot, w, foot + 6], [o], STONE, { glass: dim(LOUVRE, 0.6), deep: 0.3 });
		wimperg(c, [0, w], foot + 5.6, 1.9, STONE, { thick: 0.2, buds: 2 });
	});
	for (const [x, z] of lamp) spike(c, [x * 1.05, foot + 3, z * 1.05], 0.4, 5, STONE);
	spire(
		c,
		{ sides: 8, r: corner(4), phase: FLAT, rib: 0.1, buds: 4 },
		[foot + 6, 95.4],
		ASHLAR,
		STONE
	);
	flower(c, [0, 95, 0], 2, STONE);
}
