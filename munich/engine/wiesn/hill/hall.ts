// The hall of fame behind the Bavaria: on a high foot of stone an open Doric portico round three
// sides of a court, 48 columns, a red wall behind them with busts on it, gables over the ends of
// the two side wings. Built looking along +z, its middle over the middle of its ground.
import { Matrix4 } from 'three';
import { Clay, type V2, type V3 } from '../look/clay';
import { HALL } from '../site';

const STONE = 0xc9bfa9;
const [HALF, DEEP] = [HALL.wide / 2, HALL.deep];
/** Depth of the back wing and width of the side wings; where the wall behind the columns runs. */
const [BACK, SIDE, WALL] = [11.5, 12.6, 6.6];
const FRONT = DEEP / 2;
const TOP = HALL.base + HALL.column.tall;

/** The ground plan of three wings, `more` metres larger all round. */
const plan = (more: number): V2[] => [
	[-HALF - more, -FRONT - more],
	[HALF + more, -FRONT - more],
	[HALF + more, FRONT + more],
	[HALF - SIDE - more, FRONT + more],
	[HALF - SIDE - more, -FRONT + BACK + more],
	[-HALF + SIDE + more, -FRONT + BACK + more],
	[-HALF + SIDE + more, FRONT + more],
	[-HALF - more, FRONT + more]
];

/** The high foot of the hall as whoever stands before it meets it, in the field's own metres: it
 * looks east there (layout.ts turns it a quarter). */
export const footOf = (): V2[] => plan(0).map(([x, z]) => [HALL.a + z, -x]);

/** A slab of the hall's plan between two heights. */
function slab(c: Clay, more: number, from: number, to: number): void {
	const ring = plan(more);
	ring.forEach(([x, z], i) => {
		const [u, v] = ring[(i + 1) % ring.length]!;
		c.quad([u, from, v], [x, from, z], [x, to, z], [u, to, v]);
	});
	const [w, f] = [HALF + more, FRONT + more];
	const back = -FRONT + BACK + more;
	for (const [y, up] of [
		[to, true],
		[from, false]
	] as const) {
		const top = (x0: number, z0: number, x1: number, z1: number) =>
			up
				? c.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0])
				: c.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]);
		top(-w, -f, w, back);
		top(-w, back, -HALF + SIDE + more, f);
		top(HALF - SIDE - more, back, w, f);
	}
}

/** Depth of the open porch at the end of each side wing, up to the wall with its window. */
const PORCH = 5.2;
/** Where the columns stand: half their height apart along the court and across the wings' ends, a
 * second row in the porches behind, and half sunk into the wall that looks to the park. */
export function columns(): V2[] {
	const inset = 0.95;
	const [outer, inner] = [HALF - inset, HALF - SIDE + inset];
	const [back, front] = [-FRONT + BACK - inset, FRONT - inset];
	const across = (outer - inner) / 3;
	const along = (front - back) / 6;
	const row = (n: number, at: (k: number) => V2): V2[] =>
		Array.from({ length: n }, (_, k) => at(k));
	const half = [
		...row(4, (k) => [inner + across * k, front]),
		...row(6, (k) => [inner, front - along * (k + 1)]),
		...row(6, (k) => [((2 * k + 1) * inner) / 13, back]),
		...row(3, (k) => [inner + across * (k + 1), front - along]),
		...row(5, (k) => [3.6 + k * 6.6, -FRONT + 0.25])
	];
	return [...half, ...half.map(([x, z]): V2 => [-x, z])];
}

/** A Doric column: no foot, a slight swelling, a cushion and a square plate on top. */
function column(c: Clay, [x, z]: V2, sides: number): void {
	const r = HALL.column.thick / 2;
	const h = HALL.column.tall;
	c.turned(
		[x, HALL.base, z],
		[
			[r, 0],
			[r * 0.985, h * 0.35],
			[r * 0.9, h * 0.7],
			[r * 0.79, h - 0.62],
			[r * 0.8, h - 0.55],
			[r * 1.12, h - 0.3]
		],
		sides
	);
	if (sides > 10)
		for (let k = 0; k < 10; k++) {
			// Flutes, told by thin dark hollows between sharp ridges.
			const a = (k / 10) * Math.PI * 2;
			const [cx, cz] = [Math.cos(a), Math.sin(a)];
			c.tube(
				[
					[x + cx * r * 0.995, HALL.base, z + cz * r * 0.995],
					[x + cx * r * 0.895, HALL.base + h * 0.7, z + cz * r * 0.895],
					[x + cx * r * 0.785, HALL.base + h - 0.64, z + cz * r * 0.785]
				],
				0.035,
				3
			);
		}
	c.box([x, HALL.base + h - 0.15, z], [r * 2.35, 0.3, r * 2.35]);
}

