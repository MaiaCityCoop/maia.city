// I-483: the security measures read the code, so a new name, another spelling, a line break or a
// comment does not get past them. Each measure is run on a throwaway tree holding the dodges a line
// regex let through (each must be found, with its file and line), the forms the rule allows beside
// them (none may be found), and then on this repository (still 0).
import { describe, expect, test } from 'bun:test';
import { measure, on } from './helpers/measure';

/** Runs a measure on one file and answers the lines it found, sorted. */
const lines = (path: string, code: string[], name: string) => {
	const r = on({ [path]: code.join('\n') }, name);
	const at = [...r.log.matchAll(new RegExp(`${path.replaceAll('.', '\\.')}:(\\d+)`, 'g'))].map(
		(m) => Number(m[1])
	);
	return { count: r.count, at: [...new Set(at)].sort((a, b) => a - b), log: r.log };
};

describe('G-209 SQL: values never enter SQL as text', () => {
	test('dodges are found', () => {
		const r = lines(
			'api/ops/x.ts',
			[
				'const COLUMNS = `id`;',
				'export const f = (db: any, id: string) => {',
				'  db.query(`select id from intent where id = ${id}`);', // 3 lowercase statement
				'  const { query: run } = db;',
				'  run(`id = ${id}`);', // 5 renamed query
				'  db.query(',
				'    /* a long comment that pushes the call well past forty characters */',
				'    `id = ${id}`', // 8 comment between call and template
				'  );',
				'  db.query(`SELECT ${COLUMNS + id} FROM intent`);', // 10 constant-led value
				"  db.query('SELECT id FROM intent WHERE id = ' + id);", // 11 concatenation
				'  const where = `id = ${id}`;', // 12 template handed over by name
				'  db.query(where);',
				"  db['query'](`id = ${id}`);", // 14 bracket access
				'};',
				'export const RUN = (db: any, id: string) => db.query(`id = ${id}`);' // 16 caps name, not a builder
			],
			'sql-interpolation'
		);
		expect(r.at).toEqual([3, 5, 8, 10, 11, 12, 14, 16]);
		expect(r.log).toContain('$n parameter');
	});
	test('allowed forms are not', () => {
		const r = lines(
			'api/ops/x.ts',
			[
				'const COLUMNS = `id, title`;',
				'const LIST: Record<string, string> = { a: `x` };',
				'const NEWEST = (c: string) => `max(${c})`;',
				'export const f = (db: any, id: string, kind: string, name: string) => {',
				'  db.query(`SELECT ${COLUMNS} FROM intent WHERE ${LIST[kind]} AND id = $1`, [id]);',
				"  db.query(`SELECT ${NEWEST('g.id')} FROM g`);",
				"  db.query('SELECT 1 FROM t' + (id ? ' FOR UPDATE' : ''));",
				'  const ROW = (c: string) => `(select x from t where t.id = ${c})`;',
				"  db.query(`SELECT ${ROW('i.id')}`);",
				"  db.query('SELECT id FROM intent WHERE id = $1', [id]);",
				'  const hello = `hello ${name}`;',
				'  // db.query(`SELECT ${id}`)',
				"  const s = 'db.query(`SELECT ${id}`)';",
				'  return [hello, s];',
				'};'
			],
			'sql-interpolation'
		);
		expect(r.log).toBe('');
		expect(r.count).toBe(0);
	});
	test('a template is counted once, however many ways it reaches a query', () => {
		const r = lines(
			'api/ops/x.ts',
			[
				'export const f = (db: any, id: string) => {',
				'  const w = `SELECT * FROM t WHERE id = ${id}`;',
				'  db.query(w);',
				'  return db.query(w);',
				'};'
			],
			'sql-interpolation'
		);
		expect(r.count).toBe(1);
	});
	test('this repository has none', () => expect(measure('sql-interpolation').count).toBe(0));
});

