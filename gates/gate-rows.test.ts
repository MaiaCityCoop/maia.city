// G (I-117) A gate list is compact, and a trend never crosses the text. Samuel, 2026-12-08 on an
// iPhone, Skills view: long descriptions filled the screen, and a diagonal line (the trend
// sparkline) crossed each gate's PASS badge. One GateRow lists a gate wherever gates are listed:
// its line is the title, the status and the latest value beside its limit; the description and
// the way into the gate open on tap; the trend sits in its own fixed box that clips what it
// draws, and is drawn only when there is something to see. The e2e run checks the rows at 390 px.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

import { worthDrawing } from '../src/lib/gate-numbers';

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const markup = (src: string) => src.slice(src.indexOf('</script>'), src.indexOf('<style>'));
const style = (src: string) => src.slice(src.indexOf('<style>'));

test('a trend is drawn only when it shows something', () => {
	expect(worthDrawing([])).toBe(false);
	expect(worthDrawing([4, 7])).toBe(false);
	expect(worthDrawing([5, 5, 5, 5])).toBe(false);
	expect(worthDrawing([5, 5, 4])).toBe(true);
	expect(read('src/lib/GateRow.svelte')).toMatch(/worthDrawing\(/);
});

test('one row lists a gate in the Skills view; an intent lists its own in Done when', () => {
	const library = read('src/lib/GateLibrary.svelte');
	expect(library).toMatch(/import GateRow from '\.\/GateRow\.svelte'/);
	expect(markup(library)).toMatch(/<GateRow[\s>]/);
	// I-463: an intent's gate is a proof with one state, its description closed until tapped.
	const list = markup(read('src/lib/DoneWhen.svelte'));
	expect(list).toMatch(/<details\s+class=\{also \? 'proof also' : 'proof'\}(?![^>]*\bopen\b)/);
	const summary = list.match(/<summary class="focus-row">\s*<span class="mark[\s\S]*?<\/summary>/);
	expect(summary?.[0]).toContain('{g.title}');
	expect(summary?.[0]).not.toContain('description');
	for (const view of [
		library,
		read('src/lib/DoneWhen.svelte'),
		read('src/lib/IntentDetail.svelte')
	])
		expect(markup(view)).not.toMatch(/class="spark"|class="desc">\{g\.description/);
});

test('the line is title, status and numbers; the description opens on tap', () => {
	const row = markup(read('src/lib/GateRow.svelte'));
	const summary = row.match(/<summary class="focus-row">([\s\S]*?)<\/summary>/)?.[1] ?? '';
	expect(row).toMatch(/<details class="gate-row"(?![^>]*\bopen\b)/);
	for (const part of [
		'class="title"',
		'class="badge status"',
		'class="big"',
		'class="limit text-xs"'
	])
		expect(summary).toContain(part);
	expect(summary).not.toContain('description');
	expect(row.slice(row.indexOf('</summary>'))).toMatch(/class="desc"[\s\S]*class="open text-sm"/);
});

test('the trend sits in its own fixed box that clips it', () => {
	const css = style(read('src/lib/GateRow.svelte'));
	const box = css.match(/\.trend-box \{([^}]*)\}/)?.[1] ?? '';
	expect(box).toMatch(/width:\s*[\d.]+rem/);
	expect(box).toMatch(/height:\s*[\d.]+rem/);
	expect(box).toMatch(/overflow:\s*hidden/);
	expect(markup(read('src/lib/GateRow.svelte'))).toMatch(
		/class="trend-box"[\s\S]*?<svg[^>]*class="spark"/
	);
});

test('the e2e run checks a Skill list at 390 px', () => {
	const e2e = read('e2e/board.spec.ts');
	expect(e2e).toContain("alice.locator('.list .gate-row .desc').first()).toBeHidden()");
	expect(e2e).toContain("querySelector('.trend-box')");
});
