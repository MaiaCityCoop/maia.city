// I-183: architecture as measures. Each of the six measures of I-175's sixth slice finds every shape it
// counts on a throwaway tree (with file and line) and none of the allowed forms, then holds on this
// repository within its rule.
import { describe, expect, test } from 'bun:test';
import { measure, on } from './helpers/measure';

describe('rule 1: a route is a door', () => {
	test('data access in a route is found; handing to an op is not', () => {
		const r = on(
			{
				'api/routes/a.ts': [
					"import { getAdapters } from '../adapters';",
					'const db = getAdapters().db;',
					'await ctx.db.query(`SELECT id FROM intent`);',
					'// SELECT * FROM intent is only a comment',
					"return c.json(await runOp('intent.list', {}, user));"
				].join('\n')
			},
			'route-logic'
		);
		expect(r.count).toBe(4);
		expect(r.log).toContain('api/routes/a.ts:1 a route reaches the adapters');
		expect(r.log).toContain('api/routes/a.ts:2 a route reaches a database handle');
		expect(r.log).toContain('api/routes/a.ts:3 a route reaches SQL');
		expect(r.log).not.toContain('a.ts:4');
		expect(r.log).not.toContain('a.ts:5');
	});
	test('this repository has none', () => expect(measure('route-logic').count).toBe(0));
});

describe('rule 2: the UI never reaches the database', () => {
	test('imports of api, db and a driver are found; $lib and live are not', () => {
		const r = on(
			{
				'src/lib/a.ts': [
					"import { runOp } from '../../api/ops';",
					"import type { Database } from '../../api/adapters';",
					"import { Pool } from 'pg';",
					"const m = await import('@electric-sql/pglite');",
					"import { live } from '$lib/live';",
					"import { page } from '$app/state';"
				].join('\n'),
				'src/routes/b.svelte': "<script>import x from '../../db/seed.sql?raw';</script>"
			},
			'ui-reaches-db'
		);
		expect(r.count).toBe(5);
		for (const line of [1, 2, 3, 4]) expect(r.log).toContain(`src/lib/a.ts:${line} imports`);
		expect(r.log).toContain('src/routes/b.svelte:1 imports db/seed.sql');
	});
	test('api/shared through its index is allowed; its files, and any import inside it, are not', () => {
		const r = on(
			{
				'src/lib/a.ts': [
					"import { COLUMNS } from '../../api/shared';",
					"import { SKILLS } from '../../api/shared/index';",
					"import { waitingReason } from '../../api/shared/waiting';"
				].join('\n'),
				'api/shared/index.ts': "export * from './waiting';",
				'api/shared/waiting.ts': [
					"import type { X } from './skills';",
					"import { config } from '../config';",
					"import * as z from 'zod';"
				].join('\n')
			},
			'ui-reaches-db'
		);
		expect(r.count).toBe(3);
		expect(r.log).toContain('src/lib/a.ts:3 imports api/shared/waiting');
		expect(r.log).toContain('api/shared/waiting.ts:2 imports api/config: api/shared is pure');
		expect(r.log).toContain('api/shared/waiting.ts:3 imports zod: api/shared is pure');
		expect(r.log).not.toContain('a.ts:1');
		expect(r.log).not.toContain('a.ts:2');
		expect(r.log).not.toContain('waiting.ts:1');
	});
	test('this repository has none', () => expect(measure('ui-reaches-db').count).toBe(0));
});

describe('rule 3: a module is used through its index', () => {
	test('reaching into another module is found; its index, its own files and the layers are not', () => {
		const r = on(
			{
				'api/mail/index.ts': "export * from './flows';",
				'api/mail/flows.ts': "import { x } from './templates';",
				'api/ops/a.ts': [
					"import { send } from '../mail';",
					"import { send as s } from '../mail/index';",
					"import { FLOWS } from '../mail/flows';",
					"import type { T } from '../mail/templates';",
					"import { other } from './b';"
				].join('\n'),
				'api/judge.ts': "import { runOp } from './ops/registry';",
				'scripts/c.ts': "const w = await import('../api/mail/webhook');"
			},
			'boundaries'
		);
		expect(r.count).toBe(3);
		expect(r.log).toContain('module: api/ops/a.ts:3 reaches into api/mail/flows');
		expect(r.log).toContain('module: api/ops/a.ts:4 reaches into api/mail/templates');
		expect(r.log).toContain('module: scripts/c.ts:1 reaches into api/mail/webhook');
	});
});

describe('rule 4: no import cycles', () => {
	test('a static cycle is found; a type import and a call-time import are not', () => {
		const r = on(
			{
				'api/a.ts': "import { b } from './b';\nexport const a = 1;",
				'api/b.ts': "import { c } from './c.js';\nexport const b = 1;",
				'api/c.ts': "import { a } from './a';\nexport const c = 1;",
				'api/d.ts': "import type { E } from './e';\nexport const d = 1;",
				'api/e.ts': "import { d } from './d';\nexport type E = 1;",
				'api/f.ts': "export const f = async () => (await import('./g')).g;",
				'api/g.ts': "import { f } from './f';\nexport const g = 1;"
			},
			'import-cycles'
		);
		expect(r.count).toBe(3);
		expect(r.log).toContain(
			'api/a.ts: in an import cycle of 3 files (api/a.ts, api/b.ts, api/c.ts)'
		);
	});
	test('this repository has none', () => {
		const r = measure('import-cycles');
		expect(r.log).toBe('');
		expect(r.count).toBe(0);
	});
});

describe('rule 5: the API imports no higher layer', () => {
	test('api importing src, mods or scripts is found; api importing api is not', () => {
		const r = on(
			{
				'api/ops/a.ts': [
					"import { waiting } from '../../src/lib/waiting';",
					"import { x } from '$lib/content';",
					"import type { B } from '../../mods/maia/hooks/board';",
					"const r = await import('../../scripts/retry');",
					"import { retry } from '../retry';"
				].join('\n')
			},
			'boundaries'
		);
		expect(r.count).toBe(4);
		for (const line of [1, 2, 3, 4]) expect(r.log).toContain(`layer: api/ops/a.ts:${line} imports`);
		expect(r.log).not.toContain('a.ts:5');
	});
});

describe('rules 3 and 5 are one boundaries measure, a rule at 0 (I-374)', () => {
	test('this repository has no module or layer break', () => {
		const r = measure('boundaries');
		expect(r.log).toBe('');
		expect(r.count).toBe(0);
	});
});

describe('rule 7: no function over 80 lines', () => {
	const body = (n: number) =>
		Array.from({ length: n }, (_, i) => `\tconst v${i} = ${i};`).join('\n');
	test('a long function, method or arrow is found; one of 80 lines is not', () => {
		const r = on(
			{
				'delivery/runner.ts': `function worker() {\n${body(79)}\n}`,
				'api/a.ts': [
					`export function long() {\n${body(79)}\n}`,
					`export function ok() {\n${body(78)}\n}`,
					`export const arrow = () => {\n${body(85)}\n};`,
					`export class K {\n\tm() {\n${body(90)}\n\t}\n}`
				].join('\n')
			},
			'long-functions'
		);
		expect(r.count).toBe(4);
		expect(r.log).toContain('delivery/runner.ts:1 a function of 81 lines');
		expect(r.log).toContain('api/a.ts:1 a function of 81 lines');
		expect(r.log).not.toContain('a function of 80 lines');
	});
	test('this repository stays within its ratchet', () =>
		expect(measure('long-functions').count).toBeLessThanOrEqual(3));
});
