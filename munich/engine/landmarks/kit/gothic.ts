// What Gothic builders repeated without end: friezes of little arches, tracery gables, canopies.
import type { Clay, V2 } from './clay';
import { sheet } from './openings';
import type { Skin } from './skins';

/** A frieze of small pointed arches standing `proud` of the wall, from x0 to x1. */
export function arches(
	c: Clay,
	[x0, x1]: readonly [number, number],
	y: number,
	h: number,
	proud: number,
	each: number,
	skin: Skin
): void {
	const n = Math.max(Math.round((x1 - x0) / each), 1);
	const w = (x1 - x0) / n;
	const foot: V2[] = [];
	for (let i = 0; i < n; i++) {
		const x = x0 + i * w;
		const [t, m] = [w * 0.16, w / 2];
		foot.push([x, y], [x + t, y], [x + t, y + h * 0.3], [x + m * 0.62, y + h * 0.56]);
		foot.push([x + m, y + h * 0.72], [x + w - m * 0.62, y + h * 0.56]);
		foot.push([x + w - t, y + h * 0.3], [x + w - t, y]);
	}
	foot.push([x1, y]);
	sheet(c, [...foot, [x1, y + h], [x0, y + h]], [], skin, proud);
	c.flat(
		[
			[x0, y + h, proud],
			[x1, y + h, proud],
			[x1, y + h, 0],
			[x0, y + h, 0]
		],
		skin
	);
	// The undersides, which catch the shadow that makes the frieze readable.
	for (let i = 0; i + 1 < foot.length; i++) {
		const [a, b] = [foot[i]!, foot[i + 1]!];
		c.flat(
			[
				[a[0], a[1], 0],
				[b[0], b[1], 0],
				[b[0], b[1], proud],
				[a[0], a[1], proud]
			],
			skin,
			{ shade: [0.5, 0.5, 0.9, 0.9] }
		);
	}
}
