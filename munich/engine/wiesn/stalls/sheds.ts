// The things that stand by the hundred behind the fronts, one mould each: small tents, containers,
// caravans and lorries of the showmen, kitchens, parasols, stalls under a flat roof, pagodas.
import { Clay, type V2, type V3 } from '../look/clay';

/** A small tent, ten metres by fourteen, its gable open to the front. */
export function smallTent(fine: boolean): Clay {
	const c = new Clay();
	const [w, d, eaves, ridge] = [5, 7, 2.7, 4.9];
	c.of(0xffffff, 'canvas', true);
	c.quad([w, eaves, d], [w, eaves, -d], [0, ridge, -d], [0, ridge, d]);
	c.quad([-w, eaves, -d], [-w, eaves, d], [0, ridge, d], [0, ridge, -d]);
	c.quad([w, 0, d], [w, 0, -d], [w, eaves, -d], [w, eaves, d]);
	c.quad([-w, 0, -d], [-w, 0, d], [-w, eaves, d], [-w, eaves, -d]);
	const gable: V2[] = [
		[w, eaves],
		[0, ridge],
		[-w, eaves]
	];
	c.plate([[-w, 0], [w, 0], ...gable], -d, 0.05);
	c.plate(gable, d, 0.05);
	c.of(0xffe2b0, 'indoors').pane(
		[-w, 0, 2],
		[w, 0, 2],
		[w, eaves, 2],
		[-w, eaves, 2],
		[0, 0],
		[w * 2, eaves]
	);
	for (let x = -w; fine && x <= w; x += w / 2)
		c.of(0xe4e0d4, 'metal').box([x, eaves / 2, d + 0.02], [0.12, eaves, 0.12]);
	return c;
}

/** A flat roof of cloth on four posts, with crates or a bench under it: it fills whatever is left
 * between two bigger things, and is stretched to fit. */
export function awning(fine: boolean, roofOnly = false): Clay {
	const c = new Clay().of(0xffffff, 'canvas', true);
	const roof: [V3, V3, V3, V3] = [
		[-2, 2.45, 1.5],
		[2, 2.45, 1.5],
		[2, 2.95, -1.5],
		[-2, 2.95, -1.5]
	];
	// From the far side of the field nobody looks under it.
	if (roofOnly) return c.quad(...roof);
	c.leaf(...roof);
	c.of(0x8a7a64, 'planks').box([0.3, 0.45, -0.7], [2.6, 0.9, 1]);
	if (!fine) return c;
	c.of(0xffffff, 'canvas', true).leaf(
		[-2, 2.2, 1.5],
		[2, 2.2, 1.5],
		[2, 2.45, 1.5],
		[-2, 2.45, 1.5]
	);
	c.of(0x6d6a63, 'metal');
	for (const x of [-1.92, 1.92])
		for (const z of [-1.42, 1.42]) c.box([x, 1.25, z], [0.06, 2.5, 0.06]);
	return c;
}

/** A box without the side nobody sees. */
function lidded(c: Clay, [x, y, z]: V3, [w, h, d]: V3): Clay {
	c.box([x, y, z], [w, h, d]);
	c.index.length -= 6;
	return c;
}

/** A steel container, six metres long, with doors on both sides and a cooler on its roof. */
export function container(fine: boolean): Clay {
	const c = new Clay();
	lidded(c.of(0xffffff, 'planks', true), [0, 1.35, 0], [6.05, 2.7, 2.44]);
	if (!fine) return c;
	c.of(0x55585a, 'metal').box([0, 0.03, 0], [6.1, 0.14, 2.5]);
	for (const side of [-1, 1]) {
		c.of(0xc9c8c2).box([side * 1.6, 1.15, side * 1.23], [0.9, 2, 0.06]);
		c.of(0x2f3436, 'window').box([side * -1.2, 1.6, side * 1.23], [1.4, 0.9, 0.05]);
	}
	for (const x of [-3.03, 3.03])
		for (const z of [-0.6, 0.6]) c.of(0x8f918c, 'metal').box([x, 1.35, z], [0.06, 2.4, 0.05]);
	c.of(0xb9bab6, 'metal').box([-1.8, 2.85, 0.2], [1, 0.5, 0.9]);
	return c;
}

