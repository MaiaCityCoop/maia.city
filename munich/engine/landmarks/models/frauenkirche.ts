// The Frauenkirche, 1468-1494: a brick hall under one huge roof, and the two towers every view of
// Munich is judged by. The towers are 98.57 m and 98.45 m high; the hall's own heights (eaves about
// 28 m, ridge about 56 m) are read from its proportions, good to a metre or two.
import type { Clay, V2, V3 } from '../kit/clay';
import { arches } from '../kit/gothic';
import { type Opening, sheet, surround, wall } from '../kit/openings';
import { clock, dormer, finial, limb } from '../kit/ornament';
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
import { COPPER, DARK, dim, GOLD, OAK, skin } from '../kit/skins';
import type { Model } from './model';

const BRICK = skin('brick', 0x98644e);
const PLAIN = skin('plaster', 0xcbbba2);
const TILES = skin('tiles', 0x965f4a);
const STONE = skin('ashlar', 0xc3b59a);

/** Metres from the west front along the nave (x) and south of its axis (z). */
const HALL = { from: 16.5, straight: 90, eaves: 28.4, ridge: 56.4, half: 20 };
const CHOIR: V2[] = [
	[90, 20],
	[102.6, 15],
	[109.6, 6],
	[109.6, -6],
	[102.6, -15],
	[90, -20]
];
const TOWER = { deep: 16.4, wide: 15.4, off: 12.1, square: 62, eight: 82 };

function hallSide(c: Clay, a: V2, b: V2, porches: readonly number[]): void {
	c.along(a, b, 0, (length) => {
		const n = Math.round(length / 7.4);
		const bay = length / n;
		const wide = Math.min(3.2, bay * 0.45);
		const holes: Opening[] = Array.from({ length: n }, (_, i) => ({
			x: (i + 0.5) * bay,
			y: 8.2,
			w: wide,
			h: 17.4,
			head: 'point'
		}));
		wall(c, [0, -1, length, HALL.eaves], holes, BRICK, {
			lights: 3,
			bars: [0.26, 0.52, 0.78],
			tracery: true,
			frame: STONE,
			deep: 0.75,
			bar: 0.13
		});
		// The buttresses are inside the church; outside only flat strips show where they stand.
		for (let i = 0; i <= n; i++)
			box(c, [i * bay, -1, 0.2], [1.1, HALL.eaves - 0.4, 0.4], BRICK, 'n down');
		if (c.detail) arches(c, [0, length], HALL.eaves - 1.5, 1.1, 0.4, 0.62, BRICK);
		for (const x of porches) porch(c, x);
	});
}

function porch(c: Clay, x: number): void {
	const door: Opening = { x, y: 0, w: 2.9, h: 5.2, head: 'point' };
	c.at(0, 0, 0.5, 0, () => {
		wall(c, [x - 2.6, -1, x + 2.6, 7.6], [{ ...door, fill: { through: true, deep: 1.3 } }], STONE);
		c.flat(
			[
				[x - 1.5, -1, -1.2],
				[x + 1.5, -1, -1.2],
				[x + 1.5, 5.2, -1.2],
				[x - 1.5, 5.2, -1.2]
			],
			OAK
		);
	});
	box(c, [x - 2.6, -1, 0.25], [0.1, 8.6, 0.5], STONE, 'n down');
	box(c, [x + 2.6, -1, 0.25], [0.1, 8.6, 0.5], STONE, 'n down');
	box(c, [x, 7.6, 0.3], [5.6, 0.4, 0.8], STONE, 'n');
}

