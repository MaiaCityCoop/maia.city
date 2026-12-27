// The functions that paint walls, windows, roofs and pavements, one by one. Each is lines of GLSL
// that others may write better; which ones there are is found by reading the parts' own texts.
import type { MeshStandardMaterial } from 'three';
import { COMMON } from '../../engine/facades/glsl/common';
import { FRONT } from '../../engine/facades/glsl/front';
import { ROOF } from '../../engine/facades/glsl/roof';
import { SHOP } from '../../engine/facades/glsl/shop';
import { WALL } from '../../engine/facades/glsl/wall';
import { WINDOW } from '../../engine/facades/glsl/window';
import type { Style } from '../../engine/facades/styles';
import { KINDS, type Kind, kindOf } from '../../engine/ground/kinds';
import { PAVE } from '../../engine/ground/shader/pave';
import { TOOLS } from '../../engine/ground/shader/tools';
import { WATER } from '../../engine/ground/shader/water';
import type { Frame } from '../../engine/part';
import { share } from '../../engine/surface';
import type { Family, Shown } from '../families';
import { cut, glslWrong, graft, put } from '../shader';
import { BUDGET } from '../slot';
import { ask } from './alone';
import { faces, home, plotOf } from './house';
import { groundWith, patch } from './patch';

type Found = { head: string; lines: string[] };
const TEXTS = {
	facades: [COMMON, WINDOW, WALL, SHOP, FRONT, ROOF],
	ground: [TOOLS, PAVE, WATER]
};
const HEADS = /^(?:float|int|bool|void|vec[234]|mat[234]) (\w+)\([^)]*\)(?= \{)/gm;

/** Every function of the texts that keeps the rules a plug has to keep, by part and name. */
function find(): Map<string, Found> {
	const out = new Map<string, Found>();
	for (const [part, texts] of Object.entries(TEXTS))
		for (const text of texts)
			for (const [head, name] of text.matchAll(HEADS)) {
				const glsl = cut(text, head);
				// A head that runs over two lines is still one head; a plug keeps it as it is written.
				if (!glslWrong(glsl, head).length)
					out.set(`${part}-${name!.replace(/_$/, '')}`, { head, lines: glsl.split('\n') });
			}
	return out;
}
const FOUND = find();

const swap = (key: string, lines: readonly string[]) => (material: MeshStandardMaterial) =>
	graft(material, (shader) => {
		const { head } = FOUND.get(key)!;
		shader.fragmentShader = put(shader.fragmentShader, head, lines.join('\n'));
	});

/** The house on which one sees what a function paints. */
const STYLES: [RegExp, Style][] = [
	[/bricks/, 'brick'],
	[/joints|far/i, 'stone']
];
function onHouse(key: string, lines: string[], seed: number): Shown {
	const style = STYLES.find(([like]) => like.test(key))?.[1] ?? 'rich';
	return home({ ...plotOf(style, seed), shops: true }, seed, faces(swap(key, lines)), lines);
}

const GROUNDS: [RegExp, Kind][] = [
	[/water/, 'pond'],
	[/lawn/, 'grass'],
	[/stones|joint/, 'slabs']
];
function onGround(key: string, lines: string[], seed: number): Shown {
	const kind = kindOf(GROUNDS.find(([like]) => like.test(key))?.[1] ?? 'road');
	const row = KINDS[kind]!;
	const material = swap(key, lines)(groundWith(kind, row));
	const shown = patch(kind, row, { way: 64 + (seed % 16) * 4, material });
	const [wet, snow] = [/rain|rings/.test(key) ? 1 : 0, /snow/.test(key) ? 0.7 : 0];
	// Rain and snow are painted only where some fell.
	shown.update = (frame: Frame) => share({ ...frame, air: { ...frame.air, wet, snow } });
	shown.userData = { lines, seed };
	return shown;
}

export const shaders: Family<string[]> = {
	name: 'shaders.function',
	version: 1,
	about: {
		family: 'shaders',
		grown: 'all',
		from: `lines of GLSL, no pictures: the ${FOUND.size} functions of the houses’ and the ground’s one material that a plug may stand in for`,
		lacks:
			'functions of plants, water, people and vehicles are not listed, for their texts are put together in ways of their own; whoever exports a text with whole functions can join TEXTS here'
	},
	says: 'In: one function, line by line, with the same head. Out: a new program for every material that has it: a second of compiling. No uniforms, no loops without an end, nothing but the card in reach.',
	own: Object.fromEntries([...FOUND].map(([key, { lines }]) => [key, lines])),
	limits: { list: 'line', least: 1, most: 200 },
	wrong(lines) {
		const text = lines.join('\n');
		const head = text.slice(0, text.indexOf(' {'));
		const known = [...FOUND.values()].some((f) => f.head === head);
		return known ? glslWrong(text, head) : [`no function here starts with '${head}'`];
	},
	most: { ...BUDGET, calls: 2, triangles: 12_000 },
	cost: (lines, key) => ask(shaders.show!(lines, 1, key)),
	show: (lines, seed, key) => (key.startsWith('ground') ? onGround : onHouse)(key, [...lines], seed)
};
