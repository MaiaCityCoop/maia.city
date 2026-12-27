// The tower of the Deutsches Museum and the gatehouse at its foot. The footprints and the 65 metres
// are the map's; every storey, the dial, the balcony and the mast are measured against those 65
// metres in a photograph taken from the Corneliusbrücke in May 2025.
import { wheel } from '../../landmarks/kit/classic';
import type { Clay, V2, V3 } from '../../landmarks/kit/clay';
import { type Opening, wall } from '../../landmarks/kit/openings';
import { column, limb, lump } from '../../landmarks/kit/ornament';
import { box, cap, cornice, ledge, moulding } from '../../landmarks/kit/shapes';
import { BRONZE, DARK, dim, GOLD, PANES, skin } from '../../landmarks/kit/skins';
import { FLAT_ROOF, ringOf, walls } from './kit';

const STONE = skin('plaster', 0xc6c0b2);
const SMOOTH = skin('plain', 0xc9c4b7);
const LIGHT = skin('plain', 0xe2ddcf);
const SKY = skin('plain', 0x5b8fc0);
const GREEN = skin('copper', 0x86b09b);
const FOOT = -3;
/** The tower in the museum's frame: its middle, and half its sides. */
const AT: V2 = [-49.05, 91.45];
const HALF: V2 = [5.7, 6.1];
const TOP = 65;
/** The four stout corners, and how far the wall between them lies back. */
const PIER = 2.35;
const BACK = 0.3;

/** A round face that tells the wind, the air or the warmth: a toothed rim, gold, blue, one hand. */
function dial(c: Clay, turn: number): void {
	const [y, r] = [49.2, 2.7];
	box(c, [0, 43.4, 0.05], [5.7, 9, 0.14], LIGHT, 'n');
	wheel(c, [0, y, 0.14], r, 0.06, dim(DARK, 2), 48);
	wheel(c, [0, y, 0.18], r * 0.86, 0.06, skin('plain', 0xd8b070), 36);
	wheel(c, [0, y, 0.22], r * 0.68, 0.06, SKY, 36);
	box(c, [0, 45.35, 0.13], [5.5, 1.05, 0.1], skin('plain', 0xa9823f), 'n');
	if (!c.detail) return;
	const spoke = (a: number, from: number, to: number, w: number, s = GOLD, z = 0.27) => {
		const [x, u] = [Math.cos(a), Math.sin(a)];
		const at = (q: number, v: number): V3 => [x * q - u * v, y + u * q + x * v, z];
		c.flat([at(from, -w), at(to, -w), at(to, w), at(from, w)], s);
	};
	for (let k = 0; k < 40; k++) spoke((k / 40) * Math.PI * 2, r * 0.9, r * 0.98, 0.07, LIGHT, 0.19);
	for (let k = 0; k < 8; k++) spoke((k / 8) * Math.PI * 2, 0.2, r * 0.5, 0.04);
	spoke(turn, -0.5, r * 0.8, 0.13, LIGHT, 0.29);
	for (let k = 0; k < 5; k++) wheel(c, [-2.1 + k * 1.05, 45.87, 0.2], 0.4, 0.05, LIGHT, 14);
}

/** The little bay under the dial: a door with a gable, and a balcony one can look down from. */
function bay(c: Clay): void {
	box(c, [0, 39.6, 0.5], [2.3, 0.3, 1], SMOOTH, 'n');
	box(c, [0, 38.9, 0.3], [1.5, 0.7, 0.6], dim(SMOOTH, 0.85), 'n');
	box(c, [0, 39.9, 0.94], [2.3, 0.95, 0.12], SMOOTH, 'none');
	for (const s of [-1, 1]) {
		box(c, [s * 1.09, 39.9, 0.5], [0.12, 0.95, 0.9], SMOOTH, 'n');
		box(c, [s * 0.85, 39.9, 0.16], [0.32, 3, 0.32], SMOOTH, 'n');
	}
	box(c, [0, 42.9, 0.22], [2.3, 0.28, 0.44], SMOOTH, 'n');
	const gable: V3[] = [
		[-1.15, 43.18, 0.4],
		[1.15, 43.18, 0.4],
		[0, 43.85, 0.4]
	];
	c.flat(gable, SMOOTH);
}