/** A wheel that stands on the ground at `x`, its outer face at `z`. */
function wheel(c: Clay, x: number, z: number, r: number, fine: boolean): void {
	const n = fine ? 12 : 8;
	const face = Math.sign(z);
	for (const [far, hue, out] of [
		[r, 0x17181a, 0],
		[r * 0.55, 0x9a9c9a, 0.012]
	] as const) {
		c.of(hue, far === r ? 'paint' : 'metal');
		const first = c.corner([x, r, z + face * out], [0, 0, face], [0, 0]);
		for (let k = 0; k <= n; k++) {
			const a = (k / n) * Math.PI * 2 * face;
			c.corner(
				[x + Math.cos(a) * far, r + Math.sin(a) * far, z + face * out],
				[0, 0, face],
				[0, 0]
			);
			if (k) c.index.push(first, first + k, first + k + 1);
		}
	}
	c.of(0x17181a);
	for (let k = 0; k < n; k++) {
		const [a, b] = [(k / n) * Math.PI * 2, ((k + 1) / n) * Math.PI * 2];
		const rim = (t: number, w: number): V3 => [x + Math.cos(t) * r, r + Math.sin(t) * r, w];
		c.leaf(rim(a, z), rim(a, z - face * 0.24), rim(b, z - face * 0.24), rim(b, z));
	}
}

/** A showman's caravan: round edges, a dark band of windows on both sides, a door, a tow bar. */
export function caravan(fine: boolean): Clay {
	const c = new Clay();
	const [half, wide] = [3.7, 1.2];
	const body: V2[] = [
		[-half, 0.42],
		[half, 0.42],
		[half + 0.12, 1.5],
		[half - 0.1, 2.72],
		[half - 0.42, 2.95],
		[-half + 0.42, 2.95],
		[-half + 0.1, 2.72],
		[-half - 0.12, 1.5]
	];
	if (fine)
		c.of(0xffffff, 'paint', true)
			.plate(body, wide, wide * 2)
			.plate(body, -wide, 0);
	else lidded(c.of(0xffffff, 'paint', true), [0, 1.68, 0], [7.5, 2.52, 2.4]);
	for (const side of [-1, 1]) {
		const z = side * (wide + 0.015);
		if (!fine) {
			const strip = (x: number, y0: number, y1: number, at: number) =>
				c.quad([-x * side, y0, at], [x * side, y0, at], [x * side, y1, at], [-x * side, y1, at]);
			c.of(0x2c3134);
			strip(2.8, 1.62, 2.28, z);
			strip(3.5, 0, 0.5, z - side * 0.1);
			continue;
		}
		// A skirt down to a hand's breadth over the ground, open where the wheels turn.
		c.of(0xc9cac4, 'metal');
		c.box([-2.55, 0.29, z - side * 0.05], [2.2, 0.28, 0.05]);
		c.box([2.2, 0.29, z - side * 0.05], [2.9, 0.28, 0.05]);
		c.of(0x7a3a2c).box([0, 1.32, z], [7.36, 0.09, 0.02]);
		const panes = side > 0 ? [-2.5, 2.5] : [-2.4, 0.1, 2.5];
		for (const x of panes) {
			c.of(0xdfe0da, 'metal').box([x, 1.98, z], [1.5, 0.86, 0.03]);
			c.of(0x6a6f70, 'window').box([x, 1.98, z + side * 0.012], [1.34, 0.7, 0.03]);
		}
		wheel(c, -0.75, side * (wide - 0.02), 0.34, true);
		wheel(c, 0.05, side * (wide - 0.02), 0.34, true);
	}
	if (!fine) return c;
	c.of(0xe3e3dc, 'metal').box([0.55, 1.5, wide + 0.02], [0.78, 1.95, 0.05]);
	c.of(0x53585a, 'window').box([0.55, 2.0, wide + 0.05], [0.5, 0.6, 0.02]);
	c.of(0x8b8d8a, 'metal').box([0.55, 0.22, wide + 0.35], [0.8, 0.06, 0.45]);
	c.box([0.55, 0.1, wide + 0.35], [0.7, 0.2, 0.36]);
	for (const z of [-0.5, 0.5])
		c.of(0x7e817e, 'metal').tube(
			[
				[half, 0.5, z],
				[half + 1.35, 0.46, 0]
			],
			0.045,
			4
		);
	c.tube(
		[
			[half + 1.2, 0, 0],
			[half + 1.2, 0.7, 0]
		],
		0.04,
		5
	);
	c.of(0xdadbd6, 'metal').box([-1.5, 3.05, 0], [1.1, 0.24, 0.8]);
	return c;
}

