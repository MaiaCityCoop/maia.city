// The Nationaltheater, 1818 and rebuilt in 1963: eight Corinthian columns on Max-Joseph-Platz and
// two gables one above the other. The map calls the whole house 15 m high; the heights here are
// read off photographs, so they are good to a metre or two.
import type { Clay, V2, V3 } from '../kit/clay';
import { entablature, pediment, pilaster, row } from '../kit/classic';
import { surround, wall } from '../kit/openings';
import { column, figure, lump } from '../kit/ornament';
import { box, cap, cornice, gable, ledge, moulding, prism, rectangle } from '../kit/shapes';
import { BRONZE, PANES, skin } from '../kit/skins';
import type { Model } from './model';

const STONE = skin('ashlar', 0xcfc3a6);
const WALL = skin('plaster', 0xd8c9a4);
const TRIM = skin('plain', 0xddd2b8);
const ROOF = skin('copper', 0x7d8f86);
const MOSAIC = skin('fresco', 0x9fa8b8);
const FIELD = skin('plain', 0x9f8f74);

/** Metres along the front from north (x), and out over the square (z). */
const [WIDE, DEEP] = [56.8, 111];
const PORCH = { from: 10.1, to: 46.3, out: 6.9, floor: 2.1, order: 11.9 };
const MID = (PORCH.from + PORCH.to) / 2;

function porch(c: Clay): void {
	const { from, to, out, floor, order } = PORCH;
	const n = c.detail ? 12 : 3;
	for (let i = 0; i < n; i++) {
		const d = 3.7 * (1 - (i + 1) / n);
		box(
			c,
			[MID, -1.5, (out + d) / 2],
			[to - from - 1, 1.5 + (floor * (i + 1)) / n, out + d],
			STONE,
			'n down'
		);
	}
	for (const x of [from + 0.5, to - 0.5])
		box(c, [x, -1.5, out / 2 + 1.9], [2.6, 3.7, out + 3.8], STONE, 'n down');
	const step = (to - from - 3.4) / 7;
	for (let i = 0; i < 8; i++)
		column(c, [from + 1.7 + i * step, floor, out - 1.2], 0.72, order, TRIM, 'leafed');
	const y = floor + order;
	const ring: V2[] = [
		[from, 0],
		[from, out],
		[to, out],
		[to, 0]
	];
	c.at(0, 0, out, 0, () => {
		entablature(c, [from, to], y, 2.5, 0.8, TRIM, 0.02);
		pediment(c, [from - 0.3, to + 0.3], y + 2.5, 5.4, TRIM, {
			out: 0.9,
			field: FIELD,
			deep: out + 4,
			roof: ROOF
		});
		gods(c, y + 2.6, 5);
	});
	prism(c, ring.reverse(), y, y + 2.5, STONE, { top: ROOF });
	cap(c, ring, y, WALL, true);
	for (const [a, b] of [
		[
			[from, 0],
			[from, out]
		],
		[
			[to, out],
			[to, 0]
		]
	] as [V2, V2][])
		c.along(a, b, 0, (w) => entablature(c, [0, w], y, 2.5, 0.8, TRIM, 0.02));
	const doors = row(5, 27, { y: floor, w: 2.5, h: 4.6, head: 'round' }, MID - 13.5);
	const over = row(5, 27, { y: floor + 6.4, w: 2.2, h: 3.7, head: 'round' }, MID - 13.5);
	wall(c, [from, 0, to, y], [...doors, ...over], WALL, {
		glass: PANES,
		lights: 2,
		bars: [0.6],
		frame: TRIM,
		deep: 0.5
	});
	for (const o of [...doors, ...over]) surround(c, o, 0.3, 0.12, TRIM);
}

/** Apollo and the Muses in the lower gable: only as rounded shapes, tallest in the middle. */
function gods(c: Clay, y: number, rise: number): void {
	if (!c.detail) return;
	const half = (PORCH.to - PORCH.from) / 2;
	for (let i = -7; i <= 7; i++) {
		const h = Math.min(rise * (1 - Math.abs(i * 2) / half) * 0.8, 3.7);
		if (h > 0.9) figure(c, [MID + i * 1.95, y, 0.28], h, TRIM, i * 0.12);
	}
}

