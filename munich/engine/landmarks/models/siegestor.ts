// The Siegestor, 1843-1852: three arches after Constantine's in Rome, with Bavaria and four lions
// on top looking out of the town, and on the town side the words of 1958 about peace.
import type { Clay, V2 } from '../kit/clay';
import { entablature, wheel } from '../kit/classic';
import { onMap, paving, type Way } from '../kit/fort';
import { type Opening, surround, wall } from '../kit/openings';
import { column, figure, limb, lion, lump } from '../kit/ornament';
import { box, cap, cornice, moulding, rectangle } from '../kit/shapes';
import { BRONZE, skin } from '../kit/skins';
import type { Model } from './model';

const STONE = skin('ashlar', 0xcbc0a8);
const TRIM = skin('plain', 0xd0c6b0);
const RELIEF = skin('plain', 0xb3a78e);

/** The town side, from west to east. */
const SOUTH: [V2, V2] = [
	[481.4, -1661.3],
	[503.8, -1653.9]
];
const [WIDE, DEEP, ORDER, TOP] = [23.6, 10.1, 13.2, 20.6];
const ARCHES: Opening[] = [
	{ x: 4.3, y: 0, w: 3.5, h: 6.6, head: 'round' },
	{ x: WIDE / 2, y: 0, w: 5.6, h: 10.9, head: 'round' },
	{ x: WIDE - 4.3, y: 0, w: 3.5, h: 6.6, head: 'round' }
];
export const siegesWays: Way[] = ARCHES.map((o) => ({
	from: onMap(SOUTH, o.x, 1.8),
	to: onMap(SOUTH, o.x, -DEEP - 1.8),
	wide: o.w
}));

/** A carved field: a frame, and a row of fighting men who stand out of it. */
function relief(c: Clay, x: number, y: number, w: number, h: number): void {
	box(c, [x, y, 0.04], [w, h, 0.08], RELIEF, 'n');
	if (!c.detail) return;
	for (const v of [y, y + h - 0.2]) box(c, [x, v, 0.12], [w + 0.2, 0.2, 0.24], TRIM, 'n');
	const n = Math.round(w / 0.75);
	for (let i = 0; i < n; i++) {
		const at = x + ((i + 0.5) / n - 0.5) * w;
		figure(c, [at, y + 0.2, 0.12], h * (0.62 + 0.14 * (i % 2)), TRIM, (i % 3) - 1);
	}
}

function side(c: Clay): void {
	const through = ARCHES.map((o) => ({ ...o, fill: { through: true, deep: DEEP / 2 } }));
	wall(c, [0, -1, WIDE, ORDER], through, STONE);
	for (const o of ARCHES) surround(c, o, 0.5, 0.2, TRIM, false);
	for (const x of [4.3, WIDE - 4.3]) {
		relief(c, x, 8, 4.2, 3.4);
		c.at(x, 0, 0, 0, () => wheel(c, [0, 12.35, 0.2], 0.62, 0.25, TRIM));
	}
	for (const x of [1.15, 7.45, WIDE - 7.45, WIDE - 1.15]) {
		box(c, [x, -1, 0.75], [1.9, 3.6, 1.5], STONE, 'n down');
		column(c, [x, 2.6, 0.8], 0.52, ORDER - 2.6, TRIM, 'leafed');
		entablature(c, [x - 0.8, x + 0.8], ORDER, 1.9, 0.45, TRIM, 1.45);
		figure(c, [x, ORDER + 1.9, 0.8], 3.3, TRIM);
	}
	entablature(c, [0, WIDE], ORDER, 1.9, 0.6, TRIM, 0.1);
	wall(c, [0, ORDER + 1.9, WIDE, TOP], [], STONE);
	for (const x of [4.3, WIDE - 4.3]) relief(c, x, ORDER + 2.6, 4, 3);
	box(c, [WIDE / 2, ORDER + 2.6, 0.08], [6.4, 3, 0.16], TRIM, 'n');
}

/** Bavaria with her sceptre in a chariot that four lions pull. */
function quadriga(c: Clay): void {
	const y = TOP + 0.1;
	box(c, [0, y, -1.4], [7.6, 0.9, 7], STONE);
	for (const x of [-2.7, -0.95, 0.95, 2.7])
		lion(c, [x, y + 0.9, 0.9 + Math.abs(x) * 0.1], 2.3, Math.PI / 2, BRONZE);
	for (const s of [1, -1])
		c.at(s * 1.3, y + 1.9, -2.6, Math.PI / 2, () => wheel(c, [0, 0, 0], 1, 0.2, BRONZE));
	box(c, [0, y + 1.5, -2.7], [2.2, 1.4, 1.9], BRONZE);
	figure(c, [0, y + 1.7, -2.5], 4.6, BRONZE);
	if (!c.detail) return;
	limb(c, [0.7, y + 4.9, -2.4], [1.2, y + 7, -2], 0.09, BRONZE, 1);
	lump(c, [0, y + 6.5, -2.5], [0.42, 0.3, 0.42], BRONZE, 7);
}

export const siegestor: Model = {
	name: 'Siegestor',
	at: [494.2, -1662.4],
	reach: 14,
	make(c, ground) {
		const y = ground(494.2, -1662.4);
		c.flood = { ground: y, reach: 32, level: 0.85 };
		c.along(...SOUTH, y, () => {
			side(c);
			c.at(WIDE, 0, -DEEP, Math.PI, () => side(c));
			const ring = rectangle(WIDE, DEEP, WIDE / 2, -DEEP / 2);
			for (const i of [1, 3])
				c.along(ring[i]!, ring[(i + 1) % 4]!, 0, (w) => {
					wall(c, [0, -1, w, TOP], [], STONE);
					entablature(c, [0, w], ORDER, 1.9, 0.6, TRIM, 0.1);
					relief(c, w / 2, 5, 5, 4.4);
				});
			moulding(c, ring, TOP - 0.7, cornice(0.6, 0.8), TRIM);
			cap(c, ring, TOP + 0.1, STONE);
			c.at(WIDE / 2, 0, -DEEP / 2, Math.PI, () => quadriga(c));
		});
		for (const w of siegesWays) paving(c, ground, w.from, w.to, w.wide);
	}
};
