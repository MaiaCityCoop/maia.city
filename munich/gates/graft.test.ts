// Models read from a table bring their own surface directions. three.js cannot see them in the
// geometry and then shades every triangle flat, which made the whole crowd look carved from wood.
// How hair is marked is asked of the grown body here; of the measured one in
// people-heads-measured.test.ts, whose hair says it in another way.
import './folk/grown';
import { expect, test } from 'bun:test';
import { MeshStandardMaterial, ShaderLib, type WebGLRenderer } from 'three';
import { graft } from '../engine/people/graft';
import { hairOf, HEM } from '../engine/people/models/head';
import { RELIEF, SKIN } from '../engine/people/skin';

type Compiled = Parameters<MeshStandardMaterial['onBeforeCompile']>[0];

function compiled(): Compiled {
	const material = graft(new MeshStandardMaterial(), {
		name: 'test',
		uniforms: {},
		head: '',
		body: 'placeNow = position; normalNow = vec3(0.0, 1.0, 0.0);'
	});
	const { vertexShader, fragmentShader } = ShaderLib.standard;
	const shader = { vertexShader, fragmentShader, uniforms: {} } as unknown as Compiled;
	material.onBeforeCompile(shader, null as unknown as WebGLRenderer);
	return shader;
}

test('a grafted model is shaded round, though its geometry has no normals of its own', () => {
	const { vertexShader, fragmentShader } = compiled();
	expect(vertexShader.startsWith('#undef FLAT_SHADED\n')).toBe(true);
	expect(fragmentShader.startsWith('#undef FLAT_SHADED\n')).toBe(true);
});

test('the directions of the model reach the light', () => {
	expect(compiled().vertexShader).toContain('vec3 objectNormal = normalNow;');
});

test('hair carries the mark its lower edge frays by, and only there', () => {
	for (const kind of ['short', 'long', 'fringe'] as const) {
		const { corners } = hairOf(kind, true);
		const low = Math.min(...corners.map((c) => c.p[1]));
		expect(corners.every((c) => c.shade === HEM || c.shade === 1)).toBe(true);
		expect(corners.filter((c) => c.p[1] < low + 0.005).every((c) => c.shade === HEM)).toBe(true);
		expect(corners.some((c) => c.shade === 1)).toBe(true);
	}
});

test('strands and folds turn the light, not only the colour', () => {
	expect(SKIN).toContain('float standsOut');
	expect(RELIEF).toContain('normal = shaped(normal)');
});

test('the paint reads only what three.js has declared above it', () => {
	const { fragmentShader } = ShaderLib.standard;
	const above = fragmentShader.slice(0, fragmentShader.indexOf('#include <common>'));
	expect(above).toContain('varying vec3 vViewPosition');
	// The normal comes later, so the paint must be handed what it wants to know of it.
	expect(above).not.toContain('normal_pars_fragment');
	expect(SKIN).not.toContain('vNormal');
});
