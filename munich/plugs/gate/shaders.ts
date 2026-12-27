// Shaders that strangers bring: what may run on the card, which programs are shared, and that a
// broken one is found before anybody sees it.
import { expect, test } from 'bun:test';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
	Mesh,
	MeshStandardMaterial,
	Scene,
	ShaderLib,
	ShaderMaterial,
	type WebGLRenderer,
	WebGLRenderTarget
} from 'three';
import { WALL } from '../../engine/facades/glsl/wall';
import { facesMaterial } from '../../engine/facades/material';
import { print } from '../check';
import type { Chosen } from '../chosen';
import { everywhere } from '../choice';
import { files } from '../find';
import { Plugs } from '../index';
import { keep } from '../keep';
import { cut, glslWrong, graft, holds, warm } from '../shader';
import { clouds, FIELD, withField } from '../slots/clouds';
import { faces } from '../slots/wall';
import { facts, kept, plugs } from './kit';

const OWN = clouds.own.field!.join('\n');
const ROWS = `float cloudRows(vec2 at) { return 0.75 + 0.25 * sin(at.x * 6.2831853 / 6000.0); }
${OWN.replace('uSlab.z * part', 'uSlab.z * part * cloudRows(at)')}`;
const wrong = (glsl: string) => clouds.wrong!(glsl.split('\n'));
const first = (more: string) => ROWS.replace('float h =', `${more}\n\tfloat h =`);

test('a cloud shader: the whole way of a stranger, from a draft to the sky', async () => {
	const at = mkdtempSync(join(tmpdir(), 'plugs-'));
	const { thing: _, ...draft } = facts(null, { says: 'Clouds in rows.' });
	const seal = () =>
		keep('weather.clouds.field', 'rows', draft, ROWS, { folder: at, slots: [clouds] });
	const path = await seal();
	expect(await seal()).toBe(path);
	const [place, name] = path.split('/') as [string, string];
	const now = await new Plugs(files(at)).open([everywhere({ [place]: name })]);
	const sky = withField(`uniform vec4 uSlab;\n${OWN}\nvoid main() {}`, now.use(clouds, 'field'));
	expect(sky).toContain('part * cloudRows(at)');
	expect(sky).toContain('uniform vec4 uSlab');
	expect(sky.split(FIELD).length).toBe(2);
});

test('a shader may count, call and be commented in any language', () => {
	for (const good of [
		ROWS,
		first('for (int i = 0; i < 8; i++) part *= 0.9;'),
		first('for(int i=0;i<8;i++){ if (i == 3) part *= 0.9; }'),
		first('float i = 0.5; i += 0.1; // Wölkchen, ganz weich'),
		ROWS.replace(`${FIELD} {`, `${FIELD}\n{`),
		ROWS.replace(FIELD, FIELD.replace(', float lod', ',\n\tfloat lod'))
	])
		expect(wrong(good)).toEqual([]);
});

