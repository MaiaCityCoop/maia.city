// Pieces of the painted wooden fronts: gables with doors cut into them, boards with the tent's
// name, balconies, windows with shutters, towers. A front looks along +z and stands at z = 0.
import type { Tent } from '../site';
import { boardOf, pale } from '../look/signs';
import type { Clay, V2, V3 } from '../look/clay';
import { arc, band, flowerBox, garland, lampBand, lantern } from '../look/dress';

/** The outline of a door: straight up, then a round head. */
export const door = (x: number, wide: number, high: number): V2[] => {
	const h = wide / 2;
	const head = Array.from({ length: 9 }, (_, i): V2 => {
		const a = (i / 8) * Math.PI;
		return [x + Math.cos(a) * h, high - h * 0.7 + Math.sin(a) * h * 0.7];
	});
	return [[x + h, 0], ...head, [x - h, 0]];
};

/** An open door: the frame with its garland, a lined porch, and the hall glowing behind it. */
export function entrance(c: Clay, x: number, wide: number, high: number, trim: number): void {
	const ring = door(x, wide, high);
	band(c.of(trim), ring, 0.1, 0.3, 0.16);
	c.of(0xffe2b0, 'indoors').pane(
		...([
			[x - wide, 0, -4.5],
			[x + wide, 0, -4.5],
			[x + wide, high + 0.6, -4.5],
			[x - wide, high + 0.6, -4.5]
		] as const),
		...([
			[x, 0],
			[wide * 2, high + 0.6]
		] as const)
	);
	c.of(0x6a4a2c, 'planks');
	for (const side of [-1, 1]) {
		const u = x + (side * wide) / 2;
		const four = [
			[u, 0, -4.5],
			[u, 0, 0],
			[u, high, 0],
			[u, high, -4.5]
		] as const;
		if (side < 0) c.quad(...four);
		else c.quad(four[1], four[0], four[3], four[2]);
	}
	garland(
		c,
		[x - wide / 2 - 0.2, high + 0.42],
		[x + wide / 2 + 0.2, high + 0.42],
		0.24,
		2,
		0.4,
		0.17
	);
	lantern(c, [x, high - 0.35, -0.5], 1.5);
}

/** The board with the name, in a frame of bulbs, as long as the name asks; `y` is its middle. */
export function nameBoard(
	c: Clay,
	t: Tent,
	y: number,
	z: number,
	most: number,
	paint: number
): void {
	const { at, size, shape } = boardOf(t.name);
	const high = Math.min(most / shape, 2.3);
	const wide = high * shape;
	const ground = pale(paint) ? 0x4a1c16 : paint;
	c.of(ground).box([0, y, z - 0.1], [wide + 0.5, high + 0.5, 0.3]);
	c.of(ground, 'sign').pane(
		...([
			[-wide / 2, y - high / 2, z + 0.07],
			[wide / 2, y - high / 2, z + 0.07],
			[wide / 2, y + high / 2, z + 0.07],
			[-wide / 2, y + high / 2, z + 0.07]
		] as const),
		at,
		size
	);
	const [w, h] = [wide / 2 + 0.32, high / 2 + 0.32];
	lampBand(
		c,
		[
			[-w, y - h],
			[w, y - h],
			[w, y + h],
			[-w, y + h],
			[-w, y - h]
		],
		z + 0.16,
		t.trim
	);
}

/** A window with a cross in it, a frame, two shutters and a box of flowers. */
export function windowAt(
	c: Clay,
	x: number,
	y: number,
	z: number,
	[w, h]: V2,
	trim: number,
	bloom = 0xc8281e
) {
	c.of(0xffffff, 'window').pane(
		...([
			[x - w / 2, y, z + 0.03],
			[x + w / 2, y, z + 0.03],
			[x + w / 2, y + h, z + 0.03],
			[x - w / 2, y + h, z + 0.03]
		] as const),
		...([
			[0, 0],
			[w > 1 ? 1.2 : 0.6, h > 1 ? 1.4 : 0.7]
		] as const)
	);
	c.of(0xf0ebdc);
	c.box([x, y + h + 0.07, z + 0.07], [w + 0.3, 0.14, 0.14]).box(
		[x, y - 0.05, z + 0.07],
		[w + 0.3, 0.1, 0.16]
	);
	for (const side of [-1, 1]) {
		c.of(0xf0ebdc).box([x + side * (w / 2 + 0.07), y + h / 2, z + 0.06], [0.14, h, 0.12]);
		c.of(trim, 'planks').box(
			[x + side * (w * 0.75 + 0.2), y + h / 2, z + 0.06],
			[w / 2, h + 0.1, 0.07]
		);
	}
	flowerBox(c, x - w / 2 - 0.1, x + w / 2 + 0.1, y - 0.1, z + 0.24, bloom);
}

/** A balcony across the front with turned posts and flowers all along its rail. */
export function balcony(
	c: Clay,
	half: number,
	y: number,
	z: number,
	wood: number,
	bloom: number
): void {
	c.of(wood, 'planks').box([0, y - 0.12, z + 0.7], [half * 2, 0.24, 1.5]);
	c.box([0, y + 1.02, z + 1.4], [half * 2, 0.1, 0.12]).box(
		[0, y + 0.12, z + 1.4],
		[half * 2, 0.08, 0.1]
	);
	const n = Math.round((half * 2) / 0.34);
	for (let i = 0; i <= n; i++) {
		const x = -half + (i / n) * half * 2;
		c.quad(
			[x - 0.1, y + 0.12, z + 1.42],
			[x + 0.1, y + 0.12, z + 1.42],
			[x + 0.1, y + 1, z + 1.42],
			[x - 0.1, y + 1, z + 1.42]
		);
	}
	for (let x = -half; x <= half + 0.01; x += (half * 2) / 6) {
		c.box([x, y + 0.5, z + 1.4], [0.18, 1.2, 0.18]);
		c.tube(
			[
				[x, y - 0.2, z + 1.3],
				[x, y - 1.1, z + 0.1]
			],
			0.09,
			4
		);
	}
	flowerBox(c, -half, half, y + 0.98, z + 1.62, bloom);
}

