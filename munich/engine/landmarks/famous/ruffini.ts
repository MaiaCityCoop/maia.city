// The Ruffinihaus on Rindermarkt, 1903-1905 by Gabriel von Seidl: one block that pretends to be
// three old town houses around a small yard, each with a front, a colour and a roof of its own.
import type { HeightAt } from '../../../city/height';
import type { Clay, V2, V3 } from '../kit/clay';
import type { Opening } from '../kit/openings';
import { cornice, ledge, moulding } from '../kit/shapes';
import { PANES } from '../kit/skins';
import type { Famous } from './index';
import { chimney, dormers, saddle } from './kit-fronts';
import { pierced, type Sash, sash } from './kit-panes';
import { fronts, HOUSES, ROOFS, WALLS } from './ruffini-fronts';
import { WHITE } from './ruffini-stucco';

/** The three houses: their streets from west over north to east, and the yard corner by corner. */
const STREET: V2[] = [
	[-194.8, 131.4],
	[-176.5, 118.6],
	[-170.2, 115.6],
	[-163.6, 114],
	[-154.5, 112.8],
	[-142.3, 118.8],
	[-153.8, 142],
	[-162.8, 159.2],
	[-167.3, 159.6],
	[-178.4, 147.9]
];
const YARD: V2[] = [
	[-175.5, 132.6],
	[-172, 130.3],
	[-170.3, 129.2],
	[-163.8, 126.5],
	[-161, 125.4],
	[-159.7, 127.1],
	[-164.6, 136.8],
	[-167.4, 141.2],
	[-168.6, 141.8],
	[-170, 139.6]
];
const { cream, ochre, rose } = HOUSES;
const YARD_TOPS = [ochre, cream, cream, cream, cream, cream, rose, rose, rose, ochre].map(
	(h) => h.eaves
);
/** The way from Sendlinger Strasse into the yard, as the map has it. */
const WAY = { from: [-178.53, 120.01] as V2, to: [-171.51, 130.02] as V2, wide: 2.66, high: 3.9 };
const YARD_SASH: Sash = { frame: WHITE, deep: 0.15, across: 2, up: 1, transom: 0.66 };

function yard(c: Clay): void {
	// The first two edges lie in one line, and the way from the street comes out in the middle.
	const from = [0, 2, 3, 4, 5, 6, 7, 8, 9];
	from.forEach((i, at) => {
		const a = YARD[i]!;
		c.along(a, YARD[from[at + 1] ?? 0]!, 0, (w) => {
			const n = c.detail ? Math.floor(w / 3) : 0;
			const x = Math.hypot(WAY.to[0] - a[0], WAY.to[1] - a[1]);
			const gate = i ? [] : [{ x, y: 0, w: WAY.wide, h: WAY.high, head: 'low' as const }];
			const holes: Opening[] = [];
			for (let k = 0; k < n; k++)
				for (let f = i ? 0 : 1; f < 4; f++)
					holes.push({ x: ((k + 0.5) * w) / n, y: 1.2 + f * 3.5, w: 1.1, h: 1.7, head: 'flat' });
			pierced(c, [0, -2, w, YARD_TOPS[i]!], holes, WALLS.yard, gate);
			for (const o of holes) sash(c, o, WALLS.yard, YARD_SASH);
		});
	});
}

/** Each house's own roof with its fire walls, and its rim, dormers and chimneys. */
function roofs(c: Clay): void {
	const parts = [
		[HOUSES.ochre, [9, 0, 1]],
		[HOUSES.cream, [1, 2, 3, 4, 5, 6]],
		[HOUSES.rose, [6, 7, 8, 9]]
	] as const;
	for (const [{ eaves, ridge, wall: plaster }, corners] of parts) {
		const outer = corners.map((k) => STREET[k]!).reverse();
		const inner = corners.map((k) => YARD[k]!).reverse();
		const rise = ridge - eaves;
		saddle(c, outer, inner, eaves, ROOFS, { rise, over: 0.8, gables: plaster });
		// The fire wall between two houses, above the lower one's eaves.
		for (const k of [0, outer.length - 1]) {
			const [[a, b], [u, v]] = [inner[k]!, outer[k]!];
			const wall: V3[] = [
				[a, eaves - 2.5, b],
				[u, eaves - 2.5, v],
				[u, eaves, v],
				[a, eaves, b]
			];
			c.flat(k ? wall.reverse() : wall, plaster);
		}
		moulding(c, outer, eaves - 0.55, (c.detail ? cornice : ledge)(0.55, 0.65), WHITE, false);
		for (let i = 1; i < outer.length; i++)
			c.along(outer[i - 1]!, outer[i]!, 0, (w) => {
				if (w < 12 || (w < 14 && rise < 6.25)) return;
				const n = Math.round(w / 5.5);
				const xs = Array.from({ length: n - 1 }, (_, k) => ((k + 1) * w) / n);
				dormers(c, xs, eaves, rise / 5.6, [1.3, 1.15, 1.2], plaster, ROOFS, PANES);
			});
	}
	for (const [x, z, y] of [
		[-182, 126.6, 21.4],
		[-167, 121.4, 22.6],
		[-150.3, 126, 22.4],
		[-157, 137.6, 22.4],
		[-165.2, 150.6, 20.8],
		[-177, 139.6, 21.2]
	] as const)
		chimney(c, [x, y, z], 1.5, 2.6, WALLS.yard, 0.9);
}

function make(c: Clay, ground: HeightAt): void {
	const y = ground(-168, 118);
	c.flood = { ground: y, reach: 20, level: 0.5 };
	c.at(0, y, 0, 0, () => {
		fronts(c, STREET, WAY, (x, z) => ground(x, z) - y);
		yard(c);
		roofs(c);
	});
}

export const ruffini: Famous = {
	model: { name: 'Ruffinihaus', at: [-167, 136], reach: 32, near: 110, make },
	patch: {
		name: 'Ruffinihaus',
		ring: [
			[-192, 131],
			[-176, 122],
			[-155, 118],
			[-150, 124],
			[-160, 152],
			[-172, 152]
		]
	}
};
