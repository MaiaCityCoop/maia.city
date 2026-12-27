// The corner of the gabled house beside the Karlstor: a slim oriel of eight sides under an onion of
// tin, and the Madonna in golden rays that hangs on the gable. Its skins serve the whole house.
import type { Clay, V2, V3 } from '../kit/clay';
import { type Opening, outline, sheet, surround } from '../kit/openings';
import { lump } from '../kit/ornament';
import { cornice, lathe, ledge, moulding, polygon } from '../kit/shapes';
import { dim, GOLD, skin } from '../kit/skins';
import { cloth } from './kit-cloth';
import { sash, type Sash } from './kit-panes';
import { statue } from './kit-statue';

export const STUCCO = skin('plaster', 0xd8cbb0);
export const TRIM = skin('plaster', 0xe0d5bd);
export const EDGE = skin('plain', 0xc9bca2);
export const TIN = skin('copper', 0x4e4a46);
export const RED = skin('plain', 0x5b2a24);
export const WINDOW: Sash = {
	frame: RED,
	deep: 0.22,
	across: 2,
	up: 3,
	bar: 0.03,
	transom: 0.68,
	lived: 0
};

export const hole = (x: number, y: number, w = 1.05, h = 1.85): Opening => ({
	x,
	y,
	w,
	h,
	head: 'flat'
});

const BLUE = skin('plain', 0x3d5c96);
const ROBE = skin('plain', 0x8d3a35);
const FLESH = skin('plain', 0xcfae93);
/** Mary with the child on a console, in a mandorla of golden rays. */
export function madonna(c: Clay, [x, y, z]: V3): void {
	const n = 44;
	const at = (i: number, k: number, d: number): V3 => {
		const a = (i / n) * Math.PI * 2;
		return [Math.cos(a) * 0.56 * k, 1.35 + Math.sin(a) * 1.12 * k, d];
	};
	c.at(x, y, z, 0, () => {
		c.flat(
			Array.from({ length: n }, (_, i) => at(i, 1, 0.05)),
			dim(GOLD, 0.8)
		);
		for (let i = 0; i < n; i++) {
			const long = i % 2 ? 1.34 : 1.2;
			c.flat([at(i, 0.98, 0.09), at(i + 1, 0.98, 0.09), at(i + 0.5, long, 0.05)].reverse(), GOLD);
			c.flat(
				[at(i, 0.86, 0.07), at(i + 1, 0.86, 0.07), at(i + 1, 1, 0.12), at(i, 1, 0.12)].reverse(),
				GOLD
			);
		}
		lathe(
			c,
			[
				[0, -0.12],
				[0.2, 0.05],
				[0.34, 0.3],
				[0.36, 0.42],
				[0, 0.44]
			],
			dim(TRIM, 0.8),
			{ sides: 9 }
		);
		statue(c, [0, 0.42, 0.24], 1.62, BLUE, { arms: 1, stout: 1.15 });
		lump(c, [0.02, 1.05, 0.36], [0.15, 0.5, 0.12], ROBE, 8);
		lump(c, [0, 1.92, 0.27], [0.1, 0.13, 0.11], FLESH, 8);
		lump(c, [0.2, 1.52, 0.4], [0.11, 0.2, 0.1], dim(TRIM, 0.9), 7);
		lump(c, [0.2, 1.77, 0.42], [0.075, 0.09, 0.08], FLESH, 7);
		lathe(
			c,
			[
				[0.1, 2.0],
				[0.15, 2.2]
			].map(([r, h]): V2 => [r!, h!]),
			GOLD,
			{ sides: 8 }
		);
	});
}

/** The oriel at the corner: five narrow lights on every floor, fields between them, the dome. */
export function oriel(c: Clay): void {
	const [r, foot, top] = [1.6, 4.3, 18.6];
	const ring = polygon(8, r, Math.PI / 8);
	const lit = [5.6, 9.1, 12.85, 16.1];
	c.at(0.2, 0, -0.1, 0, () => {
		ring.forEach((a, i) => {
			const b = ring[(i + 1) % 8]!;
			const [mx, mz] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
			const free = mx < 0.3 || mz > -0.3;
			c.along(a, b, 0, (w) => {
				const holes = free ? lit.map((y) => hole(w / 2, y, 0.68, 1.8)) : [];
				const edge: V2[] = [
					[0, foot],
					[w, foot],
					[w, top],
					[0, top]
				];
				sheet(
					c,
					edge,
					holes.map((o) => outline(o, c.detail)),
					STUCCO
				);
				for (const o of holes) {
					sash(c, o, STUCCO, { ...WINDOW, deep: 0.14, across: 1, up: 1, transom: 0.7 });

					if (c.detail) cloth(c, o, 0.015 - 0.14, 0.5);
					if (!c.detail) continue;
					surround(c, o, 0.09, 0.03, TRIM, false);
					const low = o.y - 1.15;
					if (o.y > 6) surround(c, hole(w / 2, low, 0.7, 0.75), 0.06, 0.03, TRIM);
				}
			});
		});
		const lines = c.detail ? lit.flatMap((y) => [y - 0.12, y + 2.02]) : [];
		for (const y of lines) moulding(c, ring, y, ledge(0.09, 0.14), EDGE);
		moulding(c, ring, foot - 0.1, ledge(0.14, 0.3), EDGE);
		moulding(c, ring, top - 0.25, cornice(0.3, 0.4), EDGE);
		const sides = c.detail ? 16 : 8;
		lathe(
			c,
			[
				[0.1, 2.7],
				[0.5, 3.1],
				[1.1, 3.6],
				[1.5, 4.25]
			],
			EDGE,
			{ sides: 8, faces: true, phase: Math.PI / 8 }
		);
		dome(c, top + 0.1, sides);
	});
}

/** The onion: it swells over its own foot, and ends in a ball and a spike. */
function dome(c: Clay, y: number, sides: number): void {
	const curve: V2[] = [
		[1.85, 0],
		[1.6, 0.18],
		[1.56, 0.3],
		[1.7, 0.75],
		[1.74, 1.2],
		[1.62, 1.75],
		[1.3, 2.25],
		[0.8, 2.65],
		[0.34, 2.9],
		[0.14, 3.1],
		[0.09, 3.4]
	];
	c.at(0, y, 0, 0, () => {
		lathe(c, curve, TIN, { sides });
		if (!c.detail) return;
		// The seams of its sheets.
		for (let i = 0; i < 16; i++)
			c.at(0, 0, 0, (i / 16) * Math.PI * 2, () => {
				for (let k = 2; k < 8; k++) {
					const [[a, p], [b, q]] = [curve[k]!, curve[k + 1]!];
					const seam = (z: number, d: number): V3[] => [
						[z, p, a + d],
						[-z, p, a - 0.02],
						[-z, q, b - 0.02],
						[z, q, b + d]
					];
					c.flat(seam(-0.03, 0.035), dim(TIN, 1.3));
					c.flat(seam(0.03, 0.035).reverse(), dim(TIN, 0.6));
				}
			});
		lathe(
			c,
			[
				[0.09, 3.35],
				[0.17, 3.5],
				[0.08, 3.65],
				[0.04, 3.8],
				[0, 4.5]
			],
			TIN,
			{ sides: 8 }
		);
	});
}
