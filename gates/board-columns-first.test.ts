// G (I-478) The board starts with its columns. Samuel, 2026-12-14: 'how can we get rid of those 2
// sections?' What waits for a person is said once, on its card: the card that asks stands first in
// its column with its badge 'Decide'. The switch that stops cloud worker starts sits in the Building
// column's header as one small named icon button; only stopped starts stand above the columns, in red.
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
	expect(above).toMatch(
		/\{#if board\.status === 'live'\}\s*<StartBrake\b[^>]*\bstopped\b[^>]*\/>\s*\{\/if\}/
	);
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
	expect(board).toMatch(/inColumn = \(col: Column\) => askingFirst\(/);
	// The cards drawn are the column's, in that order; a card that asks is never hidden in the release.
	expect(markup).toMatch(
		/\{#each inColumn\(s\)\.filter\(\s*\(i\) => s !== 'proposal' \|\| i\.needs_decision \|\| !carried\.includes\(i\.id\)\s*\) as i/
	);
	expect(markup).toMatch(/\{#if asks\}\s*<Badge\s+icon="question"\s+text="Decide"/);
	// One tap on the badge opens the question with its answers, as before.
	expect(markup).toMatch(/text="Decide"[\s\S]{0,200}onclick=\{question &&/);
});

test("the switch sits in the Building column's header and each button does what it says", () => {
	expect(brake).toMatch(/onclick=\{\(\) => turn\.run\(false\)\}>Start again</);
	expect(brake).toMatch(
		/aria-label=\{`Stop cloud worker starts[\s\S]{0,300}onclick=\{\(\) => turn\.run\(true\)\}/
	);
	expect(brake).toMatch(/\.stopped \{\s*color: var\(--red\);/);
	expect(brake.match(/\{#if turn\.error\}/g)).toHaveLength(2);
	expect(markup).toMatch(
		/<header[^>]*>[\s\S]*?\{#if s === 'working'[^}]*\}\s*<StartBrake[^>]*\bswitch\b/
	);
});

const dir = mkdtempSync(join(import.meta.dir, '../node_modules/.cache-brake-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

test('the switch has a spoken name; stopped starts are said in red with Start again', async () => {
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

	// Starts allowed: the header holds one icon button with a name, the line above holds nothing.
	const header = draw({ brake: undefined, switch: true });
	expect(header).toMatch(/<button[^>]*aria-label="Stop cloud worker starts"/);
	expect(header.replace(/<[^>]*>/g, '').trim()).toBe('');
	// The count of waiting starts is read without hover: spoken in the name, shown beside the icon.
	const busy = draw({ brake: { ...on, on: false }, switch: true, waiting: 3 });
	expect(busy).toMatch(/aria-label="Stop cloud worker starts, 3 waiting for room"/);
	expect(busy.replace(/<[^>]*>/g, '').trim()).toBe('3');
	expect(draw({ brake: undefined, stopped: true })).not.toMatch(/<button|<p/);

	// Stopped: the line above says so in red with Start again; the header shows no second switch.
	const line = draw({ brake: on, stopped: true, waiting: 2 });
	expect(line).toMatch(/class="stopped[^"]*"[^>]*>[^<]*Cloud worker starts are stopped/);
	expect(line).toContain('2 waiting');
	expect(line).toMatch(/<button[^>]*>Start again<\/button>/);
	expect(draw({ brake: on, switch: true })).not.toMatch(/<button/);
});
