// The Maximilianeum, 1874, by Friedrich Bürklein: 150 metres of golden terracotta on the high bank
// where the Maximilianstraße ends, two storeys of arcades, a higher middle, and an open tower at
// either end. x runs along the front from north to south, z out towards the river and the town.
import type { Clay } from '../../landmarks/kit/clay';
import { pilaster } from '../../landmarks/kit/classic';
import { type Opening, surround, wall } from '../../landmarks/kit/openings';
import { balustrade, column, figure } from '../../landmarks/kit/ornament';
import { box, cap, cornice, ledge, moulding } from '../../landmarks/kit/shapes';
import { dim, PANES, skin } from '../../landmarks/kit/skins';
import type { Model } from '../../landmarks/models/model';
import { type Face, FLAT_ROOF, house, type Rect, ringOf, storeys, walls } from './kit';

const GOLDEN = skin('ashlar', 0xc9a877);
const TRIM = skin('plain', 0xd6bb8d);
const RED = skin('plain', 0xa8714b);
const FIGURE = skin('plain', 0xcdb68e);
const FOOT = -6;
const GLASS = { glass: PANES, lights: 2, bars: [0.62], thin: true };

/** Round arches between flat piers, bay after bay: the lower ones broad, the upper ones slender. */
function arcade(c: Clay, [x0, x1]: readonly [number, number], z: number, top: number): void {
	const w = x1 - x0;
	const bays = Math.max(Math.round(w / 4.55), 1);
	const at = (i: number) => ((i + 0.5) * w) / bays;
	const open: Opening[] = Array.from({ length: bays }, (_, i) => i).flatMap((i): Opening[] => [
		{ x: at(i), y: 0.9, w: 2.6, h: 6.2, head: 'round' },
		{ x: at(i), y: 10.2, w: 2.4, h: 6.2, head: 'round' }
	]);
	c.at(x0, 0, z, 0, () => {
		wall(c, [0, FOOT, w, top], open, GOLDEN, { ...GLASS, deep: 0.9 });
		for (const o of open) surround(c, o, 0.32, 0.14, TRIM);
		for (let i = 0; i <= bays; i++) {
			const x = Math.min(Math.max((i * w) / bays, 0.45), w - 0.45);
			pilaster(c, x, 0, 0.8, 8, 0.32, TRIM);
			pilaster(c, x, 9.6, 0.7, top - 11.4, 0.3, TRIM);
			if (c.detail && i < bays) box(c, [at(i), 17.2, 0.1], [2.6, 0.9, 0.2], RED, 'n');
		}
		for (const [y, out, h] of [
			[8.3, 0.55, 0.9],
			[-0.4, 0.4, 0.6]
		] as const)
			box(c, [w / 2, y, out / 2], [w, h, out], TRIM, 'n');
		box(c, [w / 2, top - 1.5, 0.35], [w, 0.7, 0.7], TRIM, 'n');
		box(c, [w / 2, top - 0.8, 0.5], [w, 0.5, 1], TRIM, 'n');
		c.at(0, 0, 0.5, 0, () => balustrade(c, w, top, 1.3, TRIM));
	});
}

/** A range of the front: arches towards the town, plain storeys behind. */
function range(c: Clay, [x0, x1]: readonly [number, number], z0: number, z1: number, top: number) {
	const face: Face = {
		stone: GOLDEN,
		trim: TRIM,
		every: 4.6,
		fill: GLASS,
		rows: storeys(3, 1.4, 5.6, 1.5, 2.9, 'round')
	};
	walls(c, ringOf([x0, z0, x1, z1]), [FOOT, top], { ...face, blind: [1, 3], leave: [0] });
	cap(c, ringOf([x0, z0, x1, z1]), top, FLAT_ROOF);
	arcade(c, [x0, x1], z1, top);
}

/** The open towers at both ends: three storeys of arches one looks right through. */
function tower(c: Clay, x: number, z: number): void {
	const half = 3.75;
	const ring = ringOf([-half, -half, half, half]);
	c.at(x, 0, z, 0, () => {
		ring.forEach((a, i) =>
			c.along(a, ring[(i + 1) % 4]!, 0, (w) => {
				const holes: Opening[] = [
					{ x: w / 2, y: 0.9, w: 3, h: 6.2, head: 'round' },
					{ x: w / 2, y: 10.2, w: 3, h: 6.6, head: 'round' }
				];
				wall(c, [0, FOOT, w, 19.6], holes, GOLDEN, { ...GLASS, deep: 0.8 });
				for (const o of holes) surround(c, o, 0.32, 0.14, TRIM);
				for (const s of [0.5, w - 0.5]) {
					pilaster(c, s, 0, 0.8, 8, 0.32, TRIM);
					pilaster(c, s, 9.6, 0.8, 9, 0.32, TRIM);
				}
				// The top storey is only columns and air.
				for (const s of [0.6, w / 2, w - 0.6]) column(c, [s, 20.8, -0.6], 0.34, 5.4, TRIM);
				balustrade(c, w, 20.4, 1, TRIM);
			})
		);
		for (const y of [8.3, 19.6]) moulding(c, ring, y, cornice(0.5, 0.9), TRIM);
		cap(c, ring, 20.5, FLAT_ROOF);
		moulding(
			c,
			ring,
			26.2,
			[
				[-0.9, 0],
				[0.1, 0],
				[0.1, 0.8],
				[0.7, 1.4],
				[0.7, 1.8],
				[0, 1.9]
			],
			TRIM
		);
		cap(c, ring, 28.1, FLAT_ROOF);
		cap(c, ringOf([-half + 0.9, -half + 0.9, half - 0.9, half - 0.9]), 26.2, TRIM, true);
		for (const [u, v] of ring) box(c, [u * 0.94, 28, v * 0.94], [0.5, 1.5, 0.5], TRIM);
	});
}

