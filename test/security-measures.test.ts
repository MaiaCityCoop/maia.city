// I-178: the security measures of I-175's first slice see what they claim to see. Each measure is run
// on a throwaway tree holding one violation per shape it counts (it must find every one, with file
// and line) and the safe forms next to them (it must find none of those), then on this repository.
import { describe, expect, test } from 'bun:test';
import { measure, on } from './helpers/measure';

describe('rule 19: values never enter SQL as text', () => {
	test('a value interpolated into a query is found, constant fragments are not', () => {
		const r = on(
			{
				'api/ops/x.ts': [
					'const COLUMNS = `id, title`;',
					'const LIST = { a: (s: string) => `x` };',
					'export const bad = (db: any, id: string, kind: string) => {',
					'  db.query(`SELECT ${COLUMNS} FROM intent WHERE id = ${id}`);',
					'  const sql = `DELETE FROM intent WHERE kind = ${kind}`;',
					'  db.query(`SELECT ${COLUMNS} FROM intent WHERE ${LIST[kind]} AND id = $1`, [id]);',
					'};'
				].join('\n')
			},
			'sql-interpolation'
		);
		expect(r.count).toBe(2);
		expect(r.log).toContain('api/ops/x.ts:4 SQL interpolates ${id}');
		expect(r.log).toContain('api/ops/x.ts:5 SQL interpolates ${kind}');
		expect(r.log).toContain('$n parameter');
	});
	test.each([
		['a tagged template', 'const q = sql`id = ${id}`;'],
		['exec', 'db.exec(`VACUUM ${table}`);']
	])('a value in %s is found', (_, code) => {
		const r = on({ 'api/ops/x.ts': code }, 'sql-interpolation');
		expect(r.count).toBe(1);
		expect(r.log).toContain('api/ops/x.ts:1 SQL interpolates');
	});
	test('this repository has none', () => expect(measure('sql-interpolation').count).toBe(0));
});

describe('rule 20: no credential in the repository', () => {
	test('a key in tracked code is found; made-up ones in tests are not', () => {
		const r = on(
			{
				'scripts/deploy.ts': `const token = 'ghp_${'a1'.repeat(18)}';\n`,
				'api/x.ts': `export const url = 'postgres://app:hunter2hunter2@db.example.com/app';\n`,
				'gates/x.test.ts': `const k = 'AKIA${'A'.repeat(16)}';\n`
			},
			'secrets-in-code',
			(dir) => {
				Bun.spawnSync(['git', 'init', '-q'], { cwd: dir });
				Bun.spawnSync(['git', 'add', '.'], { cwd: dir });
			}
		);
		expect(r.count).toBe(2);
		expect(r.log).toContain('scripts/deploy.ts:1 looks like a credential');
		expect(r.log).toContain('api/x.ts:1 looks like a credential');
		expect(r.log).toContain('api/config.ts');
	});
	test('this repository has none', () => expect(measure('secrets-in-code').count).toBe(0));
});

describe('rule 22: no unsanitized HTML', () => {
	test('{@html} outside the renderer and raw DOM writes are found', () => {
		const r = on(
			{
				'src/lib/Markdown.svelte': '<div>{@html html}</div>\n',
				'src/lib/Policy.svelte':
					"<script>import u from './p.html?url';</script>\n<div>{@html policy}</div>\n",
				'src/lib/Comment.svelte': '<p>{@html comment.body}</p>\n',
				'src/lib/dom.ts': 'export const put = (e: HTMLElement, s: string) => (e.innerHTML = s);\n'
			},
			'unsafe-html'
		);
		expect(r.count).toBe(2);
		expect(r.log).toContain('src/lib/Comment.svelte:1 {@html}');
		expect(r.log).toContain('src/lib/dom.ts:1 raw DOM HTML write');
		expect(r.log).toContain('<Markdown text={...} />');
	});
	test.each([
		'el.outerHTML = text;',
		"el.insertAdjacentHTML('beforeend', text);",
		'document.write(text);',
		'document.writeln(text);'
	])('the raw DOM write %s is found', (code) => {
		const r = on({ 'src/lib/dom.ts': code }, 'unsafe-html');
		expect(r.count).toBe(1);
		expect(r.log).toContain('src/lib/dom.ts:1 raw DOM HTML write');
	});
	test('this repository has none', () => expect(measure('unsafe-html').count).toBe(0));
});

describe('rule 23: no code built from text', () => {
	test('eval, new Function, string timers and node:vm are found', () => {
		const r = on(
			{
				'api/x.ts': [
					'export const a = (s: string) => eval(s);',
					"export const b = new Function('a', 'return a');",
					"setTimeout('tick()', 10);",
					"import vm from 'node:vm';",
					'// eval(s) in a comment does not count',
					'export const c = (o: { eval: () => 1 }) => o.eval();'
				].join('\n')
			},
			'dynamic-code'
		);
		expect(r.count).toBe(4);
		expect(r.log).toContain('api/x.ts:1 eval()');
		expect(r.log).toContain('api/x.ts:2 new Function()');
		expect(r.log).toContain('api/x.ts:3 a timer given a string');
		expect(r.log).toContain('api/x.ts:4 node:vm');
	});
	test('this repository has none', () => expect(measure('dynamic-code').count).toBe(0));
});

describe('rule 18: no credentials or personal data in logs', () => {
	test('a logged token or email is found; the words of a message are not', () => {
		const r = on(
			{
				'api/x.ts': [
					'export const a = (token: string, user: { email: string; id: string }) => {',
					'  console.log("token refreshed for", user.id);',
					'  console.log(`sent to ${user.email}`);',
					'  console.error("bad", { token });',
					'  console.log(`skip: the secret ${name} is not set`);',
					'};'
				].join('\n')
			},
			'sensitive-logs'
		);
		expect(r.count).toBe(2);
		expect(r.log).toContain('api/x.ts:3 logs email');
		expect(r.log).toContain('api/x.ts:4 logs token');
	});
	test('this repository has none', () => expect(measure('sensitive-logs').count).toBe(0));
});

describe('rule 17: outside data is checked by a schema', () => {
	test('cast JSON and request bodies past the op doors are found', () => {
		const r = on(
			{
				'api/routes/x.ts': [
					'export const a = (raw: string) => JSON.parse(raw) as { id: string };',
					'export const b = (raw: string) => JSON.parse(raw) as unknown;',
					'export const c = async (c: any) => handle(await c.req.json());',
					'export const d = async (c: any) => runOp("x", await c.req.json().catch(() => ({})), u);'
				].join('\n')
			},
			'unchecked-input'
		);
		expect(r.count).toBe(2);
		expect(r.log).toContain('api/routes/x.ts:1 casts parsed JSON');
		expect(r.log).toContain('api/routes/x.ts:3 uses a request body');
	});
	test('this repository has none (locked at 0 by I-244)', () =>
		expect(measure('unchecked-input').count).toBe(0));
});