/** The open storey behind its two columns, the balcony before it, and the crown over it. */
function lookout(c: Clay, inner: number): void {
	const half = inner / 2;
	box(c, [0, 54.5, 0.05], [inner + 1.2, 0.3, 1.9], SMOOTH, 'n');
	box(c, [0, 54.8, 0.92], [inner + 1.2, 1.05, 0.16], SMOOTH, 'none');
	for (let k = 0; k < 4; k++) {
		const x = (k / 3 - 0.5) * (inner + 0.4);
		for (const [y, d] of [
			[53.7, 0.95],
			[53, 0.65],
			[52.4, 0.35]
		] as const)
			box(c, [x, y, d / 2], [0.55, 0.8, d], dim(SMOOTH, 0.94), 'n');
	}
	// The room behind lies in the shade; its floor, its ceiling and its back wall close it.
	const deep = -2.6;
	const room = dim(STONE, 0.62);
	c.flat(
		[
			[-half, 55.1, deep],
			[half, 55.1, deep],
			[half, 60.4, deep],
			[-half, 60.4, deep]
		],
		room
	);
	box(c, [0, 54.9, deep / 2], [inner, 0.2, -deep], room, 'down n');
	box(c, [0, 60.4, deep / 2], [inner, 0.2, -deep], dim(room, 0.6), 'up n');
	for (const s of [-1, 1]) {
		column(c, [(s * inner) / 6, 55.1, -0.45], 0.42, 5.3, SMOOTH);
		box(c, [s * (half - 0.16), 55.1, -0.35], [0.32, 5.3, 0.6], SMOOTH, 'n');
		if (c.detail) box(c, [(s * inner) / 3, 55.1, deep + 0.06], [1, 2.4, 0.12], DARK, 'n');
	}
	const small: Opening[] = [-1, 0, 1].map((k) => ({
		...{ x: half + (k * inner) / 3.1, y: 61.8 },
		...{ w: 1.15, h: 1, head: 'flat' as const }
	}));
	c.at(-half, 0, 0, 0, () => {
		wall(c, [0, 60.4, inner, 63.5], small, STONE, { glass: PANES, lights: 3, thin: true });
	});
	box(c, [0, 60.4, 0.08], [inner, 0.45, 0.2], SMOOTH, 'n');
	// The rail of the roof is a grille between the corners.
	box(c, [0, 63.5, -0.3], [inner, 1.25, 0.06], dim(DARK, 3), 'none');
	box(c, [0, 64.72, -0.15], [inner, 0.2, 0.34], SMOOTH, 'none');
	if (c.detail)
		for (let x = -half + 0.2; x < half; x += 0.36)
			box(c, [x, 63.5, -0.16], [0.14, 1.22, 0.14], SMOOTH, 'up down n');
}

/** The mast on the roof, open like a crane's arm, with its rings, arms and wires. */
function mast(c: Clay): void {
	const [y0, high] = [63.4, 16];
	const iron = skin('plain', 0x4b4d50);
	box(c, [0, y0, 0], [5.4, 0.9, 5.4], skin('plain', 0x3b3d40));
	if (!c.detail) {
		box(c, [0, y0, 0], [0.3, high, 0.3], iron);
		return;
	}
	for (const [x, z] of [
		[-0.2, -0.2],
		[0.2, -0.2],
		[0.2, 0.2],
		[-0.2, 0.2]
	] as const)
		box(c, [x, y0, z], [0.07, high - 0.4, 0.07], iron);
	for (let y = y0 + 1; y < y0 + high - 0.6; y += 0.62) box(c, [0, y, 0], [0.46, 0.05, 0.46], iron);
	for (const [y, w] of [
		[y0 + 5.2, 2.2],
		[y0 + 14, 1.2]
	] as const) {
		box(c, [0, y, 0], [w, 0.07, 0.07], iron, 'none');
		box(c, [0, y + 0.3, 0], [0.07, 0.07, w], iron, 'none');
	}
	lump(c, [0, y0 + high - 0.2, 0], [0.4, 0.2, 0.4], iron, 8);
	for (const [x, z] of [
		[-1, -1],
		[1, -1],
		[1, 1],
		[-1, 1]
	] as const)
		limb(c, [0, y0 + 12, 0], [x * 4.9, y0 + 1, z * 5.2], 0.018, iron, 1, 3);
}

export function tower(c: Clay): void {
	const [hx, hz] = HALF;
	c.at(AT[0], 0, AT[1], 0, () => {
		for (const x of [-1, 1])
			for (const z of [-1, 1])
				box(
					c,
					[x * (hx - PIER / 2), FOOT, z * (hz - PIER / 2)],
					[PIER, TOP - FOOT, PIER],
					STONE,
					'down'
				);
		for (let k = 0; k < 4; k++) {
			const [half, out] = k % 2 ? [hz, hx] : [hx, hz];
			const inner = 2 * (half - PIER);
			c.at(0, 0, 0, (k * Math.PI) / 2, () =>
				c.at(0, 0, out - BACK, 0, () => {
					const slits: Opening[] = [4.6, 10.4, 16.2, 22, 27.8, 33.6].map((y) => ({
						...{ x: inner / 2, y, w: 0.55, h: 2, head: 'flat' as const }
					}));
					const door: Opening = { x: inner / 2, y: 40, w: 1.1, h: 2.4, head: 'round' };
					c.at(-inner / 2, 0, 0, 0, () =>
						wall(c, [0, FOOT, inner, 55], [...slits, door], STONE, { glass: PANES })
					);
					bay(c);
					dial(c, 0.9 + k * 1.3);
					lookout(c, inner);
				})
			);
		}
		const all = ringOf([-hx, -hz, hx, hz]);
		cap(c, ringOf([-hx + 0.4, -hz + 0.4, hx - 0.4, hz - 0.4]), 63.4, FLAT_ROOF);
		// A seam runs around the shaft where its lower part is a hand broader.
		moulding(c, all, 18.6, ledge(0.12, 0.3), STONE);
		mast(c);
	});
}

