// Some measures are written into a shader's text. A dial finds such a number by the words before
// it, so a library can read it as it runs today and turn it, without a line of the part changed.
import type { MeshStandardMaterial } from 'three';
import { graft } from '../shader';

/** A name, and the words that stand right before its number: one place, or several alike. */
export type Dials<K extends string = string> = Record<K, string | readonly string[]>;

const NUMBER = /^-?\d*\.?\d+/;

function places(text: string, before: string): [from: number, to: number][] {
	const out: [number, number][] = [];
	for (let i = text.indexOf(before); i >= 0; i = text.indexOf(before, i + 1)) {
		const from = i + before.length;
		const found = NUMBER.exec(text.slice(from, from + 24));
		if (found) out.push([from, from + found[0].length]);
	}
	return out;
}

/** The one place a dial means. When a part's text has moved on, this says so instead of guessing. */
function placeOf(text: string, before: string): [number, number] {
	const all = places(text, before);
	if (all.length !== 1) throw new Error(`${all.length} numbers stand after '${before}', not one`);
	return all[0]!;
}

const listed = (words: string | readonly string[]) => [words].flat() as string[];

export function readDials<K extends string>(text: string, dials: Dials<K>): Record<K, number> {
	const entries = Object.entries<string | readonly string[]>(dials).map(([name, words]) => {
		const values = listed(words).map((w) => Number(text.slice(...placeOf(text, w))));
		if (new Set(values).size !== 1) throw new Error(`${name} is not the same everywhere`);
		return [name, values[0]!];
	});
	return Object.fromEntries(entries) as Record<K, number>;
}

/** GLSL wants a point in every number that is not a whole one by type. */
const glsl = (v: number) => (Number.isInteger(v) ? v.toFixed(1) : String(+v.toFixed(5)));

export function turnDials<K extends string>(
	text: string,
	dials: Dials<K>,
	to: Record<K, number>
): string {
	let out = text;
	for (const [name, words] of Object.entries<string | readonly string[]>(dials))
		for (const w of listed(words)) {
			const [from, end] = placeOf(out, w);
			out = out.slice(0, from) + glsl(to[name as K]) + out.slice(end);
		}
	return out;
}

/** Puts one text in the place of another in a finished material. */
export const swapped =
	(old: string, text: string) =>
	(material: MeshStandardMaterial): MeshStandardMaterial =>
		graft(material, (shader) => {
			if (!shader.fragmentShader.includes(old)) throw new Error('the text is not in this shader');
			shader.fragmentShader = shader.fragmentShader.replace(old, () => text);
		});
