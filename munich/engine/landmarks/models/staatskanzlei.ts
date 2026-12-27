// The Bavarian State Chancellery, 1993: the dome of the old Army Museum of 1905, 52 m high, and on
// both sides long wings of glass. The map calls it 9 m high all over, which is wrong.
import type { Clay, V2 } from '../kit/clay';
import { entablature, pediment, pilaster, row } from '../kit/classic';
import { surround, wall } from '../kit/openings';
import { column, figure } from '../kit/ornament';
import { box, cap, cornice, lathe, ledge, moulding, polygon, rectangle } from '../kit/shapes';
import { BRONZE, COPPER, dim, PANES, skin } from '../kit/skins';
import type { Model } from './model';

const STONE = skin('ashlar', 0xc4b796);
const TRIM = skin('plain', 0xcbbf9f);
const STEEL = skin('plain', 0x9aa3a6);
const GLASS = { ...PANES, tint: [0.5, 0.34, 0.16] as const };
const DOMED = dim(COPPER, 0.9);
const FLAT = skin('plain', 0x8b8d88);

/** Metres from the north end southward (x), and out towards the Hofgarten (z). */
const [LONG, FRONT, BACK] = [189.6, -1.5, -28.5];
const [WEST, EAST, MID] = [82, 112.7, 97.35];

/** A wing: bays of glass between slim steel posts, its top storeys stepping back like a stair. */
function wing(c: Clay, x0: number, x1: number): void {
	const steps = [
		[0, 0, 8.4],
		[2.6, 8.4, 12.6],
		[5.4, 12.6, 16.8]
	] as const;
	const bays = Math.round((x1 - x0) / (c.detail ? 3.6 : 12));
	for (const [set, y0, y1] of steps) {
		const w = x1 - x0;
		const ring = rectangle(w, FRONT - BACK - 2 * set, (x0 + x1) / 2, (FRONT + BACK) / 2);
		for (const i of [0, 2])
			c.along(ring[i]!, ring[(i + 1) % 4]!, 0, () => {
				const from = y0 ? y0 : -1.5;
				wall(c, [0, from, w, y1], [], GLASS);
				if (!c.detail) return;
				for (let k = 0; k <= bays; k++)
					box(c, [(k * w) / bays, from, 0.1], [0.16, y1 - from, 0.2], STEEL, 'n up down');
				for (let y = y0; y < y1 - 1; y += 4.2)
					box(c, [w / 2, y - 0.18, 0.16], [w, 0.36, 0.32], STONE, 'n');
			});
		for (const i of [1, 3])
			c.along(ring[i]!, ring[(i + 1) % 4]!, 0, (l) =>
				wall(c, [0, y0 ? y0 : -1.5, l, y1], [], STONE)
			);
		cap(c, ring, y1 + 0.1, FLAT);
		moulding(c, ring, y1 - 0.3, ledge(0.35, 0.4), STONE);
	}
}

function pavilion(c: Clay, x0: number, x1: number): void {
	const ring = rectangle(x1 - x0, 29.6, (x0 + x1) / 2, -14.8);
	ring.forEach((a, i) =>
		c.along(a, ring[(i + 1) % 4]!, 0, (w) => {
			const n = Math.round(w / 3.3);
			const holes = [1.4, 5.6, 9.8].flatMap((y) => row(n, w, { y, w: 1.6, h: 2.5, head: 'flat' }));
			wall(c, [0, -1.5, w, 14.6], holes, STONE, { glass: PANES, lights: 2 });
		})
	);
	moulding(c, ring, 14, cornice(0.5, 0.8), TRIM);
	cap(c, ring, 14.8, FLAT);
}

