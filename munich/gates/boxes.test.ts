// The window boxes of ordinary houses keep the seasons as the famous ones do: geraniums from spring
// to autumn, fir twigs over the winter. Everything that grows in a box has to know it.
import { expect, test } from 'bun:test';
import { BLOOM } from '../engine/air';
import { flowers } from '../engine/facades/boxes';
import type { Axes, Spot } from '../engine/facades/frame';
import { ROOF } from '../engine/facades/glsl/roof';
import type { House } from '../engine/facades/houses';
import type { Hole } from '../engine/facades/rhythm';
import { Soup, STUFF } from '../engine/facades/soup';

const axes = {
	at: (u: number, y: number, out: number): Spot => [u, y, out],
	way: (u: number, y: number, out: number): Spot => [u, y, out],
	n: [0, 0, 1]
} as unknown as Axes;

test('leaves and petals are made of what grows, and only the box is not', () => {
	for (const seed of [0.11, 0.42, 0.87]) {
		const soup = new Soup();
		const hole = { u: 0, y: 2, hx: 0.6, hy: 0.8, c: 1, k: 1 } as Hole;
		flowers(soup, axes, { seed } as House, hole, true);
		const { aKind, color } = soup.geometry().attributes;
		const kinds = new Set<number>();
		for (let i = 0; i < aKind!.count; i++) {
			kinds.add(aKind!.getX(i));
			const [r, g] = [color!.getX(i), color!.getY(i)];
			const [red, green] = [r > g * 1.6, g > r * 1.2];
			if (red || green) expect(aKind!.getX(i)).toBe(STUFF.bloom);
		}
		expect(kinds).toEqual(new Set([STUFF.metal, STUFF.bloom]));
	}
});

test('no geranium flowers in the snow', () => {
	expect(BLOOM.winter).toBe(0);
	expect(BLOOM.summer).toBe(1);
	expect(ROOF).toContain('uBloom');
});
