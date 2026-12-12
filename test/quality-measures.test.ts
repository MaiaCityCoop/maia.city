// I-185: the code-quality measures of I-175's eighth slice see what they claim to see. Each measure
// is run on a throwaway tree holding one violation per shape it counts (it must find every one, with
// file and line) and the safe forms next to them (it must find none of those), then on this repository.
import { beforeAll, describe, expect, test } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deprecatedApis } from '../gates/arch/deprecated-apis';
import { floatingPromises } from '../gates/arch/floating-promises';
import { scanTypes } from '../gates/arch/typed';
import { measure, on } from './helpers/measure';

const lines = (...l: string[]) => l.join('\n');
/** A tree's own scripts/golden.ts, whose surface() answers these ops (I-332). */
const surfaceOf = (ops: object[]) =>
	`export const surface = async () => (${JSON.stringify({ ops, routes: [] })});\n`;
/** Fixture lines with a ~ inside each directive, so this file does not hold the directives itself. */
const unmask = (...l: string[]) => lines(...l).replaceAll('~', '');

describe('rules 40, 41, 44, 45: shipped code is typed, finished and real', () => {
	test('any, double casts, ts-ignore, placeholders and test data are found; their safe forms are not', () => {
		const r = on(
			{
				'api/a.ts': lines(
					'export const f = (x: any) => x;',
					'export const g = (x: unknown) => x as unknown as number;',
					'export const h = (x: string) => (x as any) as number;',
					'export const ok = (x: unknown) => x as number;',
					'// TODO: finish this',
					'export const todos = [] as string[]; // a todo is our entity'
				),
				'src/lib/B.svelte': lines(
					'<script lang="ts">',
					'	let v: any = 1;',
					'</script>',
					'<p>any text here as unknown as words</p>'
				),
				'scripts/c.ts': lines('// @ts-ignore', 'throw new Error("Not implemented");'),
				'gates/d.test.ts': lines('// @ts-nocheck', 'const x: any = 1;'),
				'api/fixtures.ts': 'export const rows = [];',
				'api/e.ts': "import { x } from '../test/helpers/brain';",
				'api/gates/rule.ts': 'export const r = 1;',
				'api/f.ts': "import { r } from './gates/rule';",
				'mods/m/hooks/register.tsx': 'type Api = any;',
				'scripts/fixtures.ts': "import { s } from '../test/brain/recall-set';"
			},
			'shipped-code'
		);
		expect(r.log).toContain('api/a.ts:1 uses the any type');
		expect(r.log).toContain('api/a.ts:2 casts through unknown');
		expect(r.log).toContain('api/a.ts:3 casts through unknown');
		expect(r.log).toContain('api/a.ts:5 holds a placeholder');
		expect(r.log).toContain('src/lib/B.svelte:2 uses the any type');
		expect(r.log).toContain('scripts/c.ts:1 switches the type checker off');
		expect(r.log).toContain('scripts/c.ts:2 holds a placeholder');
		expect(r.log).toContain('gates/d.test.ts:1 switches the type checker off');
		expect(r.log).toContain('api/fixtures.ts:1 is test data in shipped code');
		expect(r.log).toContain('api/e.ts:1 imports ../test/helpers/brain from the tests');
		expect(r.log).not.toContain('api/f.ts');
		expect(r.log).not.toContain('mods/');
		expect(r.log).not.toContain('scripts/fixtures.ts');
		expect(r.log).not.toContain('gates/d.test.ts:2');
		expect(r.count).toBe(10);
	});
	test('this repository has none', () => expect(measure('shipped-code').count).toBe(0));
});

