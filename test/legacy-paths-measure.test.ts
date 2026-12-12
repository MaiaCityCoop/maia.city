// I-386: proves gates/arch/legacy-paths on a throwaway tree: it counts an op alias and a
// production call of a test setter, and not the allowed forms beside them (a test's call, the
// setter's own module, the PGlite boot).
import { expect, test } from 'bun:test';
import { on as planted } from './helpers/measure';
const on = (tree: Record<string, string>) => planted(tree, 'legacy-paths');
const port = [
	'let f: (() => void) | null = null;',
	'/** Tests install a fake. */',
	'export function setThing(x: () => void) {',
	'\tf = x;',
	'}',
	'export const go = () => f?.();',
	''
].join('\n');

test('an empty tree counts nothing', () => {
	expect(on({ 'api/x.ts': 'export const x = 1;\n' }).count).toBe(0);
});

test('an op kept under its old name for one release counts once per line', () => {
	const r = on({
		'api/ops/index.ts':
			'const old = (n: string) => `Old name of ${n}, kept for one release: use ${n}.`;\n'
	});
	expect(r.count).toBe(1);
	expect(r.log).toContain('api/ops/index.ts:1 op alias');
});

test('a production call of a test setter counts; tests, its module and the PGlite boot do not', () => {
	const call = "import { setThing } from './thing';\nsetThing(() => {});\n";
	const r = on({
		'api/thing.ts': `${port}setThing(() => {});\n`,
		'api/caller.ts': call,
		'src/lib/view.ts': call.replace('./thing', '../../api/thing'),
		'api/thing.test.ts': call,
		'test/thing.test.ts': call,
		'api/local.ts': call
	});
	expect(r.count).toBe(2);
	expect(r.log).toContain('api/caller.ts:2 calls the test setter setThing (api/thing.ts)');
	expect(r.log).toContain('src/lib/view.ts:2');
});
