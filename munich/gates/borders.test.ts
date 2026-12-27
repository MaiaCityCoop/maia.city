// The areas of the engine become modules one by one. Two areas that need each other cannot be taken
// apart, exchanged or closed off, so such pairs may only become fewer: the list is what is left.
import { expect, test } from 'bun:test';
import { Glob } from 'bun';
import { readFileSync } from 'node:fs';
import { join, normalize } from 'node:path';

const ENGINE = new URL('../engine/', import.meta.url).pathname;
const FROM = /\bfrom\s+'(\.[^']+)'|\bimport\(\s*'(\.[^']+)'\s*\)/g;

/** Pairs still to be parted. Strike one out when it is gone; never add one. */
const LEFT = [
	'eisbach + play',
	'eisbach + water',
	'facades + yards',
	'giesing + riverside',
	'ground + isar',
	'guest + move',
	'guest + stadium',
	'guest + wiesn',
	'hacker + rail',
	'isar + riverside',
	'isar + water',
	'lake + meadow',
	'lake + move',
	'lake + play',
	'landmarks + yards',
	'lines + traffic',
	'move + play',
	'move + riverside',
	'move + under',
	'people + sound',
	'people + yards',
	'places + riverside',
	'plants + yards',
	'render + sky',
	'riverside + water',
	'sky + yards',
	'sound + yards',
	'stadium + traffic'
];

type File = { path: string; text: string };

/** Areas that import from each other, as 'a + b'. An area is a folder right under the engine. */
function entangled(files: readonly File[]): string[] {
	const areas = new Set(files.filter(({ path }) => path.includes('/')).map((f) => areaOf(f.path)));
	const needs = new Set<string>();
	for (const { path, text } of files) {
		const own = areaOf(path);
		if (!areas.has(own)) continue;
		for (const [, plain, late] of text.matchAll(FROM)) {
			const other = areaOf(normalize(join(path, '..', (plain ?? late)!)));
			if (other !== own && areas.has(other)) needs.add(`${own} + ${other}`);
		}
	}
	const both = ([a, b]: string[]) => a! < b! && needs.has(`${b} + ${a}`);
	return [...needs].filter((pair) => both(pair.split(' + '))).sort();
}

const areaOf = (path: string) => path.split('/')[0]!;

test('the count sees areas that need each other, and only those', () => {
	const files = [
		{ path: 'lake/index.ts', text: "import { a } from '../boats';\nimport { b } from './shore';" },
		{ path: 'lake/shore.ts', text: "import { Part } from '../part';" },
		{ path: 'boats/row/oar.ts', text: "const c = await import('../../lake/shore');" },
		{ path: 'birds/index.ts', text: "import type { d } from '../lake';" },
		{ path: 'part.ts', text: "import { e } from './lake';" }
	];
	expect(entangled(files)).toEqual(['boats + lake']);
});

const now = entangled(
	[...new Glob('**/*.ts').scanSync(ENGINE)].map((path) => ({
		path,
		text: readFileSync(ENGINE + path, 'utf8')
	}))
);

test('no two more areas come to need each other', () => {
	expect(now.filter((pair) => !LEFT.includes(pair))).toEqual([]);
});

test('a pair that was parted leaves the list, so it stays parted', () => {
	expect(LEFT.filter((pair) => !now.includes(pair))).toEqual([]);
});