/** A lorry with its box: what a ride came in. */
export function lorry(fine: boolean): Clay {
	const c = new Clay();
	lidded(c.of(0xffffff, 'paint', true), [-1.1, 2.35, 0], [8.2, 2.9, 2.5]);
	lidded(c, [4.35, 1.75, 0], [2, 2.5, 2.4]);
	if (!fine) {
		c.of(0x1c1d1f).leaf([-5, 0, 0], [5, 0, 0], [5, 0.9, 0], [-5, 0.9, 0]);
		return c;
	}
	c.of(0x2a2c2e).box([-1, 0.72, 0], [8.6, 0.36, 1.7]);
	c.of(0x3b4245, 'window').box([5.37, 2.15, 0], [0.03, 0.95, 2.1]);
	for (const side of [-1, 1]) {
		c.of(0x3b4245, 'window').box([4.6, 2.15, side * 1.21], [0.9, 0.8, 0.03]);
		for (const x of [-4, -2.85, 4.2]) wheel(c, x, side * 1.23, 0.5, true);
		c.of(0xe9e2cc).box([-1.1, 2.1, side * 1.26], [8.2, 0.16, 0.02]);
		c.box([-1.1, 3.1, side * 1.26], [8.2, 0.1, 0.02]);
	}
	c.of(0xbfc1bd, 'metal').box([-5.21, 2.35, 0], [0.04, 2.8, 0.06]);
	return c;
}

/** A kitchen: a flat hall with a row of steel chimneys that never rest. */
export function kitchen(fine: boolean): Clay {
	const c = new Clay();
	c.of(0xd9d5ca, 'planks').box([0, 1.7, 0], [12, 3.4, 7]);
	c.of(0x8b8e8c, 'metal').box([0, 3.46, 0], [12.4, 0.14, 7.4]);
	if (!fine) return c;
	for (const x of [-4, -1.4, 1.4, 4]) {
		c.of(0xc4c6c4, 'metal').turned(
			[x, 3.5, -1],
			[
				[0.28, 0],
				[0.28, 1.6],
				[0.45, 1.65],
				[0.45, 1.8],
				[0.02, 1.95]
			],
			8
		);
		c.of(0xa5a8a6, 'metal').box([x + 0.4, 3.9, 1.6], [1.4, 0.8, 1.2]);
	}
	for (const x of [-3.5, 0, 3.5]) c.of(0xffd9a0, 'window').box([x, 1.9, 3.52], [2, 1.1, 0.06]);
	return c;
}

/** Four slopes of cloth from the corners of a square up to its middle, seen from below too. */
function pyramid(c: Clay, r: number, y: number, top: number, hem: number): void {
	const ring: V3[] = [
		[r, y, r],
		[r, y, -r],
		[-r, y, -r],
		[-r, y, r]
	];
	ring.forEach((p, i) => {
		const q = ring[(i + 1) % 4]!;
		const n: V3 = [p[0] + q[0], 2 * r * 0.6, p[2] + q[2]];
		const first = c.corner(p, n, [0, 0]);
		c.corner(q, n, [r * 2, 0]);
		c.corner([0, top, 0], n, [r, r]);
		c.index.push(first, first + 1, first + 2);
		c.leaf([p[0], y - hem, p[2]], [q[0], y - hem, q[2]], q, p);
	});
}

/** A big square parasol. */
export function parasol(): Clay {
	const c = new Clay();
	c.of(0xd8d2c0, 'metal').tube(
		[
			[0, 0, 0],
			[0, 2.9, 0]
		],
		0.035,
		5
	);
	pyramid(c.of(0xffffff, 'canvas', true), 1.65, 2.35, 3, 0.22);
	return c;
}

