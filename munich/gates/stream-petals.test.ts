// The colour of a flower is looked up by a number that comes to the shader blended between corners.
// Where all corners say the same, the card still gives back a hair more or less than that, and a
// number cut off instead of rounded names the colour beside it: tulips were red with a yellow grid.
import { expect, test } from 'bun:test';
import { bodyMaterial, tuftMaterial } from '../engine/plants/bedding';

/** The number of the colour a material's shader takes for a patch, worked out here as there. */
function petalIn(material: ReturnType<typeof tuftMaterial>): (patch: number) => number {
	const given = { vertexShader: '', fragmentShader: '#include <common>', uniforms: {} };
	material.onBeforeCompile(given as never, undefined as never);
	const [, name, sum] = /petalOf\(float (\w+)\)\s*{\s*return uPetals\[(.+)\];\s*}/.exec(
		given.fragmentShader
	)!;
	const tools = {
		int: Math.trunc,
		floor: Math.floor,
		mod: (a: number, b: number) => a - b * Math.floor(a / b)
	};
	const run = new Function('tools', name!, `const { int, floor, mod } = tools; return ${sum};`);
	return (patch) => run(tools, patch) as number;
}

test('a flower has one colour, however its number was blended', () => {
	for (const material of [tuftMaterial(), bodyMaterial()]) {
		const petal = petalIn(material);
		for (let patch = 0; patch < 5000; patch++)
			for (const off of [0, -4e-4, 4e-4]) expect(petal(patch + off)).toBe(patch % 6);
	}
});
