// I-385: security measures read code, not text. Proves gates/arch/parse.ts (what an expression
// really names, through globalThis, casts, comma expressions, local and destructured aliases,
// renamed imports and this repository's re-exports), and that G-213's measure
// (gates/arch/dynamic-code.ts) rebuilt on it counts every dodge a line regex let through, while a
// comment, a string or an unrelated member named eval never count.
import { scannerCount } from './helpers/measure';
import { describe, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dir, '..');

/** Runs a script with cwd in a throwaway tree; answers its stdout and stderr. */
const inTree = (files: Record<string, string>, argv: string[]) => {
	const dir = mkdtempSync(join(tmpdir(), 'i385-'));
	try {
		for (const [path, body] of Object.entries(files)) {
			mkdirSync(dirname(join(dir, path)), { recursive: true });
			writeFileSync(join(dir, path), body);
		}
		const r = Bun.spawnSync(['bun', ...argv], { cwd: dir });
		return { out: r.stdout.toString(), log: r.stderr.toString() };
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
};

/** The origins of every `probe(<expr>)` argument in api/x.ts, one line of JSON each. */
const probe = (files: Record<string, string>) => {
	const script = [
		`import { each, origins, parse, ts } from '${join(ROOT, 'gates/arch/parse.ts')}';`,
		`const p = parse('api/x.ts');`,
		`each(p, (n) => {`,
		`  if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === 'probe')`,
		`    console.log(JSON.stringify(origins(p, n.arguments[0]).sort()));`,
		`});`
	].join('\n');
	const r = inTree({ ...files, 'probe.ts': script }, ['probe.ts']);
	if (r.log.trim()) throw new Error(r.log);
	return r.out
		.trim()
		.split('\n')
		.map((l) => JSON.parse(l) as string[]);
};

describe('parse.ts: what an expression names', () => {
	test('globals through the global object, casts and comma expressions', () => {
		const got = probe({
			'api/x.ts': [
				'probe(eval);',
				'probe(globalThis.eval);',
				"probe(window['eval']);",
				'probe((0, self.eval));',
				'probe((process as any).env);',
				"probe(process['env']);",
				'probe(globalThis.globalThis.fetch);'
			].join('\n')
		});
		expect(got).toEqual([
			['eval'],
			['eval'],
			['eval'],
			['eval'],
			['process.env'],
			['process.env'],
			['fetch']
		]);
	});

	test('local and destructured aliases, passed on', () => {
		const got = probe({
			'api/x.ts': [
				'const e = eval;',
				'const f = e;',
				'const { env } = process;',
				'const { env: vars } = globalThis.process;',
				'const g = cond ? fetch : null;',
				'probe(f);',
				'probe(env);',
				'probe(vars.KEY);',
				'probe(g);',
				'function h(eval: unknown) { return eval; }',
				'probe(h);'
			].join('\n')
		});
		expect(got).toEqual([['eval'], ['process.env'], ['process.env.KEY'], ['fetch'], []]);
	});

	test('imports under any name, require(), import() and re-exports', () => {
		const got = probe({
			'api/config.ts': 'export function readEnv(n: string) { return n; }\n',
			'api/again.ts': "export { readEnv as fromEnv } from './config';\n",
			'api/all.ts': "export * from './again';\n",
			'api/x.ts': [
				"import { readEnv as r } from './config';",
				"import * as cfg from './config';",
				"import { fromEnv } from './all';",
				"import vm from 'node:vm';",
				"import { Pool as P } from 'pg';",
				"const m = require('node:vm');",
				'probe(r);',
				'probe(cfg.readEnv);',
				'probe(fromEnv);',
				'probe(vm.runInThisContext);',
				'probe(P);',
				'probe(m);',
				"probe(await import('pg'));"
			].join('\n')
		});
		expect(got).toEqual([
			['api/config#readEnv'],
			['api/config#readEnv'],
			['api/config#readEnv'],
			['vm#runInThisContext'],
			['pg#Pool'],
			['vm#*'],
			['pg#*']
		]);
	});

	test('a .svelte file is read by its script, on its own lines', () => {
		const r = inTree(
			{
				'src/A.svelte':
					'<p>eval(x)</p>\n<script lang="ts">\n\tconst e = globalThis.eval;\n</script>\n',
				'probe.ts': [
					`import { parse, refs } from '${join(ROOT, 'gates/arch/parse.ts')}';`,
					`const p = parse('src/A.svelte');`,
					`for (const r of refs(p)) if (r.origins.length) console.log(p.line(r.node), r.origins.join());`
				].join('\n')
			},
			['probe.ts']
		);
		expect(r.out.trim()).toBe('3 eval');
	});
});

describe('G-213 rebuilt: the dodges a line regex let through are counted', () => {
	const run = (files: Record<string, string>) => {
		const r = inTree(files, [join(ROOT, 'gates/arch/dynamic-code.ts')]);
		return { count: Number(r.out.trim()), log: r.log };
	};

	test('every dodge counts, with its file and line', () => {
		const r = run({
			'api/x.ts': [
				'export const a = (s: string) => globalThis.eval(s);', // 1
				'export const b = (s: string) => (0, eval)(s);', // 2
				'export const c = (s: string) => Function(s)();', // 3
				'const e = eval;', // 4
				'export const d = (s: string) => e(s);', // 5
				"export const f = (s: string) => window['eval'](s);", // 6
				'export const g = (s: string) => (() => 1).constructor(s);', // 7
				"const t = setTimeout; t('tick' + 1, 5);", // 8
				"export const h = () => require('vm');", // 9
				"export { Script } from 'node:vm';", // 10
				'const { Function: F } = globalThis;' // 11
			].join('\n')
		});
		expect(r.log).toContain('api/x.ts:1 eval()');
		expect(r.log).toContain('api/x.ts:2 eval()');
		expect(r.log).toContain('api/x.ts:3 new Function()');
		expect(r.log).toContain('api/x.ts:4 eval()');
		expect(r.log).toContain('api/x.ts:5 eval()');
		expect(r.log).toContain('api/x.ts:6 eval()');
		expect(r.log).toContain('api/x.ts:7 a .constructor() call');
		expect(r.log).toContain('api/x.ts:8 a timer given a string');
		expect(r.log).toContain('api/x.ts:9 node:vm');
		expect(r.log).toContain('api/x.ts:10 node:vm');
		expect(r.count).toBe(10); // line 11 binds F and never uses it: nothing runs
	});

	test('a comment, a string, a type test, a member named eval and a test file do not count', () => {
		const r = run({
			'api/ok.ts': [
				'// globalThis.eval(s) in a comment',
				"export const s = 'eval(x) and new Function(y) in a string';",
				'export const a = (o: { eval: () => 1 }) => o.eval();',
				'export const b = (x: unknown) => x instanceof Function;',
				'export const c = (fn: () => void) => setTimeout(fn, 10);',
				'export type F = Function;'
			].join('\n'),
			'api/ok.test.ts': 'eval("1");\n'
		});
		expect(r.log).toBe('');
		expect(r.count).toBe(0);
	});

	test('this repository has none', () => {
		const r = Bun.spawnSync(['bun', join(ROOT, 'gates/arch/dynamic-code.ts')], { cwd: ROOT });
		expect(r.stderr.toString()).toBe('');
		expect(scannerCount(r)).toBe(0);
	});
});
