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
				'  db.query(`SELECT id FROM intent WHERE ${where}`);',
				"  db['query'](`id = ${id}`);", // 14 bracket access
				'};'
			],
			'sql-interpolation'
		);
		expect(r.at).toEqual([3, 5, 8, 10, 11, 12, 14]);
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
		const r = lines('src/lib/X.svelte', ['<script>let x = $props();</script>', '{ @html x}'], 'unsafe-html');
		expect(r.at).toEqual([2]);
	});
	test('allowed forms are not', () => {
		const r = lines(
			'src/lib/x.ts',
			[
				'export const f = (el: HTMLElement, x: string) => {',
				'  el.textContent = x;',
				'  const h = el.innerHTML;',
				"  // el.innerHTML = x",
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
				"const s = \"import('pg')\";",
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
				'  const { fetch: get } = globalThis;', // 3 renamed
				'  await get(u);', // 4 its use
				'  new globalThis.WebSocket(u);', // 5 through the global object
				"  const h = require('node:https');", // 6 require
				'  await (0, fetch)(u);', // 7 comma expression
				'  return h;',
				'};'
			],
			'egress-outside-gateway'
		);
		expect(r.at).toEqual([2, 3, 4, 5, 6, 7]);
	});
	test('allowed forms are not', () => {
		const r = lines(
			'api/x.ts',
			[
				'declare const aci: any, egress: any;',
				'export const f = async (u: string, fetch: (u: string) => void) => {',
				'  await aci.fetch(u);',
				"  await egress('x', u);",
				'  fetch(u);',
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
				'  const name = user.name;',
				"  const words = new Set(['a', 'b']);",
				'  // user.role === "admin"',
				"  const s = \"user.role === 'admin'\";",
				'  return [name, words, s];',
				'};'
			],
			'access-outside-caps'
		);
		expect(r.log).toBe('');
		expect(r.count).toBe(0);
	});
	test('this repository has none', () => expect(measure('access-outside-caps').count).toBe(0));
});

describe('G-223 errors: no error is dropped without a word', () => {
	test('dodges are found', () => {
		const r = lines(
			'api/x.ts',
			[
				'export const f = async (p: Promise<number>) => {',
				'  try {',
				'    await p;',
				'  } catch {', // 4 empty catch across lines
				'  }',
				'  await p.catch(function () { return null; });', // 6 function expression
				'  await p.catch(() => { return undefined; });', // 7 block body
				'  await p.catch((_e: unknown) => (null));', // 8 typed parameter, parentheses
				'  await p.catch(async () => false);', // 9 async
				'  await p',
				'    .catch(() => []);', // 11 line break
				'  const drop = () => null;',
				'  await p.catch(drop);', // 13 handler by name
				'  await p.then(Number, () => {});', // 14 then with a fallback
				'};'
			],
			'silent-catch'
		);
		expect(r.at).toEqual([4, 6, 7, 8, 9, 11, 13, 14]);
	});
	test('allowed forms are not', () => {
		const r = lines(
			'api/x.ts',
			[
				'declare const log: any;',
				'export const f = async (p: Promise<number>) => {',
				'  try {',
				'    await p;',
				'  } catch {',
				'    // the cache is rebuilt on the next read',
				'  }',
				'  // the probe may fail on a cold start',
				'  await p.catch(() => null);',
				'  await p.catch(() => null); // a missing row is answered as none',
				'  await p.catch((e) => log.warn(e));',
				'  await p.catch((e) => { throw e; });',
				'};'
			],
			'silent-catch'
		);
		expect(r.log).toBe('');
		expect(r.count).toBe(0);
	});
	test('a swallow in component markup is still found', () => {
		const r = lines(
			'src/lib/X.svelte',
			['<script>let { p } = $props();</script>', '<button onclick={() => p.catch(() => null)}>x</button>'],
			'silent-catch'
		);
		expect(r.at).toEqual([2]);
	});
	test('this repository has none', () => expect(measure('silent-catch').count).toBe(0));
});