describe('G-215 input: outside data is checked by a schema', () => {
	test('dodges are found', () => {
		const r = lines(
			'api/x.ts',
			[
				'type Foo = { a: string };',
				'export const f = async (c: any, raw: string, req: any) => {',
				'  const a = JSON.parse(',
				'    raw',
				'  ) as Foo;', // 3 cast across lines
				'  const b = <Foo>JSON.parse(raw);', // 6 angle-bracket cast
				'  const { parse } = JSON;',
				'  const d = parse(raw) as Foo;', // 8 renamed parse
				'  const r = c.req;',
				'  const e = await r.json();', // 10 renamed request
				"  const g = await c.req['json']();", // 11 bracket access
				'  const h = await req',
				'    .json();', // 12 line break
				'  return [a, b, d, e, g, h];',
				'};'
			],
			'unchecked-input'
		);
		expect(r.at).toEqual([3, 6, 8, 10, 11, 12]);
	});
	test('allowed forms are not', () => {
		const r = lines(
			'api/x.ts',
			[
				'declare const runOp: any, schema: any;',
				'export const f = async (c: any, raw: string, req: any) => {',
				'  const a = JSON.parse(raw) as unknown;',
				'  const b = schema.safeParse(JSON.parse(raw));',
				"  const d = await runOp('x', await c.req.json().catch(() => ({})));",
				'  const e = schema.safeParse(await req.json().catch(() => null));',
				'  // JSON.parse(raw) as Foo',
				"  const s = 'req.json()';",
				'  return [a, b, d, e, s];',
				'};'
			],
			'unchecked-input'
		);
		expect(r.log).toBe('');
		expect(r.count).toBe(0);
	});
	test('this repository has none', () => expect(measure('unchecked-input').count).toBe(0));
});

describe('G-212 output: no unsanitized HTML reaches the page', () => {
	test('dodges are found', () => {
		const r = lines(
			'src/lib/x.ts',
			[
				'export const f = (el: HTMLElement, x: string) => {',
				"  el['innerHTML'] = x;", // 2 bracket access
				'  el.innerHTML += x;', // 3 compound assignment
				'  Object.assign(el, { outerHTML: x });', // 4 key in an object
				"  el.insertAdjacentHTML.call(el, 'beforeend', x);", // 5 called through .call
				'  const w = document.write.bind(document);', // 6 renamed
				"  document['writeln'](x);", // 7 bracket access
				'  el',
				'    .innerHTML = x;', // 8 line break
				'  return w;',
				'};'
			],
			'unsafe-html'
		);
		expect(r.at).toEqual([2, 3, 4, 5, 6, 7, 8]);
	});
	test('{@html} with a space is found in a component', () => {
		const r = lines(
			'src/lib/X.svelte',
			['<script>let x = $props();</script>', '{ @html x}'],
			'unsafe-html'
		);
		expect(r.at).toEqual([2]);
	});
	test('allowed forms are not', () => {
		const r = lines(
			'src/lib/x.ts',
			[
				'export const f = (el: HTMLElement, x: string) => {',
				'  el.textContent = x;',
				'  const h = el.innerHTML;',
				'  // el.innerHTML = x',
				"  const s = 'el.innerHTML = x';",
				'  return [h, s];',
				'};'
			],
			'unsafe-html'
		);
		expect(r.log).toBe('');
		expect(r.count).toBe(0);
	});
	test('this repository has none', () => expect(measure('unsafe-html').count).toBe(0));
});

describe('G-218 seams: service SDKs only inside their seams', () => {
	test('dodges are found', () => {
		const r = lines(
			'api/x.ts',
			[
				"export const a = 1; import { Pool } from 'pg';", // 1 not at line start
				"const pg = require('pg');", // 2 require
				"export { Client } from 'pg';", // 3 re-export
				"import os = require('openai');", // 4 import = require
				'const m = await import(`postmark`);', // 5 template specifier
				'export const all = [Pool, pg, os, m];'
			],
			'sdk-outside-seams'
		);
		expect(r.at).toEqual([1, 2, 3, 4, 5]);
	});
	test('allowed forms are not', () => {
		const r = lines(
			'api/x.ts',
			[
				"import type { Pool } from 'pg';",
				"export type { Client } from 'pg';",
				"type P = typeof import('pg');",
				"// import { Pool } from 'pg'",
				'const s = "import(\'pg\')";',
				'export const all: [Pool | P, string] = [null as never, s];'
			],
			'sdk-outside-seams'
		);
		expect(r.log).toBe('');
		expect(r.count).toBe(0);
	});
	test('this repository has none', () => expect(measure('sdk-outside-seams').count).toBe(0));
});

describe('G-222 seams: one way out to a third party', () => {
	test('dodges are found', () => {
		const r = lines(
			'api/x.ts',
			[
				'export const f = async (u: string) => {',
				"  await globalThis['fetch'](u);", // 2 bracket access
				'  const { fetch: get } = globalThis;',
				'  await get(u);', // 4 renamed
				'  new globalThis.WebSocket(u);', // 5 through the global object
				"  const h = require('node:https');", // 6 require
				'  await (0, fetch)(u);', // 7 comma expression
				'  return h;',
				'};'
			],
			'egress-outside-gateway'
		);
		expect(r.at).toEqual([2, 4, 5, 6, 7]);
	});
	test('allowed forms are not', () => {
		const r = lines(
			'api/x.ts',
			[
				'declare const aci: any, egress: any;',
				'export const f = async (u: string) => {',
				'  await aci.fetch(u);',
				"  await egress('x', u);",
				'  // fetch(u)',
				"  return 'fetch(u)';",
				'};'
			],
			'egress-outside-gateway'
		);
		expect(r.log).toBe('');
		expect(r.count).toBe(0);
	});
	test('this repository has none', () => expect(measure('egress-outside-gateway').count).toBe(0));
});

