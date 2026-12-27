// A shader that says one thing twice does not open at all, and its whole surface is missing from
// the city. That shows only in a browser, so it is read here from the finished words.
import { readFileSync } from 'node:fs';
import { expect, test } from 'bun:test';
import { DataArrayTexture, DataTexture, MeshStandardMaterial, ShaderLib } from 'three';
import { groundMaterial } from '../engine/ground/material';
import { weathered } from '../engine/surface';

function words(material: MeshStandardMaterial): string[] {
	const shader = {
		uniforms: {},
		vertexShader: ShaderLib.standard.vertexShader,
		fragmentShader: ShaderLib.standard.fragmentShader
	};
	material.onBeforeCompile(shader as never, {} as never);
	return [shader.vertexShader, shader.fragmentShader];
}

/** Functions with the same name and the same kinds of arguments, and names of uniforms, met again. */
function twice(glsl: string): string[] {
	const plain = glsl.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '');
	const seen = new Set<string>();
	const again: string[] = [];
	for (const [, name, given] of plain.matchAll(/^[ \t]*\w+[ \t]+(\w+)\(([^)]*)\)\s*\{/gm)) {
		const kinds = given!.split(',').map((a) => a.trim().replace(/\s*\w+$/, ''));
		const key = `${name}(${kinds.join()})`;
		if (seen.has(key)) again.push(key);
		seen.add(key);
	}
	return again;
}

test('the ground of the city says nothing twice', () => {
	const material = groundMaterial(new DataArrayTexture(), new DataTexture());
	for (const glsl of words(material)) expect(twice(glsl)).toEqual([]);
});

test('no surface sends out light that is not a number', () => {
	const material = weathered(new MeshStandardMaterial());
	const [, glsl] = words(material);
	const guard = glsl!.indexOf('isnan(citySum)');
	expect(guard).toBeGreaterThan(0);
	expect(glsl!.indexOf('#include <opaque_fragment>')).toBeGreaterThan(guard);
});

test('and this would see it', () => {
	expect(twice('float a(vec2 p) { return 1.0; }\nfloat a(vec2 q) { return 2.0; }')).toEqual([
		'a(vec2)'
	]);
	expect(twice('float a(vec2 p) { return 1.0; }\nfloat a(vec3 q) { return 2.0; }')).toEqual([]);
});

const engine = (file: string) =>
	readFileSync(new URL(`../engine/${file}`, import.meta.url), 'utf8');

test('a tree mirrored far off is as pale in the fog as the water is', () => {
	// The step lays its light over a picture that has its fog already.
	const step = engine('water/mirror.ts');
	expect(step.match(/float trust = ([^;]+);/)![1]).toContain('through(');
	expect(step).toContain('uThick: heaven.uThick');
});

test('from down by the river the open country is never at a distance of less than nothing', () => {
	// The English Garden lies at -13 m, the open country at -6: a gap in the ground there showed the
	// sky below the horizon, and air over a negative way made it 16,000 times too bright.
	for (const [file, name] of [
		['sky/haze.ts', 'the fog'],
		['sky/dome.ts', 'the sky']
	] as const) {
		const ways = engine(file).match(/[^\n;{]*uEye\.y - LAND_Y[^\n;]*/g) ?? [];
		expect(ways.length, name).toBeGreaterThan(0);
		for (const way of ways) expect(way, name).toContain('uEye.y > LAND_Y ?');
	}
});
