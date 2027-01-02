// A part that a program gives several times is one part in several levels.
import { expect, test } from 'bun:test';
import { levelsOf } from '../src/lib/engine/levels';

const part = (name: number, corners: number, material = 0) => ({
	...{ name, material },
	...{ corners: new Float32Array(corners * 8), faces: new Uint32Array(3) }
});
const sizes = (all: ReturnType<typeof levelsOf>) =>
	all.map((levels) => [levels[0].name, ...levels.map((l) => l.corners.length / 8)]);

test('what has the same name is one part, the finest level first', () => {
	const grown = [part(2, 900), part(0, 400), part(0, 100), part(2, 50), part(1, 7), part(0, 20)];
	expect(sizes(levelsOf(grown))).toEqual([
		[2, 900, 50],
		[0, 400, 100, 20],
		[1, 7]
	]);
	expect(levelsOf([])).toEqual([]);
});

test('a level cannot be of another material', () => {
	expect(() => levelsOf([part(0, 9, 1), part(0, 3, 2)])).toThrow('one material');
});

test('a phone leaves out fine levels that weigh too much, and never the last one', () => {
	const heavy = 150_000; // corners: 4.8 million bytes
	const grown = [part(0, heavy), part(0, 9_000), part(0, 90), part(1, heavy), part(2, 900)];
	expect(sizes(levelsOf(grown, true))).toEqual([
		[0, 9_000, 90],
		[1, heavy],
		[2, 900]
	]);
	expect(sizes(levelsOf(grown))[0]).toEqual([0, heavy, 9_000, 90]);
});