describe('G-206 access: decided only by capabilities', () => {
	test('dodges are found', () => {
		const r = lines(
			'api/x.ts',
			[
				'export const f = (user: any, call: any) => {',
				"  if ('admin' === user.role) return 1;", // 2 reversed
				"  if (user['role'] === 'admin') return 2;", // 3 bracket access
				'  const { role: r } = user;',
				"  if (r !== 'citizen') return 3;", // 5 renamed
				'  switch (user.role) {', // 6 switch
				"    case 'admin': return 4;",
				'  }',
				'  const { agent } = user;',
				'  if (!agent) throw new Error();', // 10 agent gated by another name
				"  const ops = new Set<string>(['intent.get']);", // 11 typed Set
				"  const flags = { 'mcp': false };", // 12 quoted key
				'  const { op } = call;',
				"  if (op === 'intent.move') return 5;", // 14 renamed op
				"  if (call['op']",
				"    .startsWith('intent.')) return 6;", // 15 family across lines
				'  return [ops, flags];',
				'};'
			],
			'access-outside-caps'
		);
		expect(r.at).toEqual([2, 3, 5, 6, 10, 11, 12, 14, 15]);
	});
	test('allowed forms are not', () => {
		const r = lines(
			'api/x.ts',
			[
				'export const f = (user: any, message: any) => {',
				"  if (message.role === 'assistant') return 1;",
				"  const by = user.agent ? 'agent' : 'person';",
				'  const name = user.name;',
				"  const words = new Set(['a', 'b']);",
				'  // user.role === "admin"',
				'  const s = "user.role === \'admin\'";',
				'  return [name, words, s, by];',
				'};'
			],
			'access-outside-caps'
		);
		expect(r.log).toBe('');
		expect(r.count).toBe(0);
	});
	test('this repository has none', () => expect(measure('access-outside-caps').count).toBe(0));
});

