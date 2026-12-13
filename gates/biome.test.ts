// I-315. One formatter and linter for the complete tree.
import { expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { tracked } from './arch/lib';

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));

const CONFIG = 'biome.jsonc';
const config = () => Bun.JSONC.parse(readFileSync(CONFIG, 'utf8')) as Record<string, any>;

test('biome.jsonc holds the house style', () => {
	expect(existsSync(CONFIG), `${CONFIG} is missing`).toBe(true);
	const c = config();
	expect(c.formatter?.indentStyle).toBe('tab');
	expect(c.formatter?.lineWidth).toBe(100);
	expect(c.javascript?.formatter?.quoteStyle).toBe('single');
	expect(c.javascript?.formatter?.trailingCommas).toBe('none');
	expect(c.linter?.rules?.preset).toBe('recommended');
});
test('Biome alone is pinned and runs lint and format', () => {
	expect(pkg.devDependencies?.['@biomejs/biome']).toMatch(/^\d+\.\d+\.\d+$/);
	expect(pkg.scripts.lint).toBe('biome ci .');
	expect(pkg.scripts.format).toBe('biome format --write .');
	expect(readFileSync('bun.lock', 'utf8')).not.toContain('"prettier');
	expect(JSON.stringify(pkg)).not.toContain('prettier');
	expect(tracked().filter((p) => p.startsWith('.prettier'))).toEqual([]);
});

test('every tracked TypeScript and Svelte file is checked for formatting', () => {
	const files = tracked().filter((path) => /\.(ts|svelte)$/.test(path));
	const r = spawnSync('node_modules/.bin/biome', ['format', '--colors=off', ...files], {
		encoding: 'utf8'
	});
	expect(r.status, r.stderr?.slice(-4000)).toBe(0);
	expect(r.stdout + r.stderr).toContain(`Checked ${files.length} files`);
});

test('new TypeScript and Svelte paths format script and markup without registration', () => {
	const format = (path: string, input: string) => {
		const r = spawnSync('node_modules/.bin/biome', ['format', '--stdin-file-path=' + path], {
			encoding: 'utf8',
			input
		});
		expect(r.status, r.stderr).toBe(0);
		return r.stdout;
	};
	expect(format('api/new.ts', 'export const count:number=3;')).toBe(
		'export const count: number = 3;\n'
	);
	expect(
		format(
			'src/lib/NewView.svelte',
			'<script lang="ts">let count:number=3;</script><h2>{count}</h2>'
		)
	).toBe('<script lang="ts">\n\tlet count: number = 3;\n</script>\n<h2>{count}</h2>\n');
});

test('every rule switched off says why, in a comment on its line or the line above', () => {
	const lines = readFileSync(CONFIG, 'utf8').split('\n');
	const off = /"(\w+)":\s*(?:"off"|\{\s*"level":\s*"off")/;
	const said = (l: string | undefined) => /\/\/\s*\S/.test(l ?? '');
	const unexplained = lines
		.map((l, i) => ({ l, i }))
		.filter(({ l, i }) => off.test(l) && !said(l) && !said(lines[i - 1]))
		.map(({ l }) => l.trim());
	expect(unexplained).toEqual([]);
});

test('biome ci passes on the tree', () => {
	const bin = 'node_modules/.bin/biome';
	expect(existsSync(bin), 'Biome is not installed').toBe(true);
	const r = spawnSync(bin, ['ci', '.', '--colors=off'], { encoding: 'utf8' });
	expect(r.status, `${r.stdout}\n${r.stderr}`.slice(-4000)).toBe(0);
});
