// The colours of the houses against 22 photographs of streets inside the ring: how strong a wall's
// colour is there, and how many houses stand out.
import { expect, test } from 'bun:test';
import { asset } from './read';

type Meta = { core: number };
const { arrays, meta } = asset<Meta>('buildings');
const tint = arrays.tint as Uint8Array;

/** How far the strongest of a wall's three colours lies above the weakest, 0 for grey. */
const strength = (house: number): number => {
	const [r, g, b] = [0, 1, 2].map((c) => tint[house * 6 + c]!) as [number, number, number];
	return (Math.max(r, g, b) - Math.min(r, g, b)) / Math.max(r, g, b);
};
const old = Array.from({ length: meta.core }, (_, i) => strength(i)).sort((a, b) => a - b);

test('the plaster of the old town is cream, sand and grey, not paint from a toy box', () => {
	expect(old[Math.floor(old.length / 2)]!).toBeWithin(0.08, 0.18);
});

test('about one house in eight is strongly coloured, as in the photographs', () => {
	const strong = old.filter((s) => s > 0.32).length / old.length;
	expect(strong).toBeWithin(0.05, 0.16);
});
