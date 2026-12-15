// I-119: back is one round button at the bottom left, and the nav pill sits lower.
// v2 (I-196): back is drawn by the shell's bottom bar (src/lib/shell/BottomBar.svelte), never by a
// view: a detail view hands it over with useShell({ back }); the bar holds back, the pill and the
// aside buttons at the same height and the same distance from the bottom. v3 (I-235): the pill style
// is the one dark control (+layout.svelte), no longer the light translucent card.
import { expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { BACK } from '../src/lib/back';

const read = (f: string) => readFileSync(`src/${f}`, 'utf8');

test('one back button, in the pill style, on every detail view', () => {
	const bar = read('lib/shell/BottomBar.svelte');
	expect(bar).toContain('aria-label={BACK[s.back.to]}');
	for (const line of [
		'position: fixed',
		'bottom: 0.5rem',
		'margin-bottom: var(--pill-safe)',
		'height: var(--pill-height)',
		'class="round control" aria-label={BACK[s.back.to]}'
	])
		expect(bar).toContain(line);
	expect(read('lib/NavPill.svelte')).toContain('<nav class="pill control"');
	expect(existsSync('src/lib/BackButton.svelte')).toBe(false);
	for (const view of ['ArtifactView', 'BrainView']) {
		const source = read(`lib/${view}.svelte`);
		expect(source).toMatch(/back: [^\n]*\{ to: '\w+', onclick: /);
		expect(source).not.toContain('class="back"');
	}
	expect(Object.values(BACK).every((label) => label.startsWith('Back to '))).toBe(true);
});

test('the pill sits low, above the safe area, and the browser test measures it', () => {
	const layout = read('routes/+layout.svelte');
	expect(layout).toContain('--pill-safe: max(0px, calc(env(safe-area-inset-bottom) - 1rem))');
	expect(read('app.html')).toContain('viewport-fit=cover');
	expect(read('lib/shell/BottomBar.svelte')).toContain(
		'bottom: 0.5rem;\n\t\tmargin-bottom: var(--pill-safe)'
	);
	expect(readFileSync('e2e/app.spec.ts', 'utf8')).toContain('back button at 320');
});
