// The stairs from the foot of the Bavaria down to the field: dark worn steps between two broad
// ramps of pale stone, and at their foot a pillar on either side.
import { Clay } from '../look/clay';
import { STAIRS } from '../site';

/** Width of the pale ramps beside the steps. */
export const CHEEK = 1.35;

export function stairs(height: (a: number, b: number) => number): Clay {
	const c = new Clay();
	const { from, to, half } = STAIRS;
	const [top, foot] = [height(from - 1, 0), height(to + 1.5, 0)];
	const n = Math.round((top - foot) / 0.165);
	const flights = 3;
	const landing = 1.4;
	const tread = (to - from - landing * (flights - 1)) / n;
	const rise = (top - foot) / n;
	const each = Math.ceil(n / flights);
	let [a, y] = [from, top];
	for (let i = 0; i < n; i++) {
		const deep = tread + (i > 0 && i % each === 0 ? landing : 0);
		c.of(i % 3 ? 0x857c69 : 0x91876f, 'stone');
		c.quad([a, y, half], [a + deep, y, half], [a + deep, y, -half], [a, y, -half]);
		c.quad(
			[a + deep, y - rise, half],
			[a + deep, y - rise, -half],
			[a + deep, y, -half],
			[a + deep, y, half]
		);
		a += deep;
		y -= rise;
	}
	ramps(c, top, foot, each * tread, landing, rise * each);
	for (const side of [-1, 1]) pillar(c, to + 0.5, foot, side * (half + CHEEK / 2 + 0.1));
	return c;
}

/** The slanting ramps, one length beside every flight, level beside every landing. */
function ramps(c: Clay, top: number, foot: number, run: number, rest: number, fall: number): void {
	const { from, to, half } = STAIRS;
	c.of(0xc3baa6, 'stone');
	for (const side of [-1, 1]) {
		const [near, far] = [side * half, side * (half + CHEEK)];
		const [b0, b1] = [Math.max(near, far), Math.min(near, far)];
		let [a, y]: [number, number] = [from, top + 0.22];
		const piece = (deep: number, down: number) => {
			const [e, z] = [Math.min(a + deep, to + 0.6), Math.max(y - down, foot + 0.22)];
			c.quad([a, y, b0], [e, z, b0], [e, z, b1], [a, y, b1]);
			for (const [b, turn] of [
				[b0, 1],
				[b1, -1]
			] as const) {
				const [p, q] = turn > 0 ? [a, e] : [e, a];
				const [u, v] = turn > 0 ? [y, z] : [z, y];
				c.quad([p, u - 1.7, b], [q, v - 1.7, b], [q, v, b], [p, u, b]);
			}
			[a, y] = [e, z];
		};
		for (let k = 0; k < 3; k++) {
			piece(run, fall);
			if (k < 2) piece(rest, 0);
		}
	}
}

/** A square block, a shaft that narrows upwards and a flat cap. */
function pillar(c: Clay, a: number, foot: number, b: number): void {
	c.of(0x9c9482, 'stone').box([a, foot + 0.35, b], [1.75, 1.7, 1.75]);
	c.box([a, foot + 1.3, b], [1.5, 0.22, 1.5]);
	c.of(0xb9b09c, 'stone').turned(
		[a, foot + 1.4, b],
		[
			[0.78, 0],
			[0.56, 2.35]
		],
		4
	);
	c.of(0x6f6a5e, 'stone').box([a, foot + 3.84, b], [1.25, 0.2, 1.25]);
}