function roof(c: Clay): void {
	const { ridge, straight, eaves } = HALL;
	const half = HALL.half + 0.7;
	const low = eaves - 0.5;
	const pitch = (ridge - eaves) / HALL.half;
	const end: V3 = [straight - 4, ridge, 0];
	// Between the towers only a narrow strip of the roof runs on to the west gable.
	const [west, strip] = [4.2, 4.6];
	for (const s of [1, -1]) {
		const main: V3[] = [
			[HALL.from, low, half * s],
			[straight, low, half * s],
			end,
			[HALL.from, ridge, 0]
		];
		const tail: V3[] = [
			[west, ridge - strip * pitch, strip * s],
			[HALL.from, ridge - strip * pitch, strip * s],
			[HALL.from, ridge, 0],
			[west, ridge, 0]
		];
		for (const face of [main, tail]) c.flat(s > 0 ? face : face.reverse(), TILES);
	}
	const rim = CHOIR.map(([x, z], i): V3 => [x + (i > 0 && i < 5 ? 0.6 : 0), low, z * 1.035]);
	for (let i = 0; i < 5; i++) c.flat([rim[i]!, rim[i + 1]!, end], TILES);
	box(c, [(west + straight - 4) / 2, ridge - 0.2, 0], [straight - 4 - west, 0.4, 0.5], TILES);
	for (const [row, up] of [5, 12, 19].entries())
		for (let i = 0; i < 8 - row; i++)
			for (const side of [1, -1]) {
				const x = 23 + i * 8.2 + row * 4.1;
				const z = side * (HALL.half - up / pitch);
				c.at(x, eaves + up, z, side > 0 ? 0 : Math.PI, () =>
					dormer(c, 1.1, 0.7, pitch, BRICK, TILES, DARK)
				);
			}
}

/** The wall between the towers: portal, the great west window and the gable's blind lancets. */
function front(c: Clay): void {
	const [half, rise] = [4.6, 50];
	c.along([4, -half], [4, half], 0, (w) => {
		const window: Opening = { x: half, y: 17.5, w: 4.2, h: 17, head: 'point' };
		wall(c, [0, 14, w, rise], [window], BRICK, {
			lights: 4,
			bars: [0.3, 0.6],
			tracery: true,
			frame: STONE,
			deep: 0.8
		});
		c.flat(
			[
				[0, rise, 0],
				[w, rise, 0],
				[half, HALL.ridge, 0]
			],
			BRICK
		);
		for (const [x, h] of [
			[1.8, 9],
			[half, 12.5],
			[w - 1.8, 9]
		] as const)
			niche(c, { x, y: 38.5, w: 1.5, h, head: 'point' });
	});
	c.along([0.4, -half], [0.4, half], 0, (w) => {
		const door: Opening = { x: half, y: 0, w: 5.4, h: 10.5, head: 'point' };
		wall(c, [0, -1, w, 14.4], [{ ...door, fill: { through: true, deep: 2.4 } }], BRICK);
		surround(c, door, 0.5, 0.25, STONE, false);
		c.at(0, 0, -2.3, 0, () => {
			c.flat(
				[
					[1, -1, 0],
					[w - 1, -1, 0],
					[w - 1, 11, 0],
					[1, 11, 0]
				],
				STONE
			);
			c.flat(
				[
					[half - 2, -1, 0.1],
					[half + 2, -1, 0.1],
					[half + 2, 4.8, 0.1],
					[half - 2, 4.8, 0.1]
				],
				OAK
			);
		});
	});
	c.flat(
		[
			[0.2, 14.4, -half],
			[0.2, 14.4, half],
			[4, 17.2, half],
			[4, 17.2, -half]
		],
		TILES
	);
}

/** A blind window: a shallow recess with pale plaster in it. */
function niche(c: Clay, o: Opening): void {
	c.at(0, 0, 0.05, 0, () => surround(c, o, 0.18, 0.1, BRICK));
	c.at(0, 0, 0.04, 0, () => sheet(c, blind(o), [], PLAIN));
}
const blind = (o: Opening): V2[] => {
	const [a, b, top] = [o.x - o.w / 2, o.x + o.w / 2, o.y + o.h];
	return [
		[a, o.y],
		[b, o.y],
		[b, top - o.w * 0.87],
		[b - o.w * 0.18, top - o.w * 0.4],
		[o.x, top],
		[a + o.w * 0.18, top - o.w * 0.4],
		[a, top - o.w * 0.87]
	];
};

const STOREYS = [-1, 12.5, 24.5, 36.5, 48.5, TOWER.square];