test('a shader that hangs the card or cuts into the one around it is refused', () => {
	const chain = Array.from({ length: 9 }, (_, i) =>
		i
			? `float f${i}(float x) { return f${i - 1}(x) + f${i - 1}(x); }`
			: 'float f0(float x) { return x; }'
	).join('\n');
	for (const [bad, why] of [
		[`uniform sampler2D uMore;\n${ROWS}`, /uniform/],
		[first('while (true) part *= 0.9;'), /while/],
		[first('for (int i = 0; i < int(lod); i++) part *= 0.9;'), /count/],
		[first('for (int i = 0; i < 9; i++) for (int k = 0; k < 9; k++) part *= 0.9;'), /162 turns/],
		// A counter that goes back never arrives, however its loop reads.
		[first('for (int i = 0; i < 8; i++) { i = 0; }'), /changes i/],
		[first('for (int i = 0; i < 8; i++) { --i; }'), /changes i/],
		[first('for (int i = 0; i < 8; i++) { i -= 1; }'), /changes i/],
		[
			`void back(inout int n) { n = 0; }\n${first('for (int i = 0; i < 8; i++) back(i);')}`,
			/counter/
		],
		// Nine functions that each call the one before twice run 511 of them.
		[`${chain}\n${first('part *= f8(part);')}`, /turns/],
		[`float f(float x) { return f(x); }\n${first('part *= f(part);')}`, /turns/],
		// The end of this comment would hide the next line from the card and show it here.
		[first('// \\\n/* \n while (true) {} // */'), /says \\/],
		[`#define mix max\n${ROWS}`, /#/],
		[first('float ä = 1.0;'), /ä.*comment/],
		[`${ROWS}}`, /brace/],
		['float other() { return 1.0; }', /no function with the head.*cloudAt/]
	] as const)
		expect([bad, wrong(bad).join()]).toEqual([bad, expect.stringMatching(why)]);
	expect(glslWrong(`${ROWS}\n${OWN}`, FIELD).join()).toMatch(/2 function/);
});

/** The fragment shader and uniforms of a material as three would compile them. */
const textOf = (material: MeshStandardMaterial) => {
	const { vertexShader, fragmentShader, uniforms } = ShaderLib.physical;
	const shader = { vertexShader, fragmentShader, uniforms: { ...uniforms } } as any;
	material.onBeforeCompile(shader, null as never);
	return shader as { fragmentShader: string; uniforms: Record<string, { value: unknown }> };
};

test('equal texts share a program, and no other two ever do', () => {
	const material = (gloss: string, text?: string) => {
		const m = new MeshStandardMaterial();
		// As parts do today: one fixed name, whatever the text says.
		m.customProgramCacheKey = () => 'faces';
		return graft(m, (s) => void (s.fragmentShader += gloss), text);
	};
	const key = (gloss: string, text?: string) => material(gloss, text).customProgramCacheKey();
	expect(key('a', 'a')).toBe(key('a', 'a'));
	expect(key('a', 'a')).not.toBe(key('b', 'b'));
	expect(key('a', 'a')).toMatch(/^faces/);
	// Who does not say what is put in gets a program of its own: slower, and never a wrong one.
	expect(key('a')).not.toBe(key('b'));
	// Two on top of each other both act, and both count.
	const twice = graft(material('a', 'a'), (s) => void (s.fragmentShader += 'c'), 'c');
	expect(textOf(twice).fragmentShader).toEndWith('ac');
	expect(twice.customProgramCacheKey()).not.toBe(key('a', 'a'));
});

test('the brick made of numbers is still the brick the houses are built with', () => {
	// slots/wall.ts holds this function with its numbers taken out. If the houses get a better one,
	// take it over there as well and write its new print here; otherwise the old one would win.
	const today = cut(WALL, 'void bricks(float u, float v)').replace(/\s+/g, ' ');
	expect(print(today).slice(0, 12)).toBe('b14951cf8f02');
});

test('a facade material: a new brick reaches every house at once, with no new program', async () => {
	const s = plugs();
	const street = (from: Chosen) =>
		Promise.all([1, 2, 3].map(async () => (await from.make(faces)).material));
	const now = await s.open([]);
	const brick = kept('facades.wall.brick', 'handmade');
	const then = await s.open([everywhere({ 'facades.wall.brick': brick })]);
	const [old, fresh] = [await street(now), await street(then)];
	expect(new Set(fresh).size).toBe(1);
	const [a, b] = [old[0]!, fresh[0]!];
	expect(b).not.toBe(a);
	expect(b.customProgramCacheKey()).toBe(a.customProgramCacheKey());
	const text = textOf(b).fragmentShader;
	expect(text.match(/void bricks\(/g)!.length).toBe(1);
	// Not one picture more than before, so the 16 a card allows are as far away as they were.
	const pictures = (glsl: string) => glsl.match(/\bsampler\w+/g)!.length;
	const { uniforms } = await now.make(faces);
	expect(pictures(text)).toBe(pictures(textOf(facesMaterial(uniforms)).fragmentShader));
	expect([text.includes('cityLying'), text.includes('uBrick')]).toEqual([true, true]);
	expect(textOf(b).uniforms.uBrick!.value).not.toEqual(textOf(a).uniforms.uBrick!.value);
	// The pictures do not depend on the brick, so both walls look into the same ones.
	expect((await then.make(faces)).uniforms.uGrain.value).toBe(uniforms.uGrain.value);
});

test('a shader compiles for the picture it is drawn into, and one that fails is found first', async () => {
	const [lit, haze] = [new WebGLRenderTarget(), new WebGLRenderTarget()];
	const into: unknown[] = [];
	let target: unknown = null;
	const debug = { onShaderError: null as unknown };
	const gl = { getShaderInfoLog: () => 'ERROR: 0:7', getProgramInfoLog: () => '' };
	const program = {
		getUniforms: () => (debug.onShaderError as (...a: unknown[]) => void)?.(gl, 1, 2, 3)
	};
	const programs: unknown[] = [program];
	const renderer = {
		debug,
		info: { programs },
		getRenderTarget: () => target,
		setRenderTarget: (to: unknown) => (target = to),
		compileAsync: async () => void into.push(target)
	} as unknown as WebGLRenderer;
	const object = new Mesh();
	const steps = [{ object }, { object, into: haze }, { object, into: null }];
	const ready = warm(renderer, steps, {} as never, new Scene(), lit);
	// The city goes on drawing while the card compiles.
	expect([into, target]).toEqual([[lit, haze, null], null]);
	await expect(ready).rejects.toThrow('ERROR: 0:7');
	expect(debug.onShaderError).toBeNull();
	// three may also throw on the spot. Even then the city draws into its own picture again.
	renderer.compileAsync = () => {
		throw new Error('no such material');
	};
	target = haze;
	await expect(warm(renderer, steps, {} as never, new Scene(), lit)).rejects.toThrow('no such');
	expect(target).toBe(haze);
});

test('a shader counts as shown only where something is drawn with it', () => {
	const quad = (fragmentShader: string) =>
		new Mesh(undefined, new ShaderMaterial({ fragmentShader }));
	const drawn = [{ object: new Mesh() }, { object: quad(`${ROWS} void main() {}`), into: null }];
	expect([holds(drawn, ROWS), holds(drawn, OWN)]).toEqual([true, false]);
	const wall = graft(new MeshStandardMaterial(), () => {}, 'float a;');
	expect(holds([{ object: new Mesh(undefined, wall) }], 'float a;')).toBe(true);
});