describe('rules 42, 43: every suppression and skip says why', () => {
	test('foreign linter comments, bare ignores, unexplained skips and .only are found', () => {
		const r = on(
			{
				'test/a.test.ts': unmask(
					'// eslint~-disable-next-line @typescript-eslint/no-explicit-any',
					'const x = 1; // eslint~-disable-line',
					'// @ts~-expect-error',
					'const y: number = "s";',
					'// @ts~-expect-error the fake has no id on purpose',
					'const z: number = "s";',
					'test~.skip("waits", () => {});',
					'// I-12: needs AWS',
					'test~.skipIf(true)("aws", () => {});',
					'test~.only("one", () => {});',
					'// the comment says: eslint~-disable is dead here'
				),
				'src/lib/C.svelte': unmask(
					'<!-- prettier~-ignore -->',
					'<p>a</p>',
					'<!-- keeps the inline spaces of the message -->',
					'<!-- prettier~-ignore -->',
					'<p>b</p>'
				),
				'gates/g.test.ts': unmask('/* eslint~-disable @typescript-eslint/no-explicit-any */')
			},
			'suppressions'
		);
		expect(r.log).toContain('test/a.test.ts:1 suppresses a linter we do not run');
		expect(r.log).toContain('test/a.test.ts:2 suppresses a linter we do not run');
		expect(r.log).toContain('test/a.test.ts:3 has @ts-expect-error without its reason');
		expect(r.log).toContain('test/a.test.ts:7 skips a test without the intent');
		expect(r.log).toContain('test/a.test.ts:10 runs only this test');
		expect(r.log).toContain('src/lib/C.svelte:1 has prettier-ignore without its reason');
		expect(r.log).toContain('gates/g.test.ts:1 suppresses a linter we do not run');
		expect(r.log).not.toContain(':5 ');
		expect(r.log).not.toContain(':9 ');
		expect(r.log).not.toContain(':11 ');
		expect(r.log).not.toContain('C.svelte:4');
		expect(r.count).toBe(7);
	});
	test('this repository has none', () => expect(measure('suppressions').count).toBe(0));
});

describe('rules 47, 49: modules are named and placed predictably', () => {
	test('default exports, odd names and stray tests are found; only the platform entry is spared', () => {
		const r = on(
			{
				'api/app.ts': 'const app = 1;\nexport default app;',
				'api/index.ts': 'export default 2;',
				'api/fn.ts': 'export default 1;',
				'api/myHelper.ts': 'export const a = 1;',
				'api/ops/x.test.ts': 'test("x", () => {});',
				'src/lib/card.svelte': '<p>card</p>',
				'src/lib/Card.svelte': '<script>export default {}</script>',
				'src/routes/+page.svelte': '<p></p>',
				'src/routes/+layout.ts': 'export const ssr = false;',
				'src/lib/intents.svelte.ts': 'export const a = 1;',
				'mods/maia/hooks/register.test.tsx': 'test("m", () => {});',
				'e2e/board.spec.ts': 'test("b", () => {});'
			},
			'module-names'
		);
		expect(r.log).toContain('api/app.ts:2 has a default export');
		expect(r.log).toContain('api/index.ts:1 has a default export');
		expect(r.log).toContain('api/myHelper.ts:1 is not named in kebab-case');
		expect(r.log).toContain('api/ops/x.test.ts:1 is a test where nothing runs it');
		expect(r.log).toContain('src/lib/card.svelte:1 is not named like a component');
		expect(r.log).not.toContain('api/fn.ts');
		expect(r.log).not.toContain('Card.svelte');
		expect(r.log).not.toContain('src/routes');
		expect(r.log).not.toContain('register.test.tsx');
		expect(r.log).not.toContain('board.spec.ts');
		expect(r.count).toBe(5);
	});
	test('this repository has none', () => expect(measure('module-names').count).toBe(0));
});

const scriptsProject = {
	'scripts/tsconfig.json': JSON.stringify({ compilerOptions: { lib: ['ES2022'] } }),
	'scripts/a.ts': 'export {};'
};

describe('rule 25: no floating promise', () => {
	test('an unhandled promise statement is found; awaited, voided and handled ones are not', () => {
		const r = on(
			{
				...scriptsProject,
				'api/tsconfig.json': JSON.stringify({
					compilerOptions: { strict: true, target: 'ES2022', module: 'ESNext', lib: ['ES2022'] },
					include: ['./**/*.ts']
				}),
				'api/a.ts': [
					'const go = async () => 1;',
					'export async function f() {',
					'\tgo();',
					'\tawait go();',
					'\tvoid go();',
					'\tgo().catch(() => 0);',
					'\tgo().then(() => 1, () => 0);',
					'\tgo().then(() => 1);',
					'}'
				].join('\n')
			},
			'floating-promises'
		);
		expect(r.count).toBe(2);
		expect(r.log).toContain('api/a.ts:3 leaves a promise floating');
		expect(r.log).toContain('api/a.ts:8 leaves a promise floating');
	});
});