/** What is left of the Army Museum: a columned front, a square hall and the drum with its dome. */
function museum(c: Clay): void {
	const ring = rectangle(EAST - WEST, 33.7, MID, 3.9 - 33.7 / 2);
	const top = 21;
	ring.forEach((a, i) =>
		c.along(a, ring[(i + 1) % 4]!, 0, (w) => {
			const n = Math.round(w / 5.2);
			const low = row(n, w, { y: 1.6, w: 1.9, h: 4, head: 'flat' });
			const high = row(n, w, { y: 9.6, w: 2.1, h: 6, head: 'round' });
			wall(c, [0, -1.5, w, top], [...low, ...high], STONE, {
				glass: PANES,
				lights: 2,
				bars: [0.6],
				frame: TRIM
			});
			for (const o of high) surround(c, o, 0.3, 0.14, TRIM);
			for (let k = 0; k <= n; k++)
				pilaster(c, Math.min(Math.max((k * w) / n, 0.6), w - 0.6), 7.6, 1, 10.8, 0.3, TRIM);
			moulding(
				c,
				[
					[0, 0],
					[w, 0]
				],
				6.8,
				ledge(0.3, 0.6),
				TRIM,
				false
			);
			entablature(c, [0, w], top - 2.4, 2.4, 0.9, TRIM, 0.3);
		})
	);
	cap(c, ring, top, FLAT);
	c.at(0, 0, 3.9, 0, () => {
		box(c, [MID, -1.5, 1.95], [17, 3.4, 3.9], STONE, 'n down');
		for (const d of [-6.6, -2.2, 2.2, 6.6])
			column(c, [MID + d, 1.9, 2.7], 0.7, 14.4, TRIM, 'leafed');
		box(c, [MID, 16.3, 1.7], [16.4, 1.7, 3.4], TRIM, 'n');
		c.at(0, 0, 3.4, 0, () =>
			pediment(c, [MID - 8.2, MID + 8.2], 18, 3.6, TRIM, { out: 0.5, deep: 4, roof: DOMED })
		);
	});
	c.at(MID, 0, -13, 0, () => dome(c, top));
}

function dome(c: Clay, y: number): void {
	const r = 9.2;
	const drum = polygon(16, r, Math.PI / 16);
	drum.forEach((a, i) =>
		c.along(a, drum[(i + 1) % 16]!, 0, (w) => {
			wall(c, [0, y - 1, w, y + 11], [{ x: w / 2, y: y + 3, w: 1.6, h: 5, head: 'round' }], STONE, {
				glass: PANES,
				lights: 2,
				frame: TRIM
			});
			column(c, [0, y + 1.4, 0.75], 0.42, 8.2, TRIM);
		})
	);
	moulding(c, drum, y + 0.4, ledge(1.3, 1), TRIM);
	moulding(c, drum, y + 9.6, cornice(1.4, 1.5), TRIM);
	const shell: V2[] = [
		[9.4, 11],
		[9.3, 12.6],
		[8.8, 15],
		[7.6, 17.8],
		[5.7, 20.2],
		[3.4, 21.9],
		[2.2, 22.4]
	];
	lathe(
		c,
		shell.map(([q, h]): V2 => [q, y + h]),
		DOMED,
		{ sides: c.detail ? 32 : 12 }
	);
	const lamp = polygon(8, 1.9, 0);
	lamp.forEach((a, i) =>
		c.along(a, lamp[(i + 1) % 8]!, 0, (w) =>
			wall(
				c,
				[0, y + 22, w, y + 26.4],
				[{ x: w / 2, y: y + 23, w: 0.8, h: 2.6, head: 'round' }],
				STONE,
				{ glass: PANES }
			)
		)
	);
	moulding(c, lamp, y + 26, cornice(0.4, 0.5), TRIM);
	lathe(
		c,
		[
			[2.3, y + 26.5],
			[1.6, y + 28],
			[0.5, y + 28.9]
		],
		DOMED,
		{ sides: 10 }
	);
	figure(c, [0, y + 28.8, 0], 2.1, BRONZE);
}

export const staatskanzlei: Model = {
	name: 'Staatskanzlei',
	at: [540, -550],
	reach: 97,
	make(c, ground) {
		const y = ground(521, -552);
		c.flood = { ground: y, reach: 40, level: 0.6 };
		c.along([555.4, -644.7], [496.3, -464.6], y, () => {
			pavilion(c, 0, 10.2);
			wing(c, 10.2, WEST);
			museum(c);
			wing(c, EAST, LONG - 11);
			pavilion(c, LONG - 11, LONG);
		});
	}
};