/** Beam, frieze with its blocks of three grooves, and the cornice that stands far out. */
function entablature(c: Clay, fine: boolean): void {
	slab(c.of(STONE, 'stone'), -0.25, TOP, TOP + 0.95);
	slab(c.of(0xbfb39b, 'stone'), -0.32, TOP + 0.95, TOP + 1.95);
	slab(c.of(STONE, 'stone'), 0.45, TOP + 1.95, TOP + 2.35);
	if (!fine) return;
	// The frieze: slim blocks with two grooves, and between two of them a field with a figure.
	const ring = plan(-0.32);
	ring.forEach(([x, z], i) => {
		const [u, v] = ring[(i + 1) % ring.length]!;
		const long = Math.hypot(u - x, v - z);
		const n = Math.max(Math.round(long / 1.78), 1);
		const [ox, oz] = [(v - z) / long, -(u - x) / long];
		const turn = Math.atan2(ox, oz);
		const at = (t: number, out: number): V2 => [
			x + (u - x) * t + ox * out,
			z + (v - z) * t + oz * out
		];
		for (let k = 0; k <= n; k++) {
			const [px, pz] = at(k / n, 0.03);
			c.of(0xcdc4b0, 'stone').box([px, TOP + 1.45, pz], [0.6, 0.98, 0.14], turn);
			for (const g of [-0.1, 0.1]) {
				const [gx, gz] = at(k / n + g / long, 0.105);
				c.of(0x8f8572, 'stone').box([gx, TOP + 1.42, gz], [0.055, 0.86, 0.01], turn);
			}
			if (k === n) continue;
			const by = new Matrix4().makeRotationY(turn);
			by.multiply(new Matrix4().makeScale(k % 2 ? 1 : -1, 1, 0.4));
			const [mx, mz] = at((k + 0.5) / n, 0.02);
			c.of(0xc8bea9, 'stone').join(figure(0.82, k % 3), by.setPosition(mx, TOP + 0.99, mz));
		}
	});
}

/** Somebody cut in stone, standing, striding or seated; flattened into a relief by whoever asks. */
function figure(tall: number, pose: number): Clay {
	const c = new Clay().of(0xcfc6b2, 'stone');
	const [r, lean] = [tall * 0.13, (pose - 1) * tall * 0.16];
	const hip: V3 = [0, tall * 0.5, 0];
	const neck: V3 = [lean, tall * 0.8, 0];
	c.tube([hip, neck], [r, r * 1.15], 5);
	c.tube([neck, [lean * 1.2, tall * 0.97, 0]], [r * 0.75, r * 0.6], 5);
	c.tube([hip, [-tall * 0.2, 0, 0]], [r, r * 0.6], 5);
	c.tube([hip, [pose ? tall * 0.24 : 0.02, pose === 2 ? tall * 0.3 : 0, 0]], [r, r * 0.6], 5);
	c.tube([neck, [lean + tall * 0.3, tall * (0.55 + 0.2 * pose), 0]], [r * 0.6, r * 0.4], 4);
	return c;
}

/** The two gables over the wings' ends and the low roofs behind them. */
function roofs(c: Clay, fine: boolean): void {
	const y = TOP + 2.35;
	const rise = HALL.top - y;
	for (const side of [-1, 1]) {
		const x = side * (HALF - SIDE / 2);
		const w = SIDE / 2 + 0.45;
		c.of(STONE, 'stone').plate(
			[
				[x - w, y],
				[x + w, y],
				[x, y + rise]
			],
			FRONT + 0.4,
			0.6
		);
		c.of(0x8d8270, 'stone').plate(
			[
				[x - w + 1.5, y + 0.18],
				[x + w - 1.5, y + 0.18],
				[x, y + rise - 0.42]
			],
			FRONT + 0.42,
			0
		);
		// Heroes in the gable: a flat relief, upright in the middle, lying down towards the corners.
		if (fine)
			for (let k = -5; k <= 5; k++) {
				const room = (rise - 0.75) * (1 - Math.abs(k) / 6.4);
				const by = new Matrix4().makeRotationZ(-Math.sign(k) * Math.abs(k) * 0.15);
				by.premultiply(new Matrix4().makeScale(1, 1, 0.55));
				const at = [x + k * 0.86, y + 0.2, FRONT + 0.44] as const;
				c.join(figure(Math.max(room * 0.95, 0.5), Math.abs(k * 7) % 3), by.setPosition(...at));
			}
		c.of(0xc4baa5, 'stone');
		for (const [u, v] of [
			[-w, y],
			[0, y + rise],
			[w, y]
		] as const)
			c.turned(
				[x + u, v, FRONT + 0.35],
				[
					[0.34, -0.1],
					[0.24, 0.3],
					[0.42, 0.62],
					[0.2, 0.98],
					[0.02, 1.12]
				],
				7
			);
		c.of(0x7e8c84, 'metal');
		const [front, back] = [FRONT + 0.75, -FRONT];
		c.quad(
			[x - w - 0.2, y, front],
			[x, y + rise + 0.12, front],
			[x, y + rise + 0.12, back],
			[x - w - 0.2, y, back]
		);
		c.quad(
			[x, y + rise + 0.12, front],
			[x + w + 0.2, y, front],
			[x + w + 0.2, y, back],
			[x, y + rise + 0.12, back]
		);
	}
	const [from, to] = [-FRONT - 0.4, -FRONT + BACK + 0.4];
	const mid = (from + to) / 2;
	c.of(0x7e8c84, 'metal');
	c.quad([-HALF, y, to], [HALF, y, to], [HALF, y + rise, mid], [-HALF, y + rise, mid]);
	c.quad([HALF, y, from], [-HALF, y, from], [-HALF, y + rise, mid], [HALF, y + rise, mid]);
}

