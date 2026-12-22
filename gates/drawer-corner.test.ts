// I-292: an open drawer's close button sits inside the drawer at its outer bottom corner: the
// right drawer's at the bottom right, the left drawer's at the bottom left (Samuel, 2026-12-10,
// from an iPhone, where the x sat at the right drawer's inner edge beside back, half on the scrim).
// The aside's button no longer slides or bulges while open: it stays the round dark control in its
// own place at the bar's edge, which is the drawer's outer corner, and shows an x. Runs
// drawerToggle and drawerCovers; reads the bar, the shell and the tokens and computes the
// geometry on a 390 px phone.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { drawerCovers, drawerToggle } from '../src/lib/shell/drawer-tab';

const read = (f: string) => readFileSync(`src/${f}`, 'utf8');
const brand = read('lib/brand/brand.css');
const bar = read('lib/shell/BottomBar.svelte');
const shell = read('lib/shell/Shell.svelte');

const PHONE = 390;
const REM = 16;
function px(v: string) {
	const m = /^([\d.]+)(rem|vw|px)$/.exec(v.trim());
	if (!m) return NaN;
	const n = Number(m[1]);
	return m[2] === 'rem' ? n * REM : m[2] === 'vw' ? (n * PHONE) / 100 : n;
}
const tokenValue = (name: string) => brand.match(new RegExp(`--${name}:\\s*([^;]+);`))?.[1] ?? '';
function length(v: string) {
	const m = /^min\(([^,]+),([^)]+)\)$/.exec(v.trim());
	return m ? Math.min(px(m[1]!), px(m[2]!)) : px(v);
}
const drawer = length(tokenValue('drawer-width'));
const pill = px(tokenValue('pill-height'));
/** The bar's inset from each edge on a phone without safe areas: max(0.6rem, env(...)). */
const inset = 0.6 * REM;
const markup = bar.slice(bar.indexOf('</script>'), bar.indexOf('<style>'));
const style = bar.slice(bar.indexOf('<style>'));

test('open, the toggle is the same round control in its place, with an x', () => {
	for (const side of ['left', 'right'] as const) {
		const closed = drawerToggle(side, null);
		const open = drawerToggle(side, side);
		// The same shape and place: no close-tab, no bulge.
		expect(open.class).toBe(closed.class);
		expect(open.class.split(' ')).toEqual(['round', 'control', 'toggle']);
		expect(open.icon).toBe('x');
		expect(closed.icon).toBe(`panel-${side}`);
	}
	// Nothing moves it to the drawer's inner edge.
	expect(style).not.toContain('translateX');
	expect(style).not.toContain('--drawer-width');
	expect(style).not.toContain('close-tab');
	// The drawers' half-circle tabs are gone; the chat keeps its own.
	expect(brand).not.toContain('close-tab');
});

test('it keeps its label, aria-expanded and a 44 px round target', () => {
	expect(markup).toMatch(/aria-label="Navigation"\s+aria-expanded=\{shell\.drawer === 'left'\}/);
	expect(markup).toMatch(/aria-label="Details"\s+aria-expanded=\{shell\.drawer === 'right'\}/);
	expect(pill).toBeGreaterThanOrEqual(44);
	// I-326: a square button is round by the control's pill radius (brand.css), so the
	// bar sets no radius of its own (G-353).
	expect(style).toMatch(
		/\.round \{[^}]*width: var\(--pill-height\);[^}]*height: var\(--pill-height\);/
	);
	expect(style).not.toMatch(/\.round \{[^}]*border-radius/);
	expect(brand).toMatch(/\n\.control \{[^}]*border-radius: var\(--radius-pill\);/);
});

test('each drawer holds its button in its own outer bottom corner', () => {
	// The left aside's button is the first in the start edge; the right one's the end edge's last.
	const start = markup.slice(
		markup.indexOf('<div class="edge start"'),
		markup.indexOf('<div class="center"')
	);
	expect(start.indexOf("drawerToggle('left'")).toBeGreaterThan(-1);
	expect(start.indexOf("drawerToggle('left'")).toBeLessThan(start.indexOf('BACK['));
	expect(markup.slice(markup.indexOf('<div class="edge end"'))).toContain("drawerToggle('right'");
	expect(style).toMatch(/\.end \{\s*justify-content: flex-end;/);
	// Left drawer [0, drawer]: its button at [inset, inset + pill], inside, at the left.
	const left = [inset, inset + pill];
	expect(left[0]!).toBeGreaterThanOrEqual(0);
	expect(left[1]!).toBeLessThanOrEqual(drawer);
	// Right drawer [PHONE - drawer, PHONE]: its button at the right edge, inside.
	const right = [PHONE - inset - pill, PHONE - inset];
	expect(right[0]!).toBeGreaterThanOrEqual(PHONE - drawer);
	expect(right[1]!).toBeLessThanOrEqual(PHONE);
	// No other bar button shows on the open drawer: the pill hides, and back where it would sit on it.
	expect(drawerCovers('left', true)).toEqual({ center: true, back: true });
	expect(drawerCovers('right', true)).toEqual({ center: true, back: true });
	// Alone at the left edge, back stays on the scrim beside the right drawer.
	expect(drawerCovers('right', false).back).toBe(false);
	expect(inset + pill).toBeLessThan(PHONE - drawer);
});

test("the drawer's content keeps clear of the button", () => {
	// The bar's top on the phone (no safe area): 1rem + pill; the drawer's bottom padding is
	// --bar-room + 1rem, and --bar-room is pill + safe area + 2.25rem.
	expect(tokenValue('bar-room')).toBe('calc(var(--pill-height) + var(--pill-safe) + 2.25rem)');
	expect(shell).toMatch(
		/padding: calc\(1rem \+ env\(safe-area-inset-top\)\) 1rem calc\(var\(--bar-room\) \+ 1rem\);/
	);
	expect(pill + 3.25 * REM).toBeGreaterThan(REM + pill);
});