describe('rule 46: no deprecated API', () => {
	test('a call of a @deprecated signature or symbol is found once per line', () => {
		const r = on(
			{
				...scriptsProject,
				'api/tsconfig.json': JSON.stringify({
					compilerOptions: { strict: true, module: 'esnext', target: 'es2022', noEmit: true },
					include: ['./**/*.ts']
				}),
				'api/lib.ts': lines(
					'/** @deprecated use next() */',
					'export const old = () => 1;',
					'export const next = () => 2;',
					'export class C {',
					'	/** @deprecated use run() */',
					'	go() {}',
					'	run() {}',
					'}'
				),
				'api/use.ts': lines(
					"import { old, next, C } from './lib';",
					'export const a = old();',
					'export const b = next();',
					'new C().go();',
					'new C().run();'
				)
			},
			'deprecated-apis'
		);
		expect(r.log).toContain('api/use.ts:2 uses');
		expect(r.log).toContain('api/use.ts:4 uses');
		expect(r.log).toContain('marked @deprecated');
		expect(r.log).not.toContain('api/use.ts:3');
		expect(r.log).not.toContain('api/use.ts:5');
		expect(r.count).toBe(2);
	});
});

const rules = { deprecatedApis, floatingPromises };
describe('typed repository checks', () => {
	let counts: Record<keyof typeof rules, number>;
	beforeAll(() => {
		counts = scanTypes(rules, join(import.meta.dir, '..'));
	}, 60_000);
	test('rule 25: no floating promise', () => expect(counts.floatingPromises).toBe(0));
	test('rule 46: no deprecated API', () => expect(counts.deprecatedApis).toBe(0));
});

test('shared type checks attribute each violation and reread the same checkout', () => {
	const dir = mkdtempSync(join(tmpdir(), 'maia-typed-'));
	try {
		mkdirSync(join(dir, 'api'));
		mkdirSync(join(dir, 'scripts'));
		for (const [file, text] of Object.entries(scriptsProject)) writeFileSync(join(dir, file), text);
		const config = join(dir, 'api/tsconfig.json');
		writeFileSync(config, JSON.stringify({ compilerOptions: { lib: ['ES2022'] } }));
		const source = join(dir, 'api/a.ts');
		writeFileSync(source, '/** @deprecated */\nfunction old() {}\nold();');
		expect(scanTypes(rules, dir)).toEqual({ deprecatedApis: 1, floatingPromises: 0 });
		writeFileSync(source, 'Promise.resolve(1);\nPromise.resolve(2);');
		expect(scanTypes(rules, dir)).toEqual({ deprecatedApis: 0, floatingPromises: 2 });
		writeFileSync(config, '{}x');
		expect(() => scanTypes(rules, dir)).toThrow();
		writeFileSync(config, scriptsProject['scripts/tsconfig.json']);
		rmSync(join(dir, 'scripts/tsconfig.json'));
		expect(() => scanTypes(rules, dir)).toThrow();
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

describe('rule 50: every op is run by a test', () => {
	test('an op no test names is found; one named in quotes is not', () => {
		const r = on(
			{
				'scripts/golden.ts': surfaceOf(['a.run', 'b.run', 'c.run'].map((name) => ({ name }))),
				'test/x.test.ts': "await run('a.run', {});",
				'gates/y.test.ts': 'await run("b.run", {});',
				'gates/arch/z.ts': "const ignored = 'c.run';"
			},
			'untested-ops'
		);
		expect(r.log).toContain('c.run is run by no test');
		expect(r.count).toBe(1);
	});
	test('this repository has none', () => expect(measure('untested-ops').count).toBe(0));
});