// Forms the line rules counted are still counted (the review of I-483 found each one let through by
// a first version), and cases that pin rules no other case here would miss when weakened.
describe('nothing the line rules counted is let through', () => {
	test.each([
		[
			'sql: a SCREAMING function is no fragment builder for a value',
			'api/x.ts',
			['const BY_ID = (c: string) => `SELECT * FROM t WHERE id = ${c}`;'],
			'sql-interpolation'
		],
		[
			'sql: a literal in a hole is still a hole',
			'api/x.ts',
			["const q = `SELECT * FROM t WHERE id = ${'x'}`;"],
			'sql-interpolation'
		],
		[
			'sql: query called through .call',
			'api/x.ts',
			['export const f = (db: any, id: string) => db.query.call(db, `id = ${id}`);'],
			'sql-interpolation'
		],
		[
			'sql: query bound to another name',
			'api/x.ts',
			[
				'export const f = (db: any, id: string) => {',
				'  const q = db.query.bind(db);',
				'  return q(`id = ${id}`);',
				'};'
			],
			'sql-interpolation'
		],
		[
			'sql: a template followed by satisfies',
			'api/ops/a.ts',
			['export const f = (db: any, id: string) => db.query(`id = ${id}` satisfies string);'],
			'sql-interpolation'
		],
		[
			'sql: a template followed by + text',
			'api/ops/a.ts',
			["export const f = (db: any, id: string) => db.query(`id = ${id}` + ' LIMIT 1');"],
			'sql-interpolation'
		],
		[
			'sql: a template followed by !',
			'api/ops/a.ts',
			['export const f = (db: any, id: string) => db.query(`id = ${id}`!);'],
			'sql-interpolation'
		],
		[
			'sql: a method called on a template',
			'api/ops/a.ts',
			['export const f = (db: any, id: string) => db.query(`id = ${id}`.trim());'],
			'sql-interpolation'
		],
		[
			'sql: a template cast with <string>',
			'api/ops/a.ts',
			['export const f = (db: any, id: string) => db.query(<string>`id = ${id}`);'],
			'sql-interpolation'
		],
		[
			'sql: a template in a conditional branch',
			'api/ops/a.ts',
			['export const f = (db: any, id: string) => db.query(id ? `id = ${id}` : `x`);'],
			'sql-interpolation'
		],
		[
			'sql: a template after a statement in a + chain',
			'api/ops/a.ts',
			[
				'export const f = (db: any, id: string) => db.exec(`SELECT 1 FROM t ` + `WHERE id = ${id}`);'
			],
			'sql-interpolation'
		],
		[
			'sql: a template handed through two local names',
			'api/ops/a.ts',
			[
				'export const f = (db: any, id: string) => {',
				'  const w = `id = ${id}`;',
				'  const w2 = w;',
				'  return db.query(w2);',
				'};'
			],
			'sql-interpolation'
		],
		[
			'sql: a statement-led + chain with a template, not handed to a call',
			'api/ops/a.ts',
			["export const f = (id: string) => 'SELECT * FROM t ' + `WHERE id = ${id}`;"],
			'sql-interpolation'
		],
		[
			'sql: a template after ||',
			'api/ops/a.ts',
			['export const f = (db: any, id: string) => db.query(`id = ${id}` || `x`);'],
			'sql-interpolation'
		],
		[
			'sql: a template after ??',
			'api/ops/a.ts',
			['export const f = (db: any, id: string) => db.query(undefined ?? `id = ${id}`);'],
			'sql-interpolation'
		],
		[
			'sql: a template right of &&',
			'api/ops/a.ts',
			['export const f = (db: any, id: string) => db.query(id && `id = ${id}`);'],
			'sql-interpolation'
		],
		[
			'sql: an awaited template',
			'api/ops/a.ts',
			['export const f = async (db: any, id: string) => db.query(await `id = ${id}`);'],
			'sql-interpolation'
		],
		[
			'sql: a template right of a comma',
			'api/ops/a.ts',
			['export const f = (db: any, id: string) => db.query((0, `id = ${id}`));'],
			'sql-interpolation'
		],
		[
			'sql: a name made from a template with a method called on it',
			'api/ops/a.ts',
			[
				'export const f = (db: any, id: string) => {',
				'  const w = `id = ${id}`.trim();',
				'  return db.query(w);',
				'};'
			],
			'sql-interpolation'
		],
		[
			'sql: a name made from a + chain with a template',
			'api/ops/a.ts',
			[
				'export const f = (db: any, id: string) => {',
				"  const w = 'x' + `id = ${id}`;",
				'  return db.query(w);',
				'};'
			],
			'sql-interpolation'
		],
		[
			'input: an awaited cast',
			'api/x.ts',
			[
				'type Foo = { a: 1 };',
				'export const f = async (s: string) => (await JSON.parse(s)) as Foo;'
			],
			'unchecked-input'
		],
		[
			'input: a body read that falls back to something other than null',
			'api/x.ts',
			['export const f = async (req: any) => await req.json().catch(() => ({}));'],
			'unchecked-input'
		],
		[
			'output: a script in a static page',
			'static/x.html',
			["<script>document.getElementById('o').innerHTML = location.hash;</script>"],
			'unsafe-html'
		],
		[
			"output: a popup's document",
			'src/lib/x.ts',
			["export const f = (h: string) => window.open('', '_blank')!.document.write(h);"],
			'unsafe-html'
		],
		[
			'output: a document by a parameter',
			'src/lib/x.ts',
			['export const f = (document: Document, h: string) => document.writeln(h);'],
			'unsafe-html'
		],
		[
			'output: a write past a non-null assertion',
			'src/lib/x.ts',
			['export const f = (el: HTMLElement | null, h: string) => {', '  el!.innerHTML = h;', '};'],
			'unsafe-html'
		],
		[
			"output: a write in a component's script",
			'src/lib/X.svelte',
			[
				'<script lang="ts">',
				'  let el: HTMLElement;',
				"  $effect(() => { el['innerHTML'] = 'x' + el.id; });",
				'</script>'
			],
			'unsafe-html'
		],
		[
			'egress: fetch from a client package',
			'api/x.ts',
			["import { fetch } from 'undici';", 'export const f = (u: string) => fetch(u);'],
			'egress-outside-gateway'
		],
		[
			'egress: a parameter named fetch is still called fetch',
			'api/x.ts',
			['export const f = ({ fetch }: { fetch: (u: string) => void }) => (u: string) => fetch(u);'],
			'egress-outside-gateway'
		],
		[
			'egress: the global fetch handed on in shorthand',
			'api/x.ts',
			['declare const make: any;', 'export const client = make({ fetch });'],
			'egress-outside-gateway'
		],
		[
			'access: a role through this',
			'api/x.ts',
			["export class A { user: any; f() { if (this.user.role === 'admin') return 1; } }"],
			'access-outside-caps'
		],
		[
			'access: a role off a call',
			'api/x.ts',
			[
				"export const f = async (ctx: any) => { if ((await ctx.getUser()).role === 'admin') return 1; };"
			],
			'access-outside-caps'
		],
		[
			'access: a role off a list',
			'api/x.ts',
			["export const f = (users: any[]) => { if (users[0].role === 'admin') return 1; };"],
			'access-outside-caps'
		],
		[
			'access: an op through this',
			'api/x.ts',
			["export class A { call: any; f() { if (this.call.op === 'intent.move') return 1; } }"],
			'access-outside-caps'
		],
		[
			'access: the agent flag passed into a test',
			'api/x.ts',
			[
				'declare const allowed: any;',
				'export const f = (ctx: any, name: string) => {',
				'  if (!allowed(ctx.user.agent, name)) throw new Error();',
				'};'
			],
			'access-outside-caps'
		],
		[
			'access: the agent flag made a key in a test',
			'api/x.ts',
			[
				'declare const POLICY: any;',
				'export const f = (ctx: any, name: string) => {',
				"  if (POLICY[ctx.user.agent ? 'agent' : 'person'].has(name)) return 1;",
				'};'
			],
			'access-outside-caps'
		],
		[
			'access: the agent flag in a loop test',
			'api/x.ts',
			['export const f = (user: any) => {', '  for (; user.agent; ) return 1;', '};'],
			'access-outside-caps'
		],
		[
			'access: an exposure flag compared',
			'api/x.ts',
			['export const f = (op: any) => op.mcp === false;'],
			'access-outside-caps'
		],
		[
			'access: a switch over op names',
			'api/x.ts',
			[
				'export const f = (call: any) => {',
				'  switch (call.op) {',
				"    case 'intent.move': return 1;",
				'  }',
				'};'
			],
			'access-outside-caps'
		]
	])('%s', (_, path, code, name) => {
		const r = on({ [path]: code.join('\n') }, name);
		expect(r.count).toBeGreaterThan(0);
		expect(r.log).toContain(path);
	});

	test.each([
		[
			'sql: words like a statement in an ordinary sentence',
			'src/lib/x.ts',
			['export const hint = (n: number) => `Select ${n} files to upload`;'],
			'sql-interpolation'
		],
		[
			'sql: a template in a condition or as a parameter value is no SQL text',
			'api/ops/a.ts',
			[
				'export const f = (db: any, id: string) => {',
				'  const w = `${id}`;',
				"  return db.query(`${id}`.length > 0 ? 'SELECT 1 FROM t WHERE id = $1' : 'SELECT 2', [w, `${id}`]);",
				'};'
			],
			'sql-interpolation'
		],
		[
			'sql: a template in the condition of a conditional or left of a comma is no SQL text',
			'api/ops/a.ts',
			[
				'export const f = (db: any, id: string) => {',
				"  db.query(`${id}` ? 'SELECT 1' : 'SELECT 2');",
				"  return db.query((`${id}`, 'SELECT 1'));",
				'};'
			],
			'sql-interpolation'
		],
		[
			'input: a body read inside an op door',
			'api/x.ts',
			[
				'declare const runOp: any;',
				'export const f = async (req: any) => runOp("x", { input: await req.json() });'
			],
			'unchecked-input'
		],
		[
			'output: a literal text as innerHTML in an object',
			'src/lib/x.ts',
			["export const o = { innerHTML: 'static' };"],
			'unsafe-html'
		],
		[
			'egress: a type test of WebSocket or fetch',
			'api/x.ts',
			['export const f = (s: unknown) => s instanceof WebSocket || typeof fetch === "function";'],
			'egress-outside-gateway'
		],
		[
			'egress: node:net for isIP',
			'api/x.ts',
			["import { isIP } from 'node:net';", 'export const v = isIP("1.1.1.1");'],
			'egress-outside-gateway'
		],
		[
			'access: hosts in a Set',
			'api/x.ts',
			["export const hosts = new Set(['localhost', 'api.github.com']);"],
			'access-outside-caps'
		],
		[
			'access: a plain op name picking a label',
			'api/x.ts',
			["export const label = (op: string) => (op === 'intent.get' ? 'Read' : 'Other');"],
			'access-outside-caps'
		]
	])('allowed: %s', (_, path, code, name) => {
		const r = on({ [path]: code.join('\n') }, name);
		expect(r.log).toBe('');
		expect(r.count).toBe(0);
	});
});
