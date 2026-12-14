// I-463: the Done when card as the page draws it, for the cases that break lists: nothing linked,
// forty todos, failures, long German titles, an answer stored before the checks existed.
import { afterAll, expect, test } from 'bun:test';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { compile } from 'svelte/compiler';
import { render } from 'svelte/server';

const dir = mkdtempSync(join(import.meta.dir, '../node_modules/.cache-done-when-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const built = await Bun.build({
	entrypoints: ['src/lib/DoneWhen.svelte'],
	outdir: dir,
	target: 'bun',
	external: ['svelte', 'svelte/*'],
	plugins: [
		{
			name: 'svelte',
			setup(b) {
				// The page's live queries stay out: the card needs the repository's address only.
				b.onResolve({ filter: /\/intents\.svelte$/ }, () => ({
					path: 'intents',
					namespace: 'stub'
				}));
				b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({
					contents: "export const REPO = 'https://example.com/repo';",
					loader: 'js'
				}));
				b.onLoad({ filter: /\.svelte$/ }, ({ path }) => ({
					contents: compile(readFileSync(path, 'utf8'), { generate: 'server', filename: path }).js
						.code,
					loader: 'js'
				}));
			}
		}
	]
});
const DoneWhen = (await import(built.outputs[0].path)).default;

const at = '2026-12-14T16:20:00.000Z';
const todo = (n: number, more = {}) => ({ id: `t${n}`, title: `Step ${n}`, done: false, ...more });
const gate = (n: number, more = {}) => ({
	id: `g${n}`,
	name: `G-${n}`,
	title: `Proof ${n}`,
	description: '',
	required: true,
	pass: null,
	...more
});
const failure = (n: number, more = {}) => ({
	gate: `g${n}`,
	name: `G-${n}`,
	title: `Check ${n}`,
	passed: false,
	value: 0,
	rule: '== 1',
	runner: 'test',
	baseline: null,
	...more
});
const checks = {
	total: 332,
	state: 'waiting',
	at: null,
	snapshot: null,
	run: null,
	own: [],
	failures: 0,
	failed: []
};
/** What a person reads without opening anything, and everything in the card. */
function draw(intent: object) {
	const html = render(DoneWhen, {
		props: { intent: { todos: [], gates: [], checks, ...intent }, onGate() {} }
	}).body.replace(/<!--.*?-->/g, '');
	const text = (h: string) =>
		h
			.replace(/<[^>]+>/g, ' ')
			.replace(/\s+/g, ' ')
			.trim();
	const closed = html.replace(
		/(<details[^>]*>\s*<summary[^>]*>[\s\S]*?<\/summary>)[\s\S]*?<\/details>/g,
		'$1'
	);
	return { html, all: text(html), seen: text(closed) };
}

test('an intent with no todos and no gates says so', () => {
	expect(draw({}).seen).toBe(
		'Done when No todos yet. No proof of its own yet. All 332 general checks run during verification'
	);
});

test('an answer stored before the checks existed still paints', () => {
	const { seen } = draw({ checks: undefined, todos: [todo(1)], gates: [gate(1)] });
	expect(seen).toContain('Step 1');
	expect(seen).toContain('Proof 1 not checked yet');
	expect(seen).toContain('The general checks run during verification');
});

test('forty todos: every open one is seen, the finished ones are one line away', () => {
	const todos = Array.from({ length: 40 }, (_, n) => todo(n, { done: n < 28 }));
	const { seen, all } = draw({ todos });
	for (let n = 28; n < 40; n++) expect(seen).toContain(`Step ${n} (open)`);
	expect(seen).not.toContain('Step 27');
	expect(seen).toContain('28 finished todos');
	expect(all).toContain('Step 27 (done)');
});

test('a general gate that passed or was not checked yet is never listed', () => {
	const general = [gate(7, { required: false }), gate(8, { required: false, pass: true })];
	const { all } = draw({ gates: [gate(1), ...general] });
	expect(all).toContain('Proof 1');
	expect(all).not.toMatch(/Proof [78]/);
});

test('failures are seen closed, with reason and run one tap away', () => {
	const run = { ...checks, state: 'failed', at, run: '123' };
	const metric = failure(9, { runner: 'metric', value: 7, rule: '<= 5' });
	const { seen, all, html } = draw({
		todos: [todo(1, { done: true, proofs: ['g1'] })],
		gates: [gate(1)],
		checks: {
			...run,
			own: [failure(1)],
			failures: 60,
			failed: [metric, failure(10, { name: null, gate: null })]
		}
	});
	expect(seen).toContain('Proof 1 failed , 2026-12-14 16:20 UTC');
	expect(seen).toContain('60 of 332 general checks failed');
	expect(seen).not.toContain('Check 9');
	expect(all).toContain('Check 9 Measured 7, allowed <= 5.'.replace('<', '&lt;'));
	expect(html).toContain('https://example.com/repo/actions/runs/123');
	expect(all).not.toContain('Open null');
	expect(all).toContain('And 58 more, in the run.');
});

test('long German titles stay whole, and markup in a title stays text', () => {
	const long = 'Donaudampfschifffahrtsgesellschaftskapitänsmützenprüfung'.repeat(3);
	const { seen, html } = draw({
		todos: [
			todo(1, { title: long }),
			todo(2, { title: '<b>fett</b>', done: true, dropped: 'überholt' })
		],
		gates: [gate(1, { title: `Prüfung ${long}` })]
	});
	expect(seen).toContain(`Prüfung ${long} not checked yet`);
	expect(seen).toContain('Dropped: überholt');
	expect(html).not.toContain('<b>');
	expect(readFileSync('src/lib/DoneWhen.svelte', 'utf8')).toMatch(
		/\.what \{[^}]*overflow-wrap: anywhere/
	);
});