/** A horse with its rider, dark against the sky from every bridge. */
function rider(c: Clay, y: number): void {
	const metal = BRONZE;
	box(c, [0, y, 0], [3, 0.5, 1.5], metal);
	const at = (x: number, h: number, z = 0): V3 => [x, y + 0.5 + h, z];
	lump(c, at(0, 1.6), [1.05, 0.45, 0.42], metal, 7);
	limb(c, at(-0.8, 1.8), at(-1.3, 2.6), 0.24, metal);
	lump(c, at(-1.5, 2.65), [0.36, 0.18, 0.15], metal, 6);
	for (const [x, z] of [
		[-0.75, -0.2],
		[-0.75, 0.2],
		[0.75, -0.2],
		[0.75, 0.2]
	] as const)
		limb(c, at(x, 1.4, z), at(x + (z > 0 ? -0.25 : 0.1), 0, z), 0.14, metal, 0.6);
	limb(c, at(0, 1.9), at(-0.1, 2.9), 0.26, metal);
	lump(c, at(-0.12, 3.15), [0.17, 0.2, 0.17], metal, 6);
	limb(c, at(-0.1, 2.75, 0.2), at(-0.7, 2.3, 0.25), 0.09, metal);
	limb(c, at(0, 1.95, 0.35), at(-0.2, 1, 0.45), 0.13, metal);
}

/** The gatehouse between the tower and the river: high arches, and a barrel of green copper. */
export function gatehouse(c: Clay): void {
	const [x0, z0, x1, z1] = [-65, 85.1, -54.9, 97.9] as const;
	const eaves = 9;
	const [mid, half] = [(z0 + z1) / 2, (z1 - z0) / 2 + 0.25];
	const dark = { glass: dim(DARK, 1.6), deep: 1.4 };
	walls(c, ringOf([x0, z0, x1, z1]), [FOOT, eaves], { stone: STONE, leave: [0, 2, 3] });
	const side = (a: V2, b: V2, holes: Opening[]) =>
		c.along(a, b, 0, (w) => wall(c, [0, FOOT, w, eaves], holes, STONE, dark));
	const arch = (x: number, w: number, h: number): Opening => ({ x, y: -1, w, h, head: 'round' });
	side([x0, z1], [x1, z1], [arch(5.6, 4, 7.8)]);
	side([x1, z0], [x0, z0], [arch(4.5, 4, 7.8)]);
	side([x0, z0], [x0, z1], [arch(3, 1.5, 6.6), arch(6.4, 1.5, 6.6), arch(9.8, 1.5, 6.6)]);
	moulding(c, ringOf([x0, z0, x1, z1]), eaves - 0.5, cornice(0.4, 0.55), SMOOTH);
	const n = c.detail ? 16 : 8;
	const bow = (i: number, x: number): V3 => {
		const a = Math.PI * (1 - i / n);
		return [x, eaves + Math.sin(a) * 4.7, mid + Math.cos(a) * half];
	};
	const slope = (i: number): V3 => {
		const a = Math.PI * (1 - i / n);
		return [0, Math.sin(a) / 4.7, Math.cos(a) / half];
	};
	const normal = (i: number): V3 => {
		const v = slope(i);
		const l = Math.hypot(...v);
		return [0, v[1] / l, v[2] / l];
	};
	for (let i = 0; i < n; i++) {
		const points = [bow(i, x1), bow(i, x0 - 0.3), bow(i + 1, x0 - 0.3), bow(i + 1, x1)];
		const normals = [normal(i), normal(i), normal(i + 1), normal(i + 1)];
		c.flat(points.reverse(), GREEN, { normals: normals.reverse() });
	}
	// The bow of the front is a window behind upright bars.
	const front = Array.from({ length: n + 1 }, (_, i) => bow(i, x0));
	c.flat([...front], STONE);
	const pane = front.map(
		([x, y, z]): V3 => [x - 0.05, eaves + 0.5 + (y - eaves) * 0.72, mid + (z - mid) * 0.72]
	);
	c.flat(pane, dim(DARK, 1.6));
	if (c.detail)
		for (let k = -3; k <= 3; k++) {
			const z = (k / 4) * half * 0.72;
			const h = Math.sqrt(1 - (k / 4) ** 2) * 4.7 * 0.72;
			box(c, [x0 - 0.12, eaves + 0.5, mid + z], [0.2, h, 0.3], SMOOTH, 'e');
		}
	c.at(x0 + 1.4, 0, mid, 0, () => rider(c, eaves + 4.55));
}
