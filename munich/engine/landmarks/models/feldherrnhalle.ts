// The Feldherrnhalle, 1841-1844, after the Loggia dei Lanzi in Florence: three arches on Odeonsplatz
// 20 m high, the stairs between two lions, and the bronze Tilly and Wrede inside.
import type { Clay, V2, V3 } from '../kit/clay';
import { type Opening, surround, wall } from '../kit/openings';
import { figure, limb, lion, lump, parapet } from '../kit/ornament';
import { box, cap, cornice, ledge, moulding, polygon, prism, rectangle } from '../kit/shapes';
import { BRONZE, dim, skin } from '../kit/skins';
import type { Model } from './model';

const STONE = skin('ashlar', 0xc9bc9e);
const SMOOTH = skin('plain', 0xcabda0);
const RELIEF = skin('carved', 0xcabda0);
const MARBLE = skin('plain', 0xd2cbbd);

/** Metres along the front from its east end (x), out towards Odeonsplatz (z). */
const [WIDE, DEEP, FLOOR, TOP] = [34.3, 12.2, 2.9, 17.2];
const PIER = 2.5;
const BAY = (WIDE - 4 * PIER) / 3;
const ARCHES = [0, 1, 2].map(
	(i): Opening => ({
		x: PIER + BAY / 2 + i * (BAY + PIER),
		y: FLOOR,
		w: BAY,
		h: 12.1,
		head: 'round'
	})
);

function pillar(c: Clay, x: number, z: number): void {
	const ring = rectangle(PIER + 0.3, PIER + 0.3, x, z);
	for (const [y, h, out] of [
		[FLOOR, 0.9, 0.25],
		[FLOOR + 6.9, 1.4, 0.4]
	] as const)
		moulding(c, ring, y, y > 4 ? cornice(out, h) : ledge(out, h), SMOOTH);
	// Eight slender shafts bundled round the core, as in Florence.
	for (const [dx, dz] of polygon(8, PIER * 0.6, 0))
		prism(c, polygon(6, 0.3, 0, x + dx, z + dz), FLOOR + 0.9, FLOOR + 6.9, SMOOTH);
}

function stairs(c: Clay): void {
	const n = c.detail ? 17 : 5;
	const mid = WIDE / 2;
	for (let i = 0; i < n; i++) {
		const [y, z] = [(FLOOR * (i + 1)) / n, 5.6 - (i * 5.6) / n];
		c.flat(
			[
				[mid - 3, y - FLOOR / n, z],
				[mid + 3, y - FLOOR / n, z],
				[mid + 3, y, z],
				[mid - 3, y, z]
			],
			STONE
		);
		c.flat(
			[
				[mid - 3, y, z],
				[mid + 3, y, z],
				[mid + 3, y, z - 5.6 / n],
				[mid - 3, y, z - 5.6 / n]
			],
			STONE
		);
	}
	for (const s of [1, -1]) {
		box(c, [mid + s * 4.4, -1.5, 2.85], [2.8, FLOOR + 1.1, 5.7], STONE);
		box(c, [mid + s * 4.4, FLOOR - 0.4, 2.85], [3, 0.35, 5.9], SMOOTH, 'none');
		lion(c, [mid + s * 3.7, FLOOR - 0.05, 3.2], 2.5, Math.PI / 2, MARBLE);
	}
}

function statues(c: Clay): void {
	for (const x of [5.9, 28.3]) {
		box(c, [x, FLOOR, -8.2], [1.9, 2.6, 1.9], MARBLE);
		figure(c, [x, FLOOR + 2.6, -8.2], 3.2, BRONZE);
	}
	box(c, [WIDE / 2, FLOOR, -8.4], [4.6, 2.4, 2.4], MARBLE);
	figure(c, [WIDE / 2, FLOOR + 2.4, -8.2], 3.4, BRONZE);
	if (!c.detail) return;
	limb(c, [WIDE / 2 + 0.6, FLOOR + 2.4, -8], [WIDE / 2 + 0.9, FLOOR + 8, -8.2], 0.06, BRONZE, 1);
	lump(c, [WIDE / 2 + 1.4, FLOOR + 6.6, -8.2], [0.75, 1.1, 0.12], BRONZE, 7);
	figure(c, [WIDE / 2 - 1.4, FLOOR + 2.4, -8], 2.5, BRONZE, 0.5);
}

export const feldherrnhalle: Model = {
	name: 'Feldherrnhalle',
	at: [136, -477],
	reach: 20,
	make(c, ground) {
		const y = ground(139, -488);
		c.flood = { ground: y, reach: 30, level: 0.8 };
		c.along([153.4, -476.4], [120.7, -486.7], y, () => {
			const open = { through: true, deep: PIER };
			c.at(0, FLOOR, 0, 0, () => {
				wall(
					c,
					[0, 0, WIDE, TOP - FLOOR],
					ARCHES.map((o) => ({ ...o, y: 0 })),
					STONE,
					open
				);
				for (const o of ARCHES) surround(c, { ...o, y: 0 }, 0.5, 0.18, SMOOTH, false);
			});
			for (const [a, b] of [
				[
					[WIDE, 0],
					[WIDE, -DEEP]
				],
				[
					[0, -DEEP],
					[0, 0]
				]
			] as [V2, V2][])
				c.along(a, b, FLOOR, (w) =>
					wall(
						c,
						[0, 0, w, TOP - FLOOR],
						[{ x: w / 2, y: 0, w: 6.6, h: 11.2, head: 'round' }],
						STONE,
						open
					)
				);
			prism(c, rectangle(WIDE, DEEP, WIDE / 2, -DEEP / 2), -2.5, FLOOR, STONE, { top: SMOOTH });
			c.flat(
				[
					[0, FLOOR, -DEEP + 1],
					[WIDE, FLOOR, -DEEP + 1],
					[WIDE, TOP, -DEEP + 1],
					[0, TOP, -DEEP + 1]
				],
				dim(STONE, 0.85)
			);
			c.flat(
				[
					[0, FLOOR, -DEEP],
					[0, TOP, -DEEP],
					[WIDE, TOP, -DEEP],
					[WIDE, FLOOR, -DEEP]
				],
				STONE
			);
			cap(c, rectangle(WIDE, DEEP, WIDE / 2, -DEEP / 2), TOP - 1.4, dim(STONE, 0.6), true);
			for (let i = 0; i < 4; i++) pillar(c, PIER / 2 + i * (BAY + PIER), -PIER / 2);
			const ring = rectangle(WIDE, DEEP, WIDE / 2, -DEEP / 2);
			moulding(c, ring, TOP - 0.9, cornice(1, 1.4), SMOOTH);
			cap(c, ring, TOP + 0.5, SMOOTH);
			for (let i = 0; i < 4; i++)
				c.along(ring[i]!, ring[(i + 1) % 4]!, 0, (w) =>
					parapet(c, w, TOP + 0.5, 1.9, SMOOTH, RELIEF)
				);
			for (let i = 0; i < 4; i++) shield(c, PIER / 2 + i * (BAY + PIER));
			stairs(c);
			statues(c);
		});
	}
};

function shield(c: Clay, x: number): void {
	const at: V3 = [x, TOP - 2.7, 0.12];
	lump(c, at, [0.75, 0.95, 0.25], SMOOTH, 8);
}
