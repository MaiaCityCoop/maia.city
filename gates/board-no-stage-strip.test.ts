// G (I-80) The board has no stage strip. Samuel, 2026-12-07: the numbered strip above the columns
// (01 Idea ... 08 Live, each with its count) repeats every column's own icon, name and count. It is
// gone; the columns keep their headers, the collapsed Live strip keeps its count, the decision box
// stays, and the sync state stays readable as data-status, now on each column (e2e reads it).
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { columnOf, COLUMNS, COLUMN_LABEL } from '../src/lib/stages';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const board = read('../src/lib/IntentBoard.svelte');
const markup = board.slice(board.indexOf('</script>'), board.indexOf('<style>'));
const style = board.slice(board.indexOf('<style>'));

test('no stage strip above the columns', () => {
	expect(markup).not.toContain('class="pipeline"');
	expect(markup).not.toMatch(/class="step"/);
	expect(style).not.toMatch(/\.pipeline\b/);
	expect(read('../e2e/board.spec.ts')).not.toContain('.pipeline');
});

test('the columns keep their icon, name and count; Live keeps its count when collapsed', () => {
	expect(markup).toMatch(
		/<header[^>]*>[\s\S]*?<Icon name=\{s\}[\s\S]*?COLUMN_LABEL\[s\][\s\S]*?class="n"/
	);
	expect(markup).toMatch(/class="strip"[\s\S]*?class="n">\{inColumn\(s\)\.length\}/);
	expect(markup).toContain('class="decisions"');
});

test('the sync state is still readable, on each column', () => {
	expect(markup).toMatch(/<section\s+class="column"[^>]*data-status=\{board\.status\}/);
});

test('header counts follow snapshot phase once per intent and exclude archived work', () => {
	const intents = [
		...['verifying', 'deploying', 'ready to sign', 'live'].map((phase) => ({
			state: 'working' as const,
			phase
		})),
		{ state: 'live' as const },
		{ state: 'archived' as const },
		{ state: 'defined' as const },
		{ state: 'idea' as const }
	];
	const counts = (claimed: boolean) => {
		const groups = intents.map((i) => columnOf(i, claimed));
		return COLUMNS.map((column) => [
			COLUMN_LABEL[column],
			groups.filter((group) => group === column).length
		]);
	};
	expect(counts(false)).toEqual([
		['Ideas', 1],
		['Building', 1],
		['Verifying', 1],
		['Proposal', 1],
		['Shipping', 1],
		['Live', 2]
	]);
	expect(counts(true)).toEqual([
		['Ideas', 0],
		['Building', 2],
		['Verifying', 1],
		['Proposal', 1],
		['Shipping', 1],
		['Live', 2]
	]);
});
