// G (I-356) Adding an op module touches no line another branch's module touches. api/ops/index.ts
// was the hottest conflict of a week (I-325: 18 of 157 conflicting replays), because every new
// module added one import and one spread at the end of its two lists. The plain modules are listed
// once in api/ops/modules.ts, one sorted line each, and index.ts collects whatever that file exports:
// two branches that each add a module merge cleanly unless both land between the same two lines.
import { expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const LINE = /^export \{ \w+(?:, \w+)* \} from '\.\/[\w-]+';$/;
const read = (f: string) => readFileSync(f, 'utf8');
const listed = () =>
	read('api/ops/modules.ts')
		.split('\n')
		.filter((l) => l.startsWith('export'));
const path = (l: string) => l.slice(l.indexOf("'"));
const names = (l: string) =>
	l
		.slice(l.indexOf('{') + 1, l.indexOf('}'))
		.split(',')
		.map((n) => n.trim());

test('modules.ts holds only sorted one-line module exports', () => {
	const src = read('api/ops/modules.ts').split('\n');
	const other = src.filter((l) => l && !l.startsWith('//') && !LINE.test(l));
	expect(other, 'lines that are not one module export').toEqual([]);
	const paths = listed().map(path);
	expect(paths, 'sorted by file, each once').toEqual([...new Set(paths)].sort());
	expect(paths.length).toBeGreaterThan(10);
});

test('index.ts collects modules.ts and names none of its modules', () => {
	const index = read('api/ops/index.ts');
	expect(index).toContain("import * as modules from './modules';");
	const named = listed()
		.flatMap(names)
		.filter((n) => new RegExp(`\\b${n}\\b`).test(index));
	expect(named, 'op lists index.ts still names').toEqual([]);
});

test('two branches that each add a module merge cleanly', () => {
	const all = read('api/ops/modules.ts').split('\n');
	const at = all.map((l, i) => (LINE.test(l) ? i : -1)).filter((i) => i >= 0);
	const dir = mkdtempSync(join(tmpdir(), 'ops-modules-'));
	const without = (...drop: number[]) => all.filter((_, i) => !drop.includes(i)).join('\n');
	// Each pair adds two modules not between the same two lines: every line paired with the one two
	// below it, and the first with the last.
	const pairs: [number, number][] = at.slice(0, -2).map((i, k) => [i, at[k + 2]]);
	pairs.push([at[0], at.at(-1)!]);
	const failed: string[] = [];
	for (const [a, b] of pairs) {
		const [base, ours, theirs] = ['base', 'ours', 'theirs'].map((n) => join(dir, n));
		writeFileSync(base, without(a, b));
		writeFileSync(ours, without(b));
		writeFileSync(theirs, without(a));
		const r = spawnSync('git', ['merge-file', '-p', ours, base, theirs], { encoding: 'utf8' });
		if (r.status !== 0 || r.stdout !== all.join('\n')) failed.push(`${all[a]} + ${all[b]}`);
	}
	expect(failed, 'pairs that conflict').toEqual([]);
});