function shaft(c: Clay): void {
	const { deep, wide } = TOWER;
	const ring = rectangle(deep, wide);
	ring.forEach((a, side) => {
		const b = ring[(side + 1) % 4]!;
		c.along(a, b, 0, (w) => {
			for (let k = 0; k + 1 < STOREYS.length; k++) {
				const [y0, y1] = [STOREYS[k]!, STOREYS[k + 1]!];
				const slit: Opening = { x: w / 2, y: y0 + 3.4, w: 0.95, h: 5.4, head: 'point' };
				wall(c, [0, y0, w, y1], k === 4 ? [] : [slit], BRICK, { glass: DARK, deep: 0.8 });
				if (!c.detail) continue;
				for (const x of [w * 0.335, w * 0.665])
					box(c, [x, y0, 0.12], [0.5, y1 - y0 - 1.6, 0.24], BRICK, 'n down');
				arches(c, [1.6, w - 1.6], y1 - 2.4, 1.7, 0.24, 1.02, BRICK);
			}
			clock(c, [w / 2, 55.4, 0.3], 2.75, { rim: STONE });
		});
	});
	// Corner strips run the whole height and give the towers their upright lines.
	for (const [x, z] of ring)
		box(c, [x * 0.955, -1, z * 0.955], [1.9, TOWER.square + 1, 1.9], BRICK);
	for (const y of STOREYS.slice(1)) moulding(c, ring, y - 0.5, ledge(0.65, 0.7), STONE);
	// The eight sides above are narrower than the shaft, so its top shows beside them.
	cap(c, ring, TOWER.square + 0.2, COPPER);
}

function octagon(c: Clay): void {
	const { square, eight, wide } = TOWER;
	const r = wide / 2 / Math.cos(Math.PI / 8);
	const ring = polygon(8, r, Math.PI / 8);
	const floors = [square, 71.6, eight];
	ring.forEach((a, i) => {
		const b = ring[(i + 1) % 8]!;
		c.along(a, b, 0, (w) => {
			for (let k = 0; k < 2; k++) {
				const [y0, y1] = [floors[k]!, floors[k + 1]!];
				const h = y1 - y0 - 3;
				const holes = [0.31, 0.69].map(
					(x): Opening => ({ x: w * x, y: y0 + 1.1, w: 1.35, h, head: 'point' })
				);
				wall(c, [0, y0, w, y1], holes, BRICK, { glass: dim(OAK, 0.5), deep: 0.5 });
				if (c.detail) arches(c, [0.5, w - 0.5], y1 - 1.5, 1, 0.2, 0.55, BRICK);
			}
		});
		box(c, [a[0] * 0.985, square, a[1] * 0.985], [0.9, eight - square, 0.9], BRICK);
	});
	// Where the square turns into eight sides, a little roof fills each corner.
	for (const [sx, sz] of [
		[1, 1],
		[1, -1],
		[-1, -1],
		[-1, 1]
	] as const) {
		const [far, near] = [wide / 2, (wide / 2) * Math.tan(Math.PI / 8)];
		const p: V3 = [sx * far, square, sz * far];
		const top: V3 = [sx * (far + near) * 0.5, square + 5, sz * (far + near) * 0.5];
		const [q, s]: V3[] = [
			[sx * far, square, sz * near],
			[sx * near, square, sz * far]
		] as V3[];
		const flip = sx * sz > 0;
		c.flat(flip ? [p, q!, top] : [q!, p, top], COPPER);
		c.flat(flip ? [s!, p, top] : [p, s!, top], COPPER);
	}
	for (const y of [71.6, eight]) moulding(c, ring, y - 0.5, cornice(0.5, 0.9), STONE);
	cap(c, ring, eight + 0.4, COPPER);
}

const HOOD: V2[] = [
	[8.1, 82.3],
	[7.75, 82.9],
	[7.95, 84.4],
	[7.8, 86.2],
	[7.2, 87.9],
	[6.1, 89.4],
	[4.6, 90.5],
	[3.1, 91.2],
	[2.35, 91.9],
	[2.5, 92.2]
];