/** The red wall behind the columns, and rows of white busts on their brackets. */
function walls(c: Clay, fine: boolean): void {
	const [y, high] = [HALL.base + HALL.column.tall / 2, HALL.column.tall];
	const back = -FRONT + BACK - WALL;
	const x = HALF - SIDE + WALL;
	c.of(0x8c3f30, 'paint').box([0, y, back - 0.4], [x * 2, high, 0.8]);
	for (const side of [-1, 1])
		c.box(
			[side * (x + 0.4), y, (back + FRONT - PORCH - 0.6) / 2],
			[0.8, high, FRONT - PORCH - 0.6 - back]
		);
	for (const side of [-1, 1]) {
		// The porch ends at a wall of pale stone with one tall dark window.
		const mid = side * (x + (HALF - x) / 2);
		c.of(0xc4baa4, 'stone').box([mid, y, FRONT - PORCH - 0.3], [HALF - x, high, 0.6]);
		c.of(0xb0a58e, 'stone').box([mid, HALL.base + 2.3, FRONT - PORCH + 0.02], [1.7, 4.6, 0.1]);
		c.of(0x20312c, 'window').box([mid, HALL.base + 2.15, FRONT - PORCH + 0.08], [1.2, 4, 0.04]);
	}
	c.of(0xb9ae98, 'stone').box([0, y, -FRONT + 0.3], [HALF * 2, high, 0.6]);
	const flank = DEEP - PORCH;
	for (const side of [-1, 1])
		c.box([side * (HALF - 0.3), y, -FRONT + flank / 2], [0.6, high, flank]);
	if (!fine) return;
	c.of(0xe4e0d6, 'paint');
	const bust = (px: number, py: number, pz: number) => {
		c.box([px, py, pz], [0.42, 0.16, 0.42]);
		c.turned(
			[px, py + 0.08, pz],
			[
				[0.24, 0],
				[0.27, 0.16],
				[0.09, 0.3],
				[0.13, 0.42],
				[0.12, 0.58],
				[0.02, 0.68]
			],
			6
		);
	};
	for (const row of [1.5, 3.4]) {
		for (let u = -x + 1.2; u < x - 1; u += 1.75) bust(u, HALL.base + row, back + 0.25);
		for (const side of [-1, 1])
			for (let v = back + 1.8; v < FRONT - PORCH - 0.8; v += 1.75)
				bust(side * (x - 0.25), HALL.base + row, v);
	}
}

export function hall(fine: boolean): Clay {
	const c = new Clay();
	slab(c.of(0xb5ab96, 'stone'), 0.9, -2.5, 0.7);
	slab(c.of(0xc0b6a1, 'stone'), 0.45, 0.7, HALL.base - 0.5);
	slab(c.of(STONE, 'stone'), 0.75, HALL.base - 0.5, HALL.base);
	for (const at of columns()) column(c.of(0xd0c7b3, 'stone'), at, fine ? 20 : 7);
	walls(c, fine);
	entablature(c, fine);
	roofs(c, fine);
	// Stairs from the court up to the floor of the hall, in its two inner corners.
	c.of(STONE, 'stone');
	for (const side of [-1, 1])
		for (let k = 0; k < 24; k++) {
			const y = ((k + 1) / 24) * HALL.base;
			c.box([side * (HALF - SIDE - 3.4), y / 2, -FRONT + BACK + 7.6 - k * 0.3], [4.4, y, 0.31]);
		}
	return c;
}
