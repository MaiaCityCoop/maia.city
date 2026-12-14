// G-354 is the one check of the API's one door, one row helper and one date shape. Each thing it
// counts is planted here alone, so none of them can go blind behind the others.
import { expect, test } from 'bun:test';
import { on } from './helpers/measure';

const count = (files: Record<string, string>) => on(files, 'api-context-copies').count;

test.each([
	['a context built elsewhere', 'const ctx = contextFor(user);'],
	['a principal written by hand', "const system: User = { id: 'system' };"],
	['a port kept in the module', 'let installed: Forge | null = null;'],
	[
		'a 404 written by hand',
		"const [row] = await ctx.db.query('SELECT id FROM x');\nif (!row) throw new OpError(404, 'gone');"
	],
	['a date converted by hand', 'const at = v instanceof Date ? v.toISOString() : v;']
])('%s is counted', (_, code) => {
	expect(count({ 'api/ops/x.ts': code })).toBe(1);
});

test('an optional Forge method is counted, the allowed forms are not', () => {
	expect(count({ 'api/forge.ts': 'export type Forge = {\n\tmerge?: () => void;\n};\n' })).toBe(1);
	expect(
		count({
			'api/forge.ts': 'export type Forge = {\n\tmerge: () => void;\n};\n',
			'api/ops/index.ts': 'const ctx = contextFor(user);',
			'api/ops/x.ts': "const row = await one(ctx.db.query('SELECT id FROM x'));"
		})
	).toBe(0);
});
