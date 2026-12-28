// A surface is often changed in layers: cloth, then the light that falls through leaves on it. What
// the gathering writes into it comes after the last of them, or a layer that looks for the shader's
// beginning finds the gathering's own, and guests under the chestnuts are not drawn at all.
import { expect, test } from 'bun:test';
import { MeshStandardMaterial, ShaderLib, type WebGLProgramParametersWithUniforms } from 'three';
import { also } from '../engine/lake/seehaus/skins';
import { dappled } from '../engine/lake/seehaus/dapple';
import { garagePaint } from '../engine/move/paint';
import { REAR_HEAD, Rear } from '../engine/move/rear';
import { installFiner } from '../engine/render/gather/finer';
import { Movers } from '../engine/render/gather/movers';
import { installSunlight } from '../engine/render/sunlight';
import { weathered } from '../engine/surface';
import { Cards } from '../engine/traffic/look/material';

installSunlight();
installFiner();

const compiled = (m: MeshStandardMaterial): WebGLProgramParametersWithUniforms => {
	const { vertexShader, fragmentShader } = ShaderLib.standard;
	const shader = { uniforms: {}, vertexShader, fragmentShader };
	m.onBeforeCompile(shader as never, null as never);
	return shader as never;
};
const times = (text: string, piece: string) => text.split(piece).length - 1;

test('light through leaves falls on whoever is drawn with a past of their own', () => {
	const cloth = new MeshStandardMaterial();
	new Movers().drawnBy(cloth, 'mover = 16;');
	const { fragmentShader, vertexShader } = compiled(dappled(weathered(cloth, {} as never)));
	// Said before it is used, and the gathering's own end is the last word.
	const [said, used, end] = ['varying float vGaps;', 'vGaps > 0.01', 'drawnAsEver(); int mover'];
	expect(fragmentShader.indexOf(said)).toBeGreaterThan(0);
	expect(fragmentShader.indexOf(said)).toBeLessThan(fragmentShader.indexOf(used));
	expect(fragmentShader.indexOf(end)).toBeGreaterThan(fragmentShader.indexOf(used));
	for (const text of [fragmentShader, vertexShader]) expect(times(text, end)).toBe(1);
	expect(times(fragmentShader, '#define texture finerLook')).toBe(1);
});

test('three layers are all there, in the order they were put on', () => {
	const m = new MeshStandardMaterial();
	new Movers().drawnBy(m, '');
	for (const name of ['one', 'two', 'three'])
		also(m, name, (shader) => {
			shader.fragmentShader = shader.fragmentShader.replace(
				'void main() {',
				`// ${name}\nvoid main() {`
			);
		});
	const { fragmentShader } = compiled(m);
	const spots = ['// one', '// two', '// three', 'drawnAsEver()'].map((it) =>
		fragmentShader.indexOf(it)
	);
	expect(spots).toEqual([...spots].sort((a, b) => a - b));
	expect(spots[0]).toBeGreaterThan(0);
	expect(times(fragmentShader, 'int mover')).toBe(1);
});

test('a layer that fails does not leave the next surface without its past', () => {
	const m = new MeshStandardMaterial();
	new Movers().drawnBy(m, '');
	let broken = true;
	also(m, 'breaks once', () => {
		if (broken) throw new Error('broken');
	});
	expect(() => compiled(m)).toThrow('broken');
	broken = false;
	expect(times(compiled(m).fragmentShader, 'int mover')).toBe(1);
});

test('the paint of what one drives is changed first, and gets its past last', () => {
	const { material } = garagePaint(new Cards(2), new Rear());
	new Movers().drawnBy(material, '');
	const { fragmentShader } = compiled(material);
	const end = 'drawnAsEver(); int mover';
	expect(times(fragmentShader, end)).toBe(1);
	expect(times(fragmentShader, '#define texture finerLook')).toBe(1);
	// The mirror is said before anybody looks into it, or the car one sits in is not drawn at all.
	const said = fragmentShader.indexOf(REAR_HEAD);
	expect(said).toBeGreaterThan(0);
	expect(said).toBeLessThan(fragmentShader.indexOf('float under = mix('));
});
