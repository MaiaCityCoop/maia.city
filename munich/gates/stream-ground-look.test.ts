// The ground in tiles is drawn by the very shader of the whole one. Only how a corner is read, where
// the field lies and, from afar, what lies where is said anew; and when a line it hangs on is gone
// from that shader, it says so here and not on somebody's phone.
import { expect, test } from 'bun:test';
import { DataTexture, type MeshStandardMaterial, ShaderLib } from 'three';
import { groundMaterial } from '../engine/ground/material';
import { buildMeadow } from '../engine/meadow';
import { bare, nothing } from '../engine/meadow/contract';
import { farGround, GREEN, kindsPicture, nearGround, There } from '../engine/stream/ground/look';
import { Rolling, WIDE } from '../engine/stream/ground/rolling';

type Compiled = { vertexShader: string; fragmentShader: string; uniforms: Record<string, unknown> };
function compiled(material: MeshStandardMaterial): Compiled {
	const { vertexShader, fragmentShader, uniforms } = ShaderLib.physical;
	const shader = { vertexShader, fragmentShader, uniforms: { ...uniforms } };
	material.onBeforeCompile(shader as never, null as never);
	return shader;
}
const field = new Rolling(
	{ copyTextureToTexture: () => {} } as never,
	new Uint8Array(WIDE * WIDE * 3)
);
const stones = new DataTexture() as never;
const meadow = () => buildMeadow({ green: () => bare(nothing()), height: () => 0 });
/** Lines of a shader without how far they stand in. */
const lines = (text: string) =>
	text
		.split('\n')
		.map((line) => line.trim())
		.filter(Boolean);

test('near the eye only the corners and the field are read another way', () => {
	const lawn = meadow();
	const whole = groundMaterial(stones, field.window);
	const own = nearGround(stones, field);
	lawn.onGreen(whole, GREEN.near);
	lawn.onGreen(own, GREEN.near);
	const [a, b] = [compiled(whole), compiled(own)];
	const known = new Set(lines(a.fragmentShader));
	const other = lines(b.fragmentShader).filter((line) => !known.has(line));
	// The way to read the field, and the two places where it is asked.
	expect(other.length).toBeLessThan(16);
	expect(other.some((line) => line.includes('rolled(at)'))).toBeTrue();
	expect(other.some((line) => line.includes('rolled(middle)'))).toBeTrue();
	const own_ = new Set(lines(b.fragmentShader));
	expect(lines(a.fragmentShader).filter((line) => !own_.has(line)).length).toBeLessThan(5);
	expect(b.vertexShader).toContain('attribute vec4 aAt;');
	expect(b.vertexShader).not.toContain('attribute vec4 paved;');
	expect(Object.keys(b.uniforms)).toEqual(
		expect.arrayContaining(['uField', 'uFieldWide', 'uFieldAt'])
	);
	expect(own.customProgramCacheKey()).not.toBe(whole.customProgramCacheKey());
});

test('from afar the picture says what the corners say near by', () => {
	const own = farGround(stones, field, kindsPicture([new Uint8Array(4)]), new There(['a', 'b']));
	meadow().onGreen(own, GREEN.far);
	const { vertexShader, fragmentShader, uniforms } = compiled(own);
	expect(fragmentShader).toContain('painted(vCity.xz);');
	expect(fragmentShader).toContain('farGreen');
	for (const text of [vertexShader, fragmentShader]) {
		// Neither side of the shader may wait for something the other does not send.
		const sent = [...vertexShader.matchAll(/varying \w+ (v\w+);/g)].map(([, name]) => name);
		const asked = [...text.matchAll(/varying \w+ (v\w+);/g)].map(([, name]) => name);
		expect(asked.filter((name) => !sent.includes(name))).toEqual([]);
	}
	expect(Object.keys(uniforms)).toEqual(
		expect.arrayContaining(['uKinds', 'uThere', 'uTones', 'uPictures'])
	);
	expect(own.customProgramCacheKey()).not.toBe(nearGround(stones, field).customProgramCacheKey());
});

test('a line that is gone from the ground is missed at once', () => {
	const own = nearGround(stones, field);
	const shader = { vertexShader: 'void main() {}', fragmentShader: 'void main() {}', uniforms: {} };
	expect(() => own.onBeforeCompile(shader as never, null as never)).toThrow('any more');
});

test('a tile that is there takes the far ground out of its place, and only there', () => {
	const there = new There(['a', 'b', 'c', 'd', 'e']);
	there.set('e', true);
	there.set('b', true);
	there.set('nowhere', true);
	expect(there.uniform.value.slice(0, 2).map((v) => v.toArray())).toEqual([
		[0, 1, 0, 0],
		[1, 0, 0, 0]
	]);
	there.set('e', false);
	expect(there.uniform.value[1]!.toArray()).toEqual([0, 0, 0, 0]);
});
