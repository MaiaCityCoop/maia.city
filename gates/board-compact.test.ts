// I-70: a compact board. Cards are tighter, a title takes at most two lines (I-87: cards show no
// description line at all), and the Live column collapses to a narrow strip with its name and
// count set vertically. Live starts collapsed; a click on its strip opens it, a click on its header closes it, and the
// choice is kept in the browser. Read from the sources, like I-48 (G-67) and I-57 (G-77).
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

const board = readFileSync(new URL('../src/lib/IntentBoard.svelte', import.meta.url), 'utf8');
const script = board.slice(0, board.indexOf('</script>'));
const markup = board.slice(board.indexOf('</script>'), board.indexOf('<style>'));

/** The declarations of the first top-level rule whose selector is exactly `sel`. */
function rule(sel: string) {
	const style = board.slice(board.indexOf('<style>'));
	const esc = sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	return style.match(new RegExp(`\\n\\t${esc} \\{([^}]*)\\}`))?.[1] ?? '';
}
const decl = (body: string, prop: string) =>
	body.match(new RegExp(`(?:^|\\s)${prop}:\\s*([^;]+);`))?.[1].trim();
const rem = (v: string | undefined) => Number(/^([\d.]+)rem$/.exec(v ?? '')?.[1] ?? NaN);

test('a title takes at most two lines', () => {
	const title = rule('.title');
	expect(decl(title, '-webkit-line-clamp')).toBe('2');
	expect(decl(title, 'line-clamp')).toBe('2');
	expect(decl(title, 'overflow')).toBe('hidden');
});

test('cards are compact: little padding and space between them', () => {
	const card = rule('.card');
	const [vertical] = (decl(card, 'padding') ?? '').split(/\s+/);
	expect(rem(vertical)).toBeLessThanOrEqual(0.35);
	expect(rem(decl(card, 'margin-bottom'))).toBeLessThanOrEqual(0.25);
});

test('the Live column collapses to a narrow vertical strip, collapsed by default and remembered', () => {
	// A collapsed Live column takes a narrow strip of the grid; open, it is as wide as the rest.
	expect(decl(rule('.board'), 'grid-template-columns')).toBe('repeat(5, minmax(150px, 1fr))');
	expect(decl(rule('.board:has(> .collapsed)'), 'grid-template-columns')).toBe(
		'repeat(4, minmax(150px, 1fr)) 2.4rem'
	);
	expect(markup).toMatch(/class:collapsed=\{s === 'live' && !liveOpen\}/);
	// Collapsed: a strip button with name and count set vertically, and no cards.
	expect(markup).toMatch(/<button[^>]*class="strip"[^>]*aria-expanded=\{false\}/);
	expect(decl(rule('.strip'), 'writing-mode')).toBe('vertical-rl');
	expect(markup).toMatch(/\{#if s === 'live' && !liveOpen\}[\s\S]*class="strip"[\s\S]*\{:else\}/);
	// Open: its header closes it again.
	expect(markup).toMatch(/aria-expanded=\{true\}[^>]*onclick=\{\(\) => setLive\(false\)\}/);
	// Collapsed unless the browser remembers it open.
	expect(script).toMatch(/let liveOpen = \$state\(false\)/);
	expect(script).toMatch(/localStorage\.getItem\(LIVE_KEY\) === 'open'/);
	expect(script).toMatch(/localStorage\.setItem\(LIVE_KEY, /);
});
