// I-257: on a phone an open drawer hides the nav pill, keeps its close button in its corner and is a
// little wider (Samuel, 2026-12-10, from I-254's detail on an iPhone). On the shell's drawer layout
// (max-width 1023px), while a drawer is open the bar's centre (the nav pill) is hidden; back hides
// only where it would sit on the open drawer; the drawer takes 80-88% of a 390 px phone and
// still leaves the scrim to tap; and on that phone the close button, in the drawer's outer bottom
// corner (I-292), touches no other button of the bar. Runs drawerCovers, the rule the bar hides by; reads the bar and the
// tokens from the sources and computes the geometry from them.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { drawerCovers } from '../src/lib/shell/drawer-tab';

const read = (f: string) => readFileSync(`src/${f}`, 'utf8');
const brand = read('lib/brand/brand.css');
const bar = read('lib/shell/BottomBar.svelte');

const PHONE = 390;
const REM = 16;
/** A CSS length of the tokens in px on the phone: rem, vw or px. */
function px(v: string) {
	const m = /^([\d.]+)(rem|vw|px)$/.exec(v.trim());
	if (!m) return NaN;
	const n = Number(m[1]);
	return m[2] === 'rem' ? n * REM : m[2] === 'vw' ? (n * PHONE) / 100 : n;
}
const tokenValue = (name: string) => brand.match(new RegExp(`--${name}:\\s*([^;]+);`))?.[1] ?? '';
/** `min(a, b)` of plain lengths, or a plain length. */
function length(v: string) {
	const m = /^min\(([^,]+),([^)]+)\)$/.exec(v.trim());
	return m ? Math.min(px(m[1]!), px(m[2]!)) : px(v);
}
const drawer = length(tokenValue('drawer-width'));
const pill = px(tokenValue('pill-height'));
/** The bar's inset from each edge on a phone without safe areas: max(0.6rem, env(...)). */
const inset = 0.6 * REM;

/** The narrow-screen part of the bar's style. */
const narrow = bar.slice(bar.indexOf('@media (max-width: 1023px)'));

test('the drawer is a little wider: 80-88% of a 390 px phone, the scrim still tappable', () => {
	expect(drawer / PHONE).toBeGreaterThanOrEqual(0.8);
	expect(drawer / PHONE).toBeLessThanOrEqual(0.88);
	// The scrim left beside the drawer is at least one tap target wide.
	expect(PHONE - drawer).toBeGreaterThanOrEqual(pill);
});

test('while a drawer is open the nav pill is hidden, and only on the drawer layout', () => {
	for (const hasLeft of [false, true]) {
		expect(drawerCovers(null, hasLeft).center).toBe(false);
		expect(drawerCovers('left', hasLeft).center).toBe(true);
		expect(drawerCovers('right', hasLeft).center).toBe(true);
	}
	expect(bar).toContain('const covers = $derived(drawerCovers(shell.drawer, !!s.left));');
	expect(bar).toContain('<div class="center" class:covered={covers.center}>');
	// Hidden in place (the toggles keep their places), and only on the drawer layout.
	expect(narrow).toMatch(/\.covered,\s*\.back-covered > :not\(\.toggle\) \{\s*visibility: hidden;/);
	const wide = bar.slice(bar.indexOf('<style>'), bar.indexOf('@media (max-width: 1023px)'));
	expect(wide).not.toContain('covered');
});

test('back hides only where it would sit on the open drawer', () => {
	// Closed, nothing is covered.
	expect(drawerCovers(null, true).back).toBe(false);
	// On the left drawer, always.
	expect(drawerCovers('left', false).back).toBe(true);
	expect(drawerCovers('left', true).back).toBe(true);
	// On the right drawer, alone at the edge it stays where it is ...
	expect(drawerCovers('right', false).back).toBe(false);
	// ... and second, after the left aside's button, it would sit on the drawer, so it hides.
	expect(drawerCovers('right', true).back).toBe(true);
	const second = [inset + pill + 0.5 * REM, inset + 2 * pill + 0.5 * REM];
	expect(second[1]!).toBeGreaterThan(PHONE - drawer);
	expect(bar).toContain('<div class="edge start" class:back-covered={covers.back}>');
	// Back is the start edge's button that is not the aside's toggle.
	expect(bar).toMatch(/class="round control" aria-label=\{BACK\[s\.back\.to\]\}/);
});

test("on a phone the close button sits in the drawer's outer corner and touches no other button", () => {
	// I-292: the right drawer's button at the screen's right edge, inside the drawer; back at the
	// left edge, on the scrim.
	const rightButton = [PHONE - inset - pill, PHONE - inset];
	const back = [inset, inset + pill];
	expect(rightButton[0]!).toBeGreaterThanOrEqual(PHONE - drawer);
	expect(rightButton[0]!).toBeGreaterThan(back[1]!);
	// The left drawer's button at the left edge, inside the drawer; the right aside's button at the
	// right edge, on the scrim.
	const leftButton = [inset, inset + pill];
	expect(leftButton[1]!).toBeLessThanOrEqual(drawer);
	expect(leftButton[1]!).toBeLessThan(rightButton[0]!);
	expect(rightButton[0]!).toBeGreaterThanOrEqual(drawer);
	// The pill is hidden while the drawer is open, so nothing covers either button.
});