/** The middle, a storey higher, with its great arches, its frieze of gold and a figure on top. */
function centre(c: Clay): void {
	const [x0, x1, z, top] = [-11.2, 9.9, 9.9, 27.6];
	const w = x1 - x0;
	walls(c, ringOf([x0, -11, x1, z]), [FOOT, top], { stone: GOLDEN, leave: [0] });
	cap(c, ringOf([x0, -11, x1, z]), top, FLAT_ROOF);
	c.at(x0, 0, z, 0, () => {
		const holes: Opening[] = [0, 1, 2].flatMap((i): Opening[] => {
			const x = ((i + 0.5) * w) / 3;
			return [
				{ x, y: 0.4, w: 3.7, h: 7, head: 'round' },
				{ x, y: 10, w: 3.7, h: 9, head: 'round' }
			];
		});
		wall(c, [0, FOOT, w, top], holes, GOLDEN, { ...GLASS, lights: 3, deep: 1 });
		for (const o of holes) surround(c, o, 0.4, 0.18, TRIM);
		for (let i = 0; i <= 3; i++) {
			const x = Math.min(Math.max((i * w) / 3, 0.7), w - 0.7);
			pilaster(c, x, 0, 1.1, 8, 0.4, TRIM);
			pilaster(c, x, 9.6, 1.1, 11, 0.4, TRIM);
		}
		for (const y of [8.3, 21]) box(c, [w / 2, y, 0.3], [w, 0.9, 0.6], TRIM, 'n');
		// The painted frieze under the edge of the roof, gold ground and small figures.
		box(c, [w / 2, 22.6, 0.06], [w - 2, 2.7, 0.12], skin('fresco', 0xd8b465), 'n');
		moulding(
			c,
			[
				[0, 0],
				[w, 0]
			],
			top - 1.3,
			cornice(0.75, 1.4),
			TRIM,
			false
		);
	});
	for (const x of [x0 + 1, x1 - 1]) figure(c, [x, top, z - 0.9], 2.6, FIGURE);
	figure(c, [(x0 + x1) / 2, top, z - 0.9], 3.6, FIGURE);
}

function behind(c: Clay): void {
	const face: Face = {
		stone: skin('plaster', 0xcdb48a),
		trim: TRIM,
		every: 4.2,
		fill: GLASS
	};
	// As many storeys as fit: a window that reached over the roof would tear the wall open.
	const flat = (r: Rect, top: number) => {
		const n = top < 17 ? 3 : 4;
		const high = Math.min((top - 5.2) / (n - 1), 4.9);
		house(c, r, FOOT, top, { ...face, rows: storeys(n, 1.4, high, 1.5, 2.7) });
	};
	flat([-41.6, -11.4, 40.4, 5.4], 20.6);
	flat([-21.8, -41.4, 20, -11], 20.2);
	flat([-48, -71.6, -34, -29.8], 18.4);
	flat([-74.2, -31.4, -48, -11], 18.4);
	flat([32, -71.8, 46.4, -29.2], 18.4);
	flat([41.2, -32.6, 61.6, -21.6], 15.4);
}

export const maximilianeum: Model = {
	name: 'Maximilianeum',
	at: [1416, 110],
	reach: 92,
	make(c, ground) {
		// It stands on the edge of the high bank; the front's foot decides, the back digs in.
		const y = ground(1378, 109);
		c.flood = { ground: y, reach: 30, level: 1 };
		c.at(1391, y, 113, Math.atan2(0.96, -0.281), () => {
			behind(c);
			range(c, [-66, -42.4], 5.4, 12.3, 18.4);
			range(c, [41, 65], 5, 11.7, 18.4);
			range(c, [-30.4, -11], 5.4, 8.9, 21.6);
			range(c, [9.8, 29.4], 5.1, 8.9, 21.6);
			range(c, [-42.5, -30.3], 5.4, 14, 24);
			range(c, [29.3, 41.1], 5.1, 13.6, 24);
			centre(c);
			tower(c, -70, 9.35);
			tower(c, 68.9, 8.6);
			moulding(c, ringOf([-66, 5.4, 65, 11.6]), -1.2, ledge(0.6, 0.8), dim(TRIM, 0.86));
		});
	}
};