/** A round or square tower with a roof on it; `cap` is what kind. */
export type Cap = 'onion' | 'point' | 'crown';
export function tower(
	c: Clay,
	x: number,
	z: number,
	r: number,
	high: number,
	cap: Cap,
	paint: readonly [number, number, number],
	from = 0
): void {
	const [wall, trim, roof] = paint;
	c.of(wall, 'planks').turned(
		[x, 0, z],
		[
			[r, from],
			[r, high]
		],
		16
	);
	c.of(trim).turned(
		[x, high, z],
		[
			[r + 0.05, -0.5],
			[r + 0.35, -0.2],
			[r + 0.35, 0.1],
			[r, 0.12]
		],
		16
	);
	c.turned(
		[x, high * 0.55, z],
		[
			[r + 0.02, 0],
			[r + 0.16, 0.08],
			[r + 0.16, 0.28],
			[r + 0.02, 0.36]
		],
		16
	);
	c.of(0xffffff, 'lozenge').turned(
		[x, high * 0.62, z],
		[
			[r + 0.03, 0],
			[r + 0.03, 1.2]
		],
		16
	);
	capped(c.of(roof, 'metal'), [x, high + 0.1, z], r, cap);
	for (let k = 0; k < 6; k++) {
		const a = (k / 6) * Math.PI * 2 + 0.52;
		const [px, pz] = [x + Math.cos(a) * (r + 0.02), z + Math.sin(a) * (r + 0.02)];
		c.of(0xffffff, 'window').box([px, high * 0.82, pz], [0.5, 1.1, 0.5], -a);
	}
}

/** Its roof: an onion, a point, or a golden crown with eight balls. */
function capped(c: Clay, [x, top, z]: V3, r: number, cap: Cap): void {
	if (cap === 'onion')
		c.turned(
			[x, top, z],
			[
				[r * 1.12, 0],
				[r * 0.82, r * 0.5],
				[r * 0.95, r * 0.95],
				[r * 1.12, r * 1.5],
				[r * 0.95, r * 2.1],
				[r * 0.45, r * 2.7],
				[r * 0.14, r * 3.2],
				[0.03, r * 4.1]
			],
			14
		);
	else if (cap === 'point')
		c.turned(
			[x, top, z],
			[
				[r * 1.3, 0],
				[r * 0.5, r * 1.5],
				[0.03, r * 3.4]
			],
			12
		);
	else {
		c.of(0xd2a230, 'metal').turned(
			[x, top, z],
			[
				[r, 0],
				[r * 1.18, r * 0.9]
			],
			12
		);
		for (let k = 0; k < 8; k++) {
			const a = (k / 8) * Math.PI * 2;
			c.turned(
				[x + Math.cos(a) * r * 1.16, top + r * 0.85, z + Math.sin(a) * r * 1.16],
				[
					[0.02, 0],
					[0.24, 0.28],
					[0.02, 0.62]
				],
				6
			);
		}
	}
}

/** The low front of a side aisle: painted boards, windows, a frieze and a garland along it. */
export function aisle(c: Clay, t: Tent, x0: number, x1: number, high: number, bloom: number): void {
	const [low, top] = [Math.min(x0, x1), Math.max(x0, x1)];
	c.of(t.wall, t.front === 'chalet' ? 'planks' : 'paint').plate(
		[
			[low, 0],
			[top, 0],
			[top, high],
			[low, high]
		],
		0,
		0.3
	);
	c.of(t.trim).box([(low + top) / 2, 0.45, 0.05], [top - low, 0.9, 0.12]);
	c.of(t.wall, 'ornament').pane(
		...([
			[low, high - 1.3, 0.04],
			[top, high - 1.3, 0.04],
			[top, high, 0.04],
			[low, high, 0.04]
		] as const),
		...([
			[0, 0],
			[Math.round((top - low) / 1.3) * 1.3, 1.3]
		] as const)
	);
	c.of(t.trim).box([(low + top) / 2, high + 0.08, 0.12], [top - low + 0.3, 0.22, 0.5]);
	const n = Math.max(Math.floor((top - low) / 2.7), 1);
	for (let i = 0; i < n; i++)
		windowAt(c, low + ((i + 0.5) / n) * (top - low), 1.75, 0.02, [1.1, 1.4], t.trim, bloom);
	garland(c, [low, high - 0.1], [top, high - 0.1], 0.36, n, 0.4);
	lampBand(
		c,
		[
			[low, high + 0.3],
			[top, high + 0.3]
		],
		0.34,
		t.trim,
		0xffb14a
	);
}
/** A gable that is painted, framed and lit along its edge. */
export function gable(
	c: Clay,
	t: Tent,
	line: readonly V2[],
	doors: readonly V2[][],
	stuff: 'paint' | 'planks'
): void {
	c.of(t.wall, stuff).plate(
		[[line[0]![0], 0], ...line, [line[line.length - 1]![0], 0]],
		0,
		0.4,
		doors
	);
	lampBand(c, line, 0.12, t.trim);
}
export { arc };
