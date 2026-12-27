// The west front of St. Paul between its two towers: the stepped door in its porch, the great rose
// under a pointed arch above it, and the gable.
import type { Clay, V2, V3 } from '../kit/clay';
import { arches } from '../kit/gothic';
import { sheet, wall } from '../kit/openings';
import { figure } from '../kit/ornament';
import { box, cornice, ledge } from '../kit/shapes';
import { DARK } from '../kit/skins';
import { buttress, circle, rose, trim, wimperg } from './kit-churches';
import { frame, mouth, type Portal, portal, spike } from './kit-gothic';
import { eyeFar, roseFar } from './kit-yonder';
import { ASHLAR, STONE, TILES, TRACERY } from './paul-parts';

const line = (w: number): V2[] => [
	[0, 0],
	[w, 0]
];
/** The porch: its front, the wall behind it, its two sides and the foot of its roof. */
const PORCH = { front: -36.5, wall: -32.6, north: -5.6, south: 5.1, eaves: 8.4, rise: 5 };

export function westFront(c: Clay): void {
	c.along([PORCH.wall, -7.7], [PORCH.wall, 7.4], 0, (w) => {
		const mid = w / 2;
		const edge: V2[] = [
			[0, -1.5],
			[w, -1.5],
			[w, 25],
			[0, 25]
		];
		const eye = circle(mid, 17.8, 3.9, 36);
		sheet(c, edge, c.detail ? [eye] : [], ASHLAR);
		if (c.detail) rose(c, [mid, 17.8], 3.9, TRACERY, { deep: 0.7 });
		else roseFar(c, [mid, 17.8], 3.9, TRACERY, 12);
		frame(c, { x: mid, y: 13.2, w: 9.6, h: 10.8, head: 'point' }, 0.45, 0.3, STONE, false);
		for (const s of [-1, 1])
			frame(c, { x: mid + s * 6.1, y: 14, w: 1, h: 7.4, head: 'point' }, 0.16, 0.12, STONE);
		trim(c, line(w), 12.6, ledge(0.35, 0.6), STONE, false);
		trim(c, line(w), 24.3, cornice(0.4, 0.8), STONE, false);
		if (c.detail) arches(c, [0.4, w - 0.4], 23.2, 1.1, 0.2, 0.75, STONE);
		wimperg(c, [0, w], 24.7, 9.9, STONE, { thick: 0.6, buds: 7, field: ASHLAR, eye: 1 });
		if (!c.detail) c.at(0, 0, 0.6, 0, () => eyeFar(c, mid, 28.1, 1, DARK));
	});
	porch(c);
}

/** The porch in front of the towers, with saints beside the door and steps down to the square. */
function porch(c: Clay): void {
	const { front, wall: back, north, south, eaves, rise } = PORCH;
	c.along([front, north], [front, south], 0, (w) => {
		const p: Portal = {
			door: { x: w / 2, y: 0.3, w: 6, h: 7.6, head: 'point' },
			steps: 4,
			back: 0.55,
			lintel: 3.1
		};
		sheet(
			c,
			[
				[0, -1.5],
				[w, -1.5],
				[w, eaves],
				[w / 2, eaves + rise],
				[0, eaves]
			],
			[mouth(p, c)],
			STONE
		);
		portal(c, p, STONE, TRACERY);
		frame(c, p.door, 0.35, 0.2, STONE, false);
		c.at(0, 0, 0.02, 0, () =>
			wimperg(c, [0.2, w - 0.2], eaves, rise, STONE, { thick: 0.45, buds: 6, eye: 0.8 })
		);
		if (!c.detail) c.at(0, 0, 0.5, 0, () => eyeFar(c, w / 2, eaves + rise * 0.34, 0.8, DARK));
		for (const x of [0.6, w - 0.6]) {
			buttress(c, x, 1.1, [[5.4, 0.7]], ASHLAR, STONE);
			spike(c, [x, eaves - 0.6, 0.1], 1, 5.6, STONE);
			// A saint on a bracket under a small canopy.
			const u = x + (x < w / 2 ? 0.95 : -0.95);
			figure(c, [u, 3.2, 0.32], 1.75, TRACERY);
			if (!c.detail) continue;
			box(c, [u, 2.75, 0.28], [0.7, 0.45, 0.56], STONE, 'n');
			box(c, [u, 5.05, 0.28], [0.75, 0.3, 0.62], STONE, 'n');
			spike(c, [u, 5.1, 0.28], 0.4, 1.5, STONE);
		}
		const n = c.detail ? 3 : 1;
		for (let i = 0; i < n; i++) {
			const out = 0.45 * (n - i);
			box(
				c,
				[w / 2, -1.5, out / 2],
				[7.4 + out, 1.6 + (0.2 * (i + 1) * 3) / n - 0.4, out],
				STONE,
				'n down'
			);
		}
	});
	const sides: [V2, V2][] = [
		[
			[front, south],
			[back, south]
		],
		[
			[back, north],
			[front, north]
		]
	];
	for (const [a, b] of sides)
		c.along(a, b, 0, (w) =>
			wall(c, [0, -1.5, w, eaves], [{ x: w / 2, y: 2.4, w: 1.5, h: 4.4, head: 'point' }], ASHLAR, {
				lights: c.detail ? 2 : 1,
				tracery: c.detail > 0,
				frame: TRACERY,
				deep: 0.5
			})
		);
	roofs(c);
}

/** The two slopes over the porch. */
function roofs(c: Clay): void {
	const { front, wall: back, north, south, eaves, rise } = PORCH;
	const mid = (north + south) / 2;
	for (const [z, s] of [
		[south, 1],
		[north, -1]
	] as const) {
		const roof: V3[] = [
			[front, eaves - 0.1, z + s * 0.3],
			[back, eaves - 0.1, z + s * 0.3],
			[back, eaves + rise, mid],
			[front, eaves + rise, mid]
		];
		c.flat(s > 0 ? roof : roof.reverse(), TILES);
	}
}
