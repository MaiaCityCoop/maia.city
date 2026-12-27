// The Asamkirche, 1733-1746: the house church of two brothers, ten metres of street front in
// Sendlinger Strasse. Its doorway grows out of rough rock, with St. John Nepomuk above.
import type { Clay, V2 } from '../kit/clay';
import { entablature, pilaster, urn } from '../kit/classic';
import { type Opening, shaped, sheet, surround, wall } from '../kit/openings';
import { column, figure, finial, lump } from '../kit/ornament';
import { cornice, gable, lid, moulding, outward, polygon, prism } from '../kit/shapes';
import { LEAD, OAK, skin } from '../kit/skins';
import type { Model } from './model';

const WALL = skin('plaster', 0xd9b48e);
const TRIM = skin('plain', 0xe5d9c2);
const ROCK = skin('rustic', 0x8f8778);
const RED = skin('plain', 0x9c5a48);
const TILES = skin('tiles', 0x965f4a);
/** The church behind the front, as the map draws it. */
const BODY: V2[] = [
	[-448.8, 246.1],
	[-459.7, 236.1],
	[-453.9, 228.8],
	[-442.5, 238.2],
	[-430.5, 252.7],
	[-438.9, 257.9]
];

/** The front swells out in the middle; its gable is a curve that breaks back on itself. */
function gableLine(w: number, detail: 0 | 1): V2[] {
	const n = detail ? 6 : 2;
	const half = w / 2;
	const side = Array.from({ length: n + 1 }, (_, i): V2 => {
		const t = i / n;
		return [half - 0.4 - 1.9 * t, 17.2 + 3.1 * t ** 1.8];
	});
	const arc = Array.from({ length: n + 1 }, (_, i): V2 => {
		const a = (i / n) * (Math.PI / 2);
		return [2.6 * Math.cos(a), 20.9 + 2.1 * Math.sin(a)];
	});
	const right: V2[] = [[half, 0], [half, 17.2], ...side, ...arc];
	const flip = right.slice(0, -1).reverse();
	return [...right.map(([x, y]): V2 => [half + x, y]), ...flip.map(([x, y]): V2 => [half - x, y])];
}

function front(c: Clay, w: number): void {
	const mid = w / 2;
	const door: Opening = { x: mid, y: 0.35, w: 2, h: 4.2, head: 'round' };
	const great: Opening = { x: mid, y: 9.4, w: 3.1, h: 6, head: 'round' };
	const small = [1.75, w - 1.75].flatMap((x) =>
		[2.2, 10.4].map((y): Opening => ({ x, y, w: 1.1, h: 2.3, head: 'round' }))
	);
	const eye: Opening = { x: mid, y: 18.3, w: 1.3, h: 1.7, head: 'round' };
	const edge = gableLine(w, c.detail);
	const holes = [{ ...door, fill: { glass: OAK, deep: 0.8 } }, great, eye, ...small];
	shaped(c, edge, holes, WALL, {
		glass: LEAD,
		lights: 2,
		bars: [0.4, 0.7],
		frame: TRIM,
		deep: 0.5
	});
	const behind = edge.map(([x, y]): V2 => [w - x, y]).reverse();
	c.at(w, 0, -0.9, Math.PI, () => sheet(c, behind, [], WALL));
	for (let i = 1; i + 1 < edge.length; i++) {
		const [a, b] = [edge[i]!, edge[i + 1]!];
		c.flat(
			[
				[a[0], a[1], 0.4],
				[a[0], a[1], -0.9],
				[b[0], b[1], -0.9],
				[b[0], b[1], 0.4]
			],
			TRIM
		);
	}
	for (const o of [door, great, eye, ...small]) surround(c, o, 0.26, 0.14, TRIM);
	for (const x of [0.45, 3.1, w - 3.1, w - 0.45]) pilaster(c, x, 1.6, 0.75, 13.8, 0.4, RED);
	entablature(c, [0, w], 15.4, 1.8, 0.8, TRIM, 0.4);
	portal(c, mid);
	for (const x of [0.6, w - 0.6]) urn(c, [x, 17.2, 0], 1.5, TRIM);
	finial(c, [mid, 23, -0.2], 0.25, 1.2);
}

/** The living rock the front stands on: rough blocks, leaning every way, on either side. */
function rocks(c: Clay, mid: number, s: number): void {
	const heap = [
		[1.5, 0, 0.9, 0.9, 1.2],
		[2.3, 0, 0.8, 1, 0.85],
		[1.95, 0.75, 0.6, 0.7, 0.7],
		[3.2, 0, 0.6, 0.8, 0.6],
		[4, 0, 0.45, 0.7, 0.4],
		[2.75, 0.5, 0.45, 0.6, 0.55]
	] as const;
	heap.forEach(([dx, y, z, w, h], i) =>
		c.at(mid + s * dx, y - 0.3, z, s * (0.5 + i * 1.7), () => {
			const foot = polygon(5, w * 0.62, i);
			prism(c, foot, 0, h + 0.3, ROCK, { taper: 0.55 + 0.1 * (i % 3), top: ROCK });
		})
	);
}

function portal(c: Clay, mid: number): void {
	for (const s of [1, -1]) {
		column(c, [mid + s * 1.75, 1.2, 0.95], 0.26, 5, RED, 'leafed');
		rocks(c, mid, s);
		if (c.detail) figure(c, [mid + s * 1.7, 7, 0.9], 1.3, TRIM, s * 0.4);
	}
	entablature(c, [mid - 2.3, mid + 2.3], 6.2, 0.8, 0.35, TRIM, 1.1);
	figure(c, [mid, 7, 0.9], 2.2, TRIM);
	if (c.detail)
		for (const s of [1, -1]) lump(c, [mid + s * 0.75, 7.4, 0.8], [0.45, 0.35, 0.35], TRIM, 7);
}

export const asamkirche: Model = {
	name: 'Asamkirche',
	at: [-444, 244],
	reach: 20,
	make(c, ground) {
		const y = ground(-434, 256);
		c.flood = { ground: y, reach: 22, level: 0.8 };
		const ring = outward(BODY);
		c.at(0, y, 0, 0, () => {
			ring.forEach((p, i) => {
				const q = ring[(i + 1) % ring.length]!;
				if (p[1] > 251 && q[1] > 251) return;
				c.along(p, q, 0, (w) => wall(c, [0, -1.5, w, 15.6], [], WALL));
			});
			moulding(c, ring, 15.1, cornice(0.3, 0.5), TRIM);
			lid(c, ring, 15.6, TILES);
		});
		c.along([-438.9, 257.9], [-430.5, 252.7], y, (w) => {
			front(c, w);
			c.at(0, 0, 0, Math.PI / 2, () =>
				gable(c, [-25.5, -w + 0.4, -0.6, -0.4], 15.6, 5.4, TILES, { hips: [4, 0], over: 0.3 })
			);
		});
	}
};
