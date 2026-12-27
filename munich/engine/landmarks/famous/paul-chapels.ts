// The low rooms around St. Paul: chapels and sacristies at the foot of the great tower, the chapel
// beside the south arm of the transept, and the stair in the northern corner.
import type { Clay, V2, V3 } from '../kit/clay';
import { cornice, polygon, prism } from '../kit/shapes';
import { trim } from './kit-churches';
import { churchWall } from './kit-yonder';
import { ASHLAR, bays, line, STONE, TILES } from './paul-parts';

/** Where the south aisle ends and the chapel beside the transept begins. */
export const SIDE = -2.8;

/** The low chapels and sacristies around the foot of the great tower, as the map draws them. */
const EAST: V2[][] = [
	[
		[16.7, 13.7],
		[27.6, 13.7],
		[29.2, 10.6],
		[31.5, 10.6],
		[31.5, 6]
	],
	[
		[31.6, -6],
		[31.6, -13.4],
		[25.6, -13.4],
		[25.6, -17],
		[16.7, -17]
	]
];
export function chapels(c: Clay): void {
	for (const ring of EAST)
		for (let i = 0; i + 1 < ring.length; i++) {
			const [a, b] = [ring[i]!, ring[i + 1]!];
			const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
			const n = l > 8 ? 2 : 1;
			const w = l > 4 ? 2.2 : 1.1;
			bays(
				c,
				a,
				b,
				n,
				[-1.5, 11],
				{ y: 3.4, w, h: 5.4, lights: l > 4 ? 2 : 1 },
				n > 1 ? [[7.6, 0.9]] : null
			);
			line(c, a, b, 10.4, 0.4, 0.7);
			const up = ([x, z]: V2): V3 => [Math.min(x, 28.6), 16, Math.sign(z) * 6];
			const out = ([x, z]: V2): V3 => [x > 28 ? x + 0.4 : x, 10.9, z + Math.sign(z) * 0.4];
			c.flat([out(a), out(b), up(b), up(a)], TILES);
		}
	annex(c, [16.7, 20.4], 13.6, 18.6, [9, 12.5], 1.1);
	annex(c, [SIDE, 4.5], 13.4, 18.4, [11.5, 15], 2.6);
	stairs(c);
}

/** A room built on to the south side from x0 to x1, out to z1, under a roof leaning on the wall. */
function annex(
	c: Clay,
	[x0, x1]: readonly [number, number],
	z0: number,
	z1: number,
	[eaves, top]: readonly [number, number],
	wide: number
): void {
	const walls: [V2, V2][] = [
		[
			[x0, z0],
			[x0, z1]
		],
		[
			[x0, z1],
			[x1, z1]
		],
		[
			[x1, z1],
			[x1, z0]
		]
	];
	walls.forEach(([a, b], i) => {
		const w = i === 1 ? wide : 1.1;
		const lights = w > 2 ? 3 : 1;
		bays(c, a, b, 1, [-1.5, eaves], { y: 3.2, w, h: eaves * 0.5, lights }, null);
		line(c, a, b, eaves - 0.6, 0.35, 0.6);
	});
	c.flat(
		[
			[x0 - 0.3, eaves - 0.1, z1 + 0.35],
			[x1 + 0.3, eaves - 0.1, z1 + 0.35],
			[x1 + 0.3, top, z0],
			[x0 - 0.3, top, z0]
		],
		TILES
	);
	for (const x of [x0 - 0.01, x1 + 0.01]) {
		const side: V3[] = [
			[x, eaves - 0.2, z1],
			[x, eaves - 0.2, z0],
			[x, top - 0.1, z0]
		];
		c.flat(x < x1 ? side.reverse() : side, ASHLAR);
	}
}

/** The round stair in the northern corner between the transept and the great tower. */
function stairs(c: Clay): void {
	const ring = polygon(8, 2, Math.PI / 8, 20.5, -18);
	ring.forEach((a, i) =>
		c.along(a, ring[(i + 1) % 8]!, 0, (w) =>
			churchWall(
				c,
				[0, -1.5, w, 13.5],
				i % 2 ? [{ x: w / 2, y: 3 + i, w: 0.5, h: 1.9, head: 'point' }] : [],
				ASHLAR
			)
		)
	);
	trim(c, ring, 13, cornice(0.25, 0.5), STONE);
	prism(c, polygon(8, 2.3, Math.PI / 8, 20.5, -18), 13.5, 18.5, TILES, {
		taper: 0,
		about: [20.5, -18]
	});
}
