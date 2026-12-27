import { describe, expect, test } from 'bun:test';
import { type Material, type Mesh, MeshStandardMaterial, ShaderLib } from 'three';
import { NEEDS } from '../engine/move/crew/combed.glsl';
import { Saloon } from '../engine/move/crew/saloon';
import type { DarkUniforms } from '../engine/under/dark';
import { inStation } from '../engine/under/folk/light';
import { Riders } from '../engine/under/folk/riders';

/** The fragment shader of a material, as three gets it. */
function fragmentOf(material: Material): string {
	const { vertexShader, fragmentShader } = ShaderLib.physical;
	const shader = { uniforms: {}, vertexShader, fragmentShader };
	material.onBeforeCompile(shader as never, null as never);
	return shader.fragmentShader;
}
/** That of the people in a room. */
function shaderOf(people: { first: () => { traverse: Mesh['traverse'] } }): string {
	let material: Material | undefined;
	people.first().traverse((o) => {
		material ??= (o as Mesh).material as Material | undefined;
	}, 30_000);
	return fragmentOf(material!);
}
const none = new Proxy({}, { get: () => ({ value: 0 }) }) as DarkUniforms;
const shaders = {
	'a tram or a bus': () => shaderOf(new Saloon() as never),
	'a train': () => shaderOf(new Riders(none))
};

describe('hair and beards in the light of a car', () => {
	for (const [room, shader] of Object.entries(shaders))
		test(`in ${room} a band of light runs over hair, and its edge thins out`, () => {
			const text = shader();
			const from = text.indexOf('vec3 strandHere(');
			expect(from).toBeGreaterThan(0);
			// What the people's own code says must be there before it is asked for.
			for (const need of NEEDS) expect(text.slice(0, from), need).toContain(need);
			// The room's light is the last word: whatever is painted after it would be thrown away.
			const [light, total] = [
				text.lastIndexOf('gleam(strand'),
				text.indexOf('vec3 totalDiffuse =')
			];
			expect(text.lastIndexOf('thinnedOut(diffuseColor')).toBeGreaterThan(from);
			expect(light).toBeGreaterThan(from);
			expect(light).toBeLessThan(total);
		});

	test('whoever is only a picture far down the platform is not asked for hair', () => {
		const flat = new MeshStandardMaterial();
		inStation(flat, none);
		const text = fragmentOf(flat);
		expect(text).toContain('float own;');
		for (const word of ['strandHere', 'beardHere', 'hairy']) expect(text).not.toContain(word);
	}, 30_000);
});
