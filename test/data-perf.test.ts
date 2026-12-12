// I-181: data and performance. The six measures of I-175's fourth slice each find every shape they
// count on a throwaway tree (and none of the allowed forms), then hold on this repository.
import { describe, expect, test } from 'bun:test';
import { mkdirSync } from 'node:fs';
import { measure, on } from './helpers/measure';

describe('rule 10: name the columns', () => {
	test('SELECT * and alias.* from a table are found; * over a named subquery is not', () => {
		const r = on(
			{
				'api/ops/a.ts': [
					"q('SELECT * FROM intent WHERE id = $1');",
					'q(`SELECT m.*, 1 AS n FROM brain_memory m`);',
					'q(`SELECT * FROM (SELECT id, title FROM intent) i`);',
					"q('SELECT count(*) FROM intent');"
				].join('\n')
			},
			'select-star'
		);
		expect(r.count).toBe(2);
		expect(r.log).toContain('api/ops/a.ts:1 selects * from a table');
		expect(r.log).toContain('api/ops/a.ts:2 selects * from a table');
	});
	test('this repository has none', () => expect(measure('select-star').count).toBe(0));
});

describe('rule 11: list ops page', () => {
	const op = (name: string, kind: string, props: Record<string, unknown>) => ({
		name,
		kind,
		input: { type: 'object', properties: props }
	});
	test('a collection query without a limit is found; paged ones, single reads and mutations are not', () => {
		// The tree's own scripts/golden.ts stands in for the code's surface() (I-332).
		const ops = [
			op('thing.list', 'query', {}),
			op('thing.library', 'query', { limit: { type: 'integer' } }),
			op('thing.get', 'query', {}),
			op('thing.list_clear', 'mutation', {}),
			op('intent.queue', 'query', {})
		];
		const r = on(
			{
				'scripts/golden.ts': `export const surface = async () => (${JSON.stringify({ ops, routes: [] })});\n`
			},
			'unpaged-lists'
		);
		expect(r.count).toBe(1);
		expect(r.log).toContain('thing.list returns a collection without a limit');
	});
	test('this repository stays within its ratchet', () =>
		expect(measure('unpaged-lists').count).toBeLessThanOrEqual(12));
});

describe('rule 9: no query per item', () => {
	test('an awaited query inside a loop or a map callback is found once per loop', () => {
		const r = on(
			{
				'api/ops/a.ts': [
					'export async function f(ctx: any, ids: string[]) {',
					'\tfor (const id of ids) {',
					"\t\tawait ctx.db.query('UPDATE x SET y = 1 WHERE id = $1', [id]);",
					"\t\tawait ctx.db.query('UPDATE z SET y = 1 WHERE id = $1', [id]);",
					'\t}',
					"\tawait ctx.db.query('UPDATE x SET y = 1 WHERE id = ANY($1)', [ids]);",
					'\tconst rows = ids.map((id) => id.trim());',
					'}'
				].join('\n')
			},
			'queries-in-loops'
		);
		expect(r.count).toBe(1);
		expect(r.log).toContain('api/ops/a.ts:3 queries once per item of the loop at line 2');
	});
	test('this repository has none (locked at 0 by I-244)', () =>
		expect(measure('queries-in-loops').count).toBe(0));
});

describe('rule 12: several writes, one transaction', () => {
	test('a mutation writing twice outside tx is found; one inside tx and a single write are not', () => {
		const r = on(
			{
				'api/ops/a.ts': [
					'export const ops = [',
					"\tdefineOp({ name: 'a.two', kind: 'mutation', run: async (ctx) => {",
					"\t\tawait ctx.db.query('INSERT INTO x VALUES (1)');",
					'\t\tawait ctx.db.query(`UPDATE y SET z = 1`);',
					'\t} }),',
					"\tdefineOp({ name: 'a.tx', kind: 'mutation', run: async (ctx) =>",
					"\t\ttx(ctx, async (q) => { await q('INSERT INTO x VALUES (1)'); await q('DELETE FROM y'); }) }),",
					"\tdefineOp({ name: 'a.one', kind: 'mutation', run: async (ctx) => {",
					"\t\tawait ctx.db.query('INSERT INTO x VALUES (1)');",
					'\t} }),',
					"\tdefineOp({ name: 'a.read', kind: 'query', run: async (ctx) => ctx.db.query('SELECT 1') })",
					'];'
				].join('\n')
			},
			'writes-outside-tx'
		);
		expect(r.count).toBe(1);
		expect(r.log).toContain('a.two writes 2 times outside a transaction');
	});
	test('this repository has none (locked at 0 by I-244)', () =>
		expect(measure('writes-outside-tx').count).toBe(0));
});

describe('rule 13: no unbounded fan-out', () => {
	test('Promise.all over map(async) is found; a fixed pair is not', () => {
		const r = on(
			{
				'api/a.ts':
					'await Promise.all(rows.map(async (r) => save(r)));\nawait Promise.all([one(), two()]);\n'
			},
			'unbounded-concurrency'
		);
		expect(r.count).toBe(1);
		expect(r.log).toContain('api/a.ts:1 starts one promise per item');
	});
	test('this repository has none', () => expect(measure('unbounded-concurrency').count).toBe(0));
});

describe('rule 15: no blocking disk call while serving', () => {
	test('a sync fs call in a handler is found; local entry points are not', () => {
		const r = on(
			{
				'api/ops/a.ts': "const t = readFileSync('x', 'utf8');\n",
				'api/dev.ts': "mkdirSync('.pglite', { recursive: true });\n",
				'api/ops/b.ts': 'const ok = isValidSync(x);\n'
			},
			'sync-fs-in-api'
		);
		expect(r.count).toBe(1);
		expect(r.log).toContain('api/ops/a.ts:1 blocks on the disk while serving');
	});
	test('this repository has none', () => expect(measure('sync-fs-in-api').count).toBe(0));
});