/** A pagoda: a square of canvas on four posts, drawn up to a point. */
export function pagoda(fine: boolean): Clay {
	const c = new Clay();
	const r = 2.5;
	pyramid(c.of(0xffffff, 'canvas', true), r, 2.6, 4.5, 0.34);
	c.quad([-r, 0, -r + 0.02], [r, 0, -r + 0.02], [r, 2.4, -r + 0.02], [-r, 2.4, -r + 0.02]);
	c.of(0x6b4a2c, 'planks').box([0, 0.5, r - 0.35], [r * 2 - 0.3, 1, 0.5]);
	if (!fine) return c;
	for (const x of [-r, r])
		for (const z of [-r, r]) c.of(0xe4e0d4, 'metal').box([x, 1.25, z], [0.09, 2.5, 0.09]);
	c.of(0xf0e2bd, 'bulbs').pane(
		[-r, 2.3, r + 0.02],
		[r, 2.3, r + 0.02],
		[r, 2.52, r + 0.02],
		[-r, 2.52, r + 0.02],
		[0, 0],
		[r * 2, 0.22]
	);
	c.of(0, 'goods').tint = [0.35, 0.31, 0];
	c.pane(
		[-2.2, 1.05, 1.9],
		[2.2, 1.05, 1.9],
		[2.2, 1.5, 1.9],
		[-2.2, 1.5, 1.9],
		[0, 0],
		[4.4, 0.4]
	);
	return c;
}

/** Stalls back to back under one low roof, ten metres by seven, striped awnings on both sides. */
export function market(fine: boolean): Clay {
	const c = new Clay();
	const [w, d, eaves, ridge] = [5, 3.5, 2.75, 3.65];
	c.of(0xffffff, 'canvas', true);
	for (const s of [-1, 1]) {
		const [x0, x1] = [s * w, -s * w];
		c.quad([x1, eaves, s * d], [x0, eaves, s * d], [x0, ridge, 0], [x1, ridge, 0]);
		c.of(0xffffff, 'stripes', true).leaf(
			[x1, eaves - 0.55, s * (d + 1.3)],
			[x0, eaves - 0.55, s * (d + 1.3)],
			[x0, eaves - 0.02, s * d],
			[x1, eaves - 0.02, s * d]
		);
		c.of(0x6d4527, 'planks').quad(
			[x1, 0, s * d],
			[x0, 0, s * d],
			[x0, 1.05, s * d],
			[x1, 1.05, s * d]
		);
		c.of(0, 'goods').tint = [0.35, s > 0 ? 0.31 : 0.81, 0];
		const z = s * (d - 0.9);
		c.pane([x1, 1.05, z], [x0, 1.05, z], [x0, eaves, z], [x1, eaves, z], [0, 0], [w * 2, 1.7]);
		c.of(0xffffff, 'canvas', true);
	}
	const end: V2[] = [
		[-d, 0],
		[d, 0],
		[d, eaves],
		[0, ridge],
		[-d, eaves]
	];
	for (const s of [-1, 1]) {
		c.of(0x7a5232, 'planks');
		const first = c.corners;
		for (const [z, y] of end) c.corner([s * w, y, z], [s, 0, 0], [z, y]);
		for (const k of [1, 2, 3])
			c.index.push(first, first + k + (s > 0 ? 1 : 0), first + k + (s > 0 ? 0 : 1));
	}
	if (!fine) return c;
	for (const s of [-1, 1]) {
		c.of(0xe8d9a8).box([0, eaves + 0.02, s * (d + 0.03)], [w * 2 + 0.1, 0.16, 0.1]);
		c.of(0, 'bulbs').box([0, eaves - 0.16, s * (d + 0.06)], [w * 2, 0.2, 0.05]);
		for (const x of [-w, 0, w])
			c.of(0xe4e0d4, 'metal').box([x, eaves / 2, s * d], [0.12, eaves, 0.12]);
		c.of(0x8a6238, 'wood').box([0, 1.08, s * (d - 0.1)], [w * 2, 0.06, 0.6]);
	}
	return c;
}
