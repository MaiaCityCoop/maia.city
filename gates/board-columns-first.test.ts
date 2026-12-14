// G (I-478) The board starts with its columns. Samuel, 2026-12-14: 'how can we get rid of those 2
// sections?' What waits for a person is said once, on its card: the card that asks stands first in
// its column with its badge 'Decide'. While cloud worker starts are allowed the board says nothing
// about them (a session stops them with agent.brake, or live itself); only stopped starts stand above
// the columns, in red, with Start again, because only a person may release them.
import { afterAll, expect, test } from 'bun:test';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { compile } from 'svelte/compiler';
import { render } from 'svelte/server';
import { askingFirst } from '../src/lib/stages';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const board = read('../src/lib/IntentBoard.svelte');
const markup = board.slice(board.indexOf('</script>'), board.indexOf('<style>'));
const css = read('../src/lib/board.css');
const brake = read('../src/lib/StartBrake.svelte');

test('nothing but stopped starts stands between the title and the columns', () => {
	const above = markup.slice(0, markup.indexOf('<div class="board">'));
	expect(above).not.toContain('class="decisions"');
	expect(above).not.toContain('Waiting for a person');
	expect(above).toMatch(/\{#if board\.status === 'live'\}\s*<StartBrake\b[^>]*\/>\s*\{\/if\}/);
	expect(css).not.toMatch(/\.decisions\b/);
});

test('a card that asks a person stands first in its column, in every column', () => {
	const at = (h: number) => new Date(Date.UTC(2026, 11, 14, h)).toISOString();
	const cards = [
		{ id: 'a', needs_decision: null, updated_at: at(9) },
		{ id: 'b', needs_decision: 'Delete the rows?', updated_at: at(8) },
		{ id: 'c', updated_at: at(10) },
		{ id: 'd', needs_decision: 'Ship it?', updated_at: at(11) }
	];
	expect(askingFirst(cards).map((c) => c.id)).toEqual(['d', 'b', 'a', 'c']);
	expect(cards.map((c) => c.id)).toEqual(['a', 'b', 'c', 'd']);
	expect(board).toMatch(
		/const inColumn = \(col: Column\) => askingFirst\(groups\[col\] \?\? \[\]\);\n/
	);
	// The cards drawn are the column's, in that order; only I-291's carried proposals are left out.
	expect(markup).toContain(
		"{#each inColumn(s).filter((i) => s !== 'proposal' || !carried.includes(i.id)) as i (i.id)}"
	);
	// One tap on the card's own badge opens the question with its answers, as before.
	const card = markup.slice(markup.lastIndexOf('{#if asks}'));
	expect(card).toMatch(
		/^\{#if asks\}\s*<Badge\s+icon="question"\s+text="Decide"\s+tone="bad"\s+onclick=\{question && \(\(\) => \(answering = answering === i\.id \? null : i\.id\)\)\}/
	);
});

test('the board has no start switch; Start again asks to start, and says so in red', () => {
	expect(markup).not.toMatch(/<StartBrake[^>]*\bswitch\b/);
	expect(markup.match(/<StartBrake\b/g)).toHaveLength(1);
	expect(brake).not.toContain('turn.run(true)');
	expect(brake).not.toMatch(/Stop (cloud worker )?starts/);
	expect(brake).toMatch(/onclick=\{\(\) => turn\.run\(false\)\}>Start again</);
	expect(brake).toMatch(/\.stopped \{\s*color: var\(--red\);/);
	expect(brake).toMatch(/\{#if turn\.error\}/);
});

const dir = mkdtempSync(join(import.meta.dir, '../node_modules/.cache-brake-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

test('allowed starts draw nothing; stopped starts are said with Start again', async () => {
	const built = await Bun.build({
		entrypoints: ['src/lib/StartBrake.svelte'],
		outdir: dir,
		target: 'bun',
		external: ['svelte', 'svelte/*'],
		plugins: [
			{
				name: 'svelte',
				setup(b) {
					// The switch's call to live is not drawn: a stand-in keeps the app's config out.
					b.onResolve({ filter: /\/data\.svelte$/ }, () => ({ path: 'data', namespace: 'stub' }));
					b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({
						contents:
							'export const op = async () => {}; export const action = (fn) => Object.assign(fn, { run: fn, busy: false, error: null });',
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
	expect(built.success).toBe(true);
	const StartBrake = (await import(built.outputs[0]!.path)).default;
	const now = Date.parse('2026-12-14T20:00:00Z');
	const on = {
		on: true,
		title: 'Cloud worker starts are stopped',
		actor: 'Samuel',
		agent: null,
		at: '2026-12-14T19:50:00Z'
	};
	const draw = (props: object) => render(StartBrake, { props: { waiting: 0, now, ...props } }).body;

	// Starts allowed: nothing is drawn.
	expect(draw({ brake: undefined }).trim()).toMatch(/^(<!--[^>]*-->)*$/);
	expect(draw({ brake: { ...on, on: false }, waiting: 3 }).trim()).toMatch(/^(<!--[^>]*-->)*$/);

	// Stopped: the line above says so with Start again.
	const line = draw({ brake: on, waiting: 2 });
	expect(line).toMatch(/class="stopped[^"]*"[^>]*>[^<]*Cloud worker starts are stopped/);
	expect(line).toContain('2 waiting');
	expect(line).toMatch(/<button[^>]*>Start again<\/button>/);
});

test('a card the release carries that asks a person shows Decide first in its column', () => {
	// I-291 draws a carried proposal only on the release card, and the question box is gone. Its
	// question must not vanish: a loud Decide for it stands first in the proposal column, above the
	// release card, and one tap opens the question with its answers.
	expect(board).toMatch(
		/const carriedAsking = \$derived\(\s*board\.status === 'live'\s*\?\s*inColumn\('proposal'\)\.filter\(\(i\) => i\.needs_decision && carried\.includes\(i\.id\)\)/
	);
	const proposal = markup.slice(markup.indexOf("{#if s === 'proposal'}"));
	const row = proposal.slice(0, proposal.indexOf('<div class="sign-row">'));
	expect(row).toMatch(
		/<CarriedAsks asking=\{carriedAsking\} questions=\{board\.questions\} \{now\} \{onOpen\} \/>/
	);
	const asks = read('../src/lib/CarriedAsks.svelte');
	expect(asks).toMatch(
		/\{#each asking as i \(i\.id\)\}\s*\{@const question = questions\[i\.id\]\}\s*<div class="carried-asks">\s*<Badge\s+icon="question"\s+text="Decide"\s+tone="bad"\s+onclick=\{question && \(\(\) => \(answering = answering === i\.id \? null : i\.id\)\)\}/
	);
	expect(asks).toMatch(
		/\{#if question && answering === i\.id\}\s*\{#key question\.id\}\s*<Question intent=\{i\.id\} asked=\{question\}/
	);
});
