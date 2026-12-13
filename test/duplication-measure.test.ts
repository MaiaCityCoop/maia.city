// I-375: G-38's measure (gates/arch/duplication.ts) proved on a throwaway tree. It counts an
// 8-line block written twice, in two files or in one, names the copy on stderr, and leaves a
// block that occurs once, short repeats and code outside api/, src/, delivery/ and scripts/ alone.
import { expect, test } from 'bun:test';
import { on as plant } from './helpers/measure';

const block = (name: string) =>
	Array.from({ length: 8 }, (_, i) => `\tconst ${name}${i} = compute(${i}, 'shared');`).join('\n');
const on = (files: Record<string, string>) => plant(files, 'duplication');

test('one block in two files counts the copy once and names it', () => {
	const r = on({
		'api/a.ts': `export function a() {\n${block('v')}\n}\n`,
		'src/lib/b.ts': `export function b() {\n${block('v')}\n}\n`
	});
	expect(r.count).toBe(8);
	expect(r.log).toMatch(/copies (api\/a\.ts|src\/lib\/b\.ts):2/);
});

test('a block repeated in one file counts', () => {
	const r = on({
		'scripts/c.ts': `function c() {\n${block('v')}\n}\nfunction d() {\n${block('v')}\n}\n`
	});
	expect(r.count).toBe(8);
});

test('distinct blocks, 7-line repeats and files outside the scanned folders count 0', () => {
	const seven = block('w').split('\n').slice(0, 7).join('\n');
	const r = on({
		'api/a.ts': `${block('x')}\n${seven}\n`,
		'api/b.ts': `${block('y')}\n${seven}\n`,
		'test/t.ts': block('x'),
		'gates/g.ts': block('x')
	});
	expect(r.count).toBe(0);
	expect(r.log).toBe('');
});

test('the trusted runner shares the same duplication limit as the API', () => {
	const r = on({ 'api/a.ts': block('k'), 'delivery/b.ts': block('k') });
	expect(r.count).toBe(8);
	expect(r.log).toContain('delivery/b.ts');
});
