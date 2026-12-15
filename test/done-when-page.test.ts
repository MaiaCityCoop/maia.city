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
		'Done when No todos yet. All 332 general checks run during verification'
	);
});

test('an answer stored before the checks existed still paints', () => {
	const { seen } = draw({ checks: undefined, todos: [todo(1)], gates: [gate(1)] });
	expect(seen).toContain('Step 1');
	expect(seen).toContain('Proof 1 Not checked yet');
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
	expect(seen).toContain('Proof 1 Failed , 2026-12-14 16:20 UTC');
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
	expect(seen).toContain(`Prüfung ${long} Not checked yet`);
	expect(seen).toContain('Dropped: überholt');
	expect(html).not.toContain('<b>');
	expect(readFileSync('src/lib/DoneWhen.svelte', 'utf8')).toMatch(
		/\.what \{[^}]*overflow-wrap: anywhere/
	);
});

test('a required gate that proves no step stands apart and never looks like a proof', () => {
	const { seen, html } = draw({
		todos: [todo(1, { proofs: ['g1'] }), todo(2)],
		gates: [gate(1, { pass: true }), gate(2, { pass: true })]
	});
	expect(seen).toMatch(
		/Step 1 \(open\) Proof 1 Passed.*Step 2.*Also required, proves no step Proof 2 Passed/
	);
	const apart = html.slice(html.indexOf('Also required'));
	expect(html.slice(0, html.indexOf('Also required'))).toContain('class="proof');
	expect(apart).not.toMatch(/class="proof(?! also)/);
	// Its pass is not drawn in the green of a proof.
	const css = readFileSync('src/lib/DoneWhen.svelte', 'utf8');
	expect(css).toMatch(/\.also\[data-state='passed'\] \{\s*--is: var\(--muted\)/);
	expect(draw({ todos: [todo(1)], gates: [gate(1)] }).seen).toContain('No step has a proof yet.');
	expect(draw({ gates: [gate(1, { state: 'retired' })] }).seen).toContain(
		'Retired, no longer checked'
	);
	// A retired check that once passed needs no new check: it is retired.
	const once = draw({
		gates: [gate(1, { state: 'retired' })],
		checks: { ...checks, own: [failure(1, { passed: true, value: 1 })] }
	}).seen;
	expect(once).toContain('Retired, no longer checked');
	expect(once).not.toContain('Needs a new check');
	// A pass live counts is drawn passed, even of a gate whose state still says retired: the page
	// and the number never disagree.
	expect(draw({ gates: [gate(1, { state: 'retired', pass: true })] }).seen).toContain('Passed');
});

test('a dropped todo says dropped, with its reason, however long the list is', () => {
	const todos = Array.from({ length: 12 }, (_, n) => todo(n, { done: true }));
	const { seen, html } = draw({ todos: [...todos, todo(99, { done: true, dropped: 'überholt' })] });
	expect(seen).toContain('12 finished todos');
	expect(seen).toMatch(/Step 99 \(dropped\) Dropped: überholt/);
	expect(html).not.toMatch(/class="todo done[^"]*"(?:(?!<\/li>)[\s\S])*Step 99/);
});

test('a failed proof says why without a tap, and every row shows that it opens', () => {
	const { seen, html } = draw({
		todos: [todo(1, { proofs: ['g1'] })],
		gates: [gate(1), gate(2)],
		checks: {
			...checks,
			state: 'failed',
			at,
			own: [failure(1, { runner: 'metric', value: 7, rule: '<= 5' })]
		}
	});
	expect(seen).toContain('Measured 7, allowed &lt;= 5.');
	const summaries = html.match(/<summary[\s\S]*?<\/summary>/g) ?? [];
	expect(summaries).toHaveLength(2);
	for (const line of summaries) expect(line).toContain('class="opens');
});

test('the page draws the list above the goal, and its side column lists no gates', () => {
	const page = readFileSync('src/lib/IntentDetail.svelte', 'utf8');
	expect(page).toMatch(/<DoneWhen \{intent\} \{onGate\} \/>\s*<IntentNotes \{intent\} \/>/);
	expect(page).not.toMatch(/GateRow|SKILLS|intent\??\.gates/);
});

test('the arrow of a row is drawn, and stays on the row whatever wraps beside it', () => {
	const { html } = draw({
		todos: Array.from({ length: 9 }, (_, n) => todo(n, { done: true, proofs: n ? [] : ['g1'] })),
		gates: [gate(1), gate(2)],
		checks: { ...checks, state: 'failed', at, failures: 1, failed: [failure(9)] }
	});
	const rows = html.match(/<summary[\s\S]*?<\/summary>/g) ?? [];
	// A proof, one that proves no step, the folded todos, the failed general checks.
	expect(rows).toHaveLength(4);
	for (const row of rows)
		expect(row).toMatch(/class="opens[^"]*">\s*<svg[^>]*>\s*<path d="M9 6l6 6-6 6"/);
	const css = readFileSync('src/lib/DoneWhen.svelte', 'utf8');
	expect(css).toMatch(/\n\tsummary \{[^}]*grid-template-columns: minmax\(0, 1fr\) auto;/);
	expect(css).toMatch(
		/\.proof > summary \{[^}]*grid-template-columns: auto minmax\(0, 1fr\) auto;/
	);
	expect(/\n\tsummary \{([^}]*)\}/.exec(css)![1]).not.toContain('wrap');
});