function hood(c: Clay, top: number): void {
	const sides = c.detail ? 32 : 12;
	// Its rim runs in under the lantern, which is narrower than the opening.
	const rim: V2 = [1.8, 92.2];
	lathe(c, [...(c.detail ? HOOD : HOOD.slice(0, -1)), rim], COPPER, { sides });
	if (c.detail)
		for (let i = 0; i < 8; i++) {
			const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
			for (let k = 1; k + 2 < HOOD.length; k++) {
				const at = ([r, y]: V2): V3 => [Math.cos(a) * r, y, Math.sin(a) * r];
				limb(c, at(HOOD[k]!), at(HOOD[k + 1]!), 0.16, COPPER, 1);
			}
		}
	const lamp = polygon(8, 1.95, Math.PI / 8);
	lamp.forEach((a, i) =>
		c.along(a, lamp[(i + 1) % 8]!, 92.2, (w) =>
			wall(c, [0, 0, w, 2.7], [{ x: w / 2, y: 0.4, w: w * 0.55, h: 1.9, head: 'round' }], COPPER, {
				glass: DARK,
				deep: 0.25
			})
		)
	);
	const cap: V2[] = [
		[2.45, 94.8],
		[2.4, 95.2],
		[2.1, 95.9],
		[1.3, 96.6],
		[0.5, 97.1],
		[0.16, 97.5]
	];
	lathe(c, cap, COPPER, { sides: c.detail ? 16 : 8 });
	finial(c, [0, 97.3, 0], 0.36, top - 97.95, GOLD);
}

export const frauenkirche: Model = {
	name: 'Frauenkirche',
	at: [-142, -130],
	reach: 65,
	// From Marienplatz the houses hide its foot; the small parts of its towers are a dot there.
	near: 90,
	make(c, ground) {
		const y = ground(-196.7, -129.5);
		c.flood = { ground: y, reach: 70, level: 0.7 };
		c.at(-196.7, y, -129.6, -0.0147, () => {
			hallSide(c, [HALL.from, 20], CHOIR[0]!, [11.7, 48.2]);
			for (let i = 0; i < 5; i++) hallSide(c, CHOIR[i]!, CHOIR[i + 1]!, []);
			hallSide(c, CHOIR[5]!, [HALL.from, -20], [73.5 - 47, 73.5 - 10.4]);
			moulding(
				c,
				[[HALL.from, 20], ...CHOIR, [HALL.from, -20]],
				HALL.eaves - 0.5,
				cornice(0.7, 0.8),
				STONE,
				false
			);
			moulding(
				c,
				[[HALL.from, 20], ...CHOIR, [HALL.from, -20]],
				-0.6,
				[
					[0.3, 0],
					[0.3, 1.7],
					[0, 2]
				],
				STONE,
				false
			);
			roof(c);
			front(c);
			for (const [side, top] of [
				[-1, 98.57],
				[1, 98.45]
			] as const)
				c.at(8.25, 0, side * TOWER.off, 0, () => {
					shaft(c);
					octagon(c);
					hood(c, top);
				});
		});
		sacristy(c, y);
	}
};

/** The low sacristy that leans on the north side of the choir, by its mapped outline. */
function sacristy(c: Clay, y: number): void {
	const ring: V2[] = [
		[-91.2, -142.6],
		[-85.9, -147.3],
		[-91, -152.5],
		[-105.9, -157.3],
		[-128.9, -156.7],
		[-128.7, -150.6],
		[-107.2, -151.1],
		[-95.2, -147.1]
	];
	c.at(0, y, 0, 0, () => {
		prism(c, ring, -1, 9, BRICK);
		moulding(c, ring, 8.6, cornice(0.4, 0.6), STONE);
		for (const piece of [
			[0, 1, 2, 7],
			[2, 3, 6, 7],
			[3, 4, 5, 6]
		])
			cap(
				c,
				piece.map((i) => ring[i]!),
				9.2,
				TILES
			);
		const high: V3[] = ring.map(([x, z], i) => [x, i > 4 || i === 0 ? 13.5 : 9.2, z]);
		for (const [a, b] of [
			[1, 2],
			[2, 3],
			[3, 4]
		] as const) {
			const [p, q] = [high[a]!, high[b]!];
			const back = [7, 6, 5];
			const [s, t] = [
				high[a === 1 ? 0 : Math.min(back[a - 1]! + 1, 7)]!,
				high[b === 2 ? 7 : back[b - 2]!]!
			];
			c.flat([p, q, t], TILES);
			c.flat([p, t, s], TILES);
		}
	});
}
