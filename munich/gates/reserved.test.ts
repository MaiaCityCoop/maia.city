// Words the graphics card keeps for itself. A shader that calls something `cast` or `sample` does
// not compile, its material stays invisible, and nothing but a picture shows it: so they are looked
// for in the text of every shader, which takes no graphics card.
import { expect, test } from 'bun:test';
import { Glob } from 'bun';
import { readFileSync } from 'node:fs';

/** From the list of the shading language, version 3.00, those that make tempting names. */
const KEPT = (
	'active asm cast class common enum extern external filter fixed goto half hvec2 hvec3 hvec4 ' +
	'inline input interface long namespace noinline output packed partition patch public ' +
	'resource sample short sizeof static superp template this typedef union unsigned using volatile ' +
	'atomic_uint coherent restrict readonly writeonly smooth subroutine'
).split(' ');
const TYPES = 'float|int|uint|bool|u?vec[234]|ivec[234]|bvec[234]|mat[234]|sampler\\w+';
const NAMED = new RegExp(`\\b(?:${TYPES})\\s+(?:\\w+(?:\\s*=[^;,]*)?,\\s*)*(${KEPT.join('|')})\\b`);

/** Every line of a shader in this text that names something with a kept word. */
export function takes(text: string): string[] {
	const shaders = text.match(/\/\* glsl \*\/ ?`[^`]*`/g) ?? [];
	return shaders.flatMap((shader) => shader.split('\n').filter((line) => NAMED.test(line)));
}

test('a shader that uses a kept word as a name is found', () => {
	expect(takes('const A = /* glsl */ `\n\tvec3 cast = vec3(1.0);\n`;')).toHaveLength(1);
	expect(takes('const A = /* glsl */ `\n\tfloat near = 1.0, half = 2.0;\n`;')).toHaveLength(1);
	expect(takes('const A = /* glsl */ `\n\tfloat casts = halves(input_);\n`;')).toHaveLength(0);
	expect(takes('const cast = () => 1; // float cast')).toHaveLength(0);
});

test('no shader of the city takes a word the graphics card keeps', () => {
	const root = new URL('../engine/', import.meta.url).pathname;
	const found = [...new Glob('**/*.ts').scanSync(root)].flatMap((file) =>
		takes(readFileSync(root + file, 'utf8')).map((line) => `${file}: ${line.trim()}`)
	);
	expect(found).toEqual([]);
});
