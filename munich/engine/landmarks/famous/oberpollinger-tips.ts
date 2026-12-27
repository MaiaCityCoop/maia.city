// What stands on the three gables of the Oberpollinger: two merchant ships and a herald between them,
// all in copper that has long gone green; the flat bows of stone over the rows
// of windows; and what a roof in Munich needs: snow guards, dormers, rain pipes.
import type { Clay, V2, V3 } from '../kit/clay';
import { limb, lump } from '../kit/ornament';
import { box, prism, rectangle } from '../kit/shapes';
import { COPPER, dim, PANES, skin } from '../kit/skins';

export const LIME = skin('ashlar', 0xbdae97);
export const TILES = skin('tiles', 0x985648);
/** Metres over the pavement: the arcade, the floors, the eaves and the tips of the gables. */
export const UP = { shop: 5.6, first: 10, second: 14.5, eaves: 19, tip: 28.6 };
/** How far the wall between the gables stands back above the first floor. */
export const BACK = 1.3;
export const SMOOTH = skin('plain', 0xc0b29c);
const VERDIGRIS = skin('copper', 0x76a894);

/** Mercury on the middle gable, one arm up, his cloak blown out behind him. */
export function herald(c: Clay, [x, y, z]: V3): void {
	box(c, [x, y - 0.5, z], [0.6, 0.8, 0.6], dim(COPPER, 0.7));
	prism(c, rectangle(0.42, 0.34, x, z), y + 0.3, y + 1.55, VERDIGRIS, { taper: 0.75 });
	lump(c, [x, y + 1.75, z], [0.26, 0.42, 0.2], VERDIGRIS, 7);
	lump(c, [x + 0.03, y + 2.3, z], [0.13, 0.17, 0.14], VERDIGRIS, 7);
	if (!c.detail) return;
	limb(c, [x - 0.2, y + 1.98, z], [x - 0.42, y + 2.35, z + 0.1], 0.07, VERDIGRIS);
	limb(c, [x - 0.42, y + 2.35, z + 0.1], [x - 0.3, y + 2.8, z + 0.12], 0.06, VERDIGRIS);
	limb(c, [x + 0.22, y + 1.95, z], [x + 0.5, y + 1.6, z], 0.07, VERDIGRIS);
	lump(c, [x + 0.52, y + 1.75, z - 0.05], [0.26, 0.42, 0.08], VERDIGRIS, 7);
	limb(c, [x + 0.1, y + 1.2, z - 0.1], [x + 0.45, y + 0.6, z - 0.2], 0.13, VERDIGRIS, 0.5);
}

/** A flat bow of stone over a row of windows. */
export function bow(c: Clay, x: number, y: number, half: number, rise: number): void {
	if (!c.detail) return;
	const n = 10;
	const at = (i: number): V2 => {
		const t = (i / n) * 2 - 1;
		return [x + t * half, y + rise * (1 - t * t)];
	};
	for (let i = 0; i < n; i++) {
		const [[ax, ay], [bx, by]] = [at(i), at(i + 1)];
		c.flat(
			[
				[ax, ay, 0.2],
				[bx, by, 0.2],
				[bx, by + 0.22, 0.2],
				[ax, ay + 0.22, 0.2]
			],
			SMOOTH
		);
		c.flat(
			[
				[ax, ay + 0.22, 0.2],
				[bx, by + 0.22, 0.2],
				[bx, by + 0.3, 0],
				[ax, ay + 0.3, 0]
			],
			SMOOTH
		);
		c.flat(
			[
				[ax, ay, 0],
				[bx, by, 0],
				[bx, by, 0.2],
				[ax, ay, 0.2]
			],
			dim(SMOOTH, 0.6)
		);
	}
}

const DULL = dim(COPPER, 0.38);
/** Two rails along each slope of a gable's roof, so that no snow slides into the street. */
export function guards(c: Clay, mid: number, half: number, [y, tip]: V2, deep: number): void {
	if (!c.detail) return;
	for (const t of [0.05, 0.42])
		for (const s of [-1, 1]) {
			const at: V3 = [mid + s * half * (1 - t), y + (tip - y) * t + 0.05, 0.1 - deep / 2];
			box(c, at, [0.05, 0.24, deep], DULL, 'down');
		}
}

/** A low dormer with a flat lid in the roof between two gables; `y` is its foot. */
export function lucarne(c: Clay, [x, y, z]: V3, w: number): void {
	if (!c.detail) return;
	box(c, [x, y, z - 1], [w, 1.5, 2], DULL, 'n up down');
	box(c, [x, y + 1.5, z - 0.95], [w + 0.4, 0.12, 2.5], DULL, 'n');
	const [a, b] = [x - w / 2 + 0.15, x + w / 2 - 0.15];
	const n = Math.max(Math.round(w / 0.8), 1);
	c.flat(
		[
			[a, y + 0.25, z + 0.02],
			[b, y + 0.25, z + 0.02],
			[b, y + 1.35, z + 0.02],
			[a, y + 1.35, z + 0.02]
		],
		PANES,
		{
			uv: [
				[0, 0],
				[n, 0],
				[n, 0.7],
				[0, 0.7]
			]
		}
	);
}