/** The block of the auditorium behind, with the second gable and its mosaic. */
function upper(c: Clay): void {
	const [from, to, back] = [PORCH.from + 1, PORCH.to - 1, -DEEP + 6];
	const [y0, y1] = [17, 27.6];
	const ring = rectangle(to - from, -4 - back, (from + to) / 2, (back - 4) / 2);
	ring.forEach((a, i) =>
		c.along(a, ring[(i + 1) % 4]!, 0, (w) => {
			const n = i === 0 ? 7 : i === 2 ? 5 : 16;
			const windows = row(
				n,
				w - 2,
				{ y: y0 + 3.4, w: 1.5, h: 3.2, head: i === 0 ? 'round' : 'flat' },
				1
			);
			wall(c, [0, y0 - 3, w, y1], windows, WALL, { glass: PANES, lights: 2, frame: TRIM });
			for (const o of windows) surround(c, o, 0.24, 0.1, TRIM);
			for (let k = 0; k <= n; k++)
				pilaster(c, 1 + (k * (w - 2)) / n, y0 + 1.6, 0.85, 7, 0.22, TRIM);
			entablature(c, [0, w], y1 - 1.9, 1.9, 0.7, TRIM, 0.05);
		})
	);
	c.at(0, 0, -4, 0, () => {
		pediment(c, [from, to], y1, 6.3, TRIM, { out: 0.9, field: MOSAIC, deep: 0.12 });
		lump(c, [MID, y1 + 7.2, 0.2], [0.8, 1, 0.5], BRONZE, 6);
	});
	c.at(0, 0, 0, Math.PI / 2, () =>
		gable(c, [back, -to, -4.05, -from], y1, 6.2, ROOF, { over: 0.6, gables: WALL })
	);
}

function wings(c: Clay): void {
	const ring = rectangle(WIDE, DEEP, WIDE / 2, -DEEP / 2);
	const top = 16.6;
	const face = (w: number, n: number) => {
		const low = row(n, w, { y: 1.4, w: 1.7, h: 3.2, head: 'round' });
		const high = row(n, w, { y: 8.2, w: 1.7, h: 4.2, head: 'round' });
		wall(c, [0, -1.5, w, 6.6], low, STONE, { lights: 2, bars: [0.55], frame: TRIM, glass: PANES });
		wall(c, [0, 6.6, w, top], high, WALL, { lights: 2, bars: [0.55], frame: TRIM, glass: PANES });
		for (const o of high) surround(c, o, 0.26, 0.12, TRIM);
		moulding(
			c,
			[
				[0, 0],
				[w, 0]
			],
			6.3,
			ledge(0.25, 0.5),
			TRIM,
			false
		);
		entablature(c, [0, w], top - 1.9, 1.9, 0.65, TRIM, 0.05);
	};
	const { from, to } = PORCH;
	c.along([0, 0], [from, 0], 0, (w) => face(w, 2));
	c.along([to, 0], [WIDE, 0], 0, (w) => face(w, 2));
	c.along(ring[1]!, ring[2]!, 0, (w) => face(w, 22));
	c.along(ring[2]!, ring[3]!, 0, (w) => face(w, 11));
	c.along(ring[3]!, ring[0]!, 0, (w) => face(w, 22));
	const flat: V3[] = ring.map(([x, z]): V3 => [x, top + 0.2, z]);
	c.flat(flat, ROOF);
	moulding(c, ring, top - 0.2, cornice(0.5, 0.4), TRIM);
}

export const nationaltheater: Model = {
	name: 'Nationaltheater',
	at: [298, -241],
	reach: 65,
	make(c, ground) {
		const y = ground(234, -255);
		c.flood = { ground: y, reach: 32, level: 0.85 };
		c.along([254.9, -282.8], [239.3, -228.2], y, () => {
			wings(c);
			upper(c);
			porch(c);
		});
	}
};
