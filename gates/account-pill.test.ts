// The account lives in the bottom nav pill. Samuel, 2026-12-07: the top bar carried
// 'Samuel · admin' and Sign out while the pill's right wing showed initials that did nothing.
// Now the top bar holds neither; the pill's right wing is a button with the signed-in person's
// initial that opens a small menu above it (name, role, Sign out), closed by Escape or a click
// outside and kept inside the screen. v3 (Samuel 2026-12-09: "ensure every view has the
// navPill bottom center ui, so we can always get back to home"): every signed-in view has the
// pill, travelers' journey and membership included; it is drawn once, after the view chain, so no
// view can lose it; the traveler-only 'Signed in as' line is gone. The star stays the admins'.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

const page = readFileSync('src/routes/+page.svelte', 'utf8');
const pill = readFileSync('src/lib/NavPill.svelte', 'utf8');
const header = page.slice(page.indexOf('<header>'), page.indexOf('</header>'));

test('the top bar no longer shows the name, the role or Sign out', () => {
	expect(header).not.toContain('class="who"');
	expect(header).not.toMatch(/Sign out/);
	expect(header).not.toMatch(/onclick=\{signOut\}/);
});

test("the pill's right wing is the account button with the person's initial", () => {
	expect(pill).toMatch(/me\.name\.trim\(\)\[0\]/);
	expect(pill).toMatch(/aria-label=\{`Account: \$\{me\.name\}`\}/);
	expect(pill).toMatch(/aria-haspopup="menu"/);
	expect(pill).toMatch(/aria-expanded=\{open\}/);
});

test('the menu shows name and role, signs out, closes on Escape or outside, stays on screen', () => {
	const menu = pill.slice(pill.search(/<div\s+class="account\b[^"]*"\s+role="menu"/));
	expect(menu).toMatch(/\{me\.name\}/);
	expect(menu).toMatch(/\{me\.role\}/);
	expect(menu).toMatch(/role="menuitem"[^>]*onclick=\{onSignOut\}[^>]*>\s*Sign out\s*</);
	expect(pill).toMatch(/e\.key === 'Escape'/);
	expect(pill).toMatch(/onpointerdown=\{outside\}/);
	expect(pill).toMatch(/window\.innerWidth - w - MARGIN/);
	expect(pill).toMatch(/b\.left \+ b\.width \/ 2 - w \/ 2/);
});

test('every signed-in view has the pill, drawn once after the view chain', () => {
	expect(page.match(/<NavPill\b/g)).toHaveLength(1);
	const at = page.indexOf('<NavPill');
	// After the last view of the chain closes, so every branch (journey, travelers, admins) gets it.
	const chainEnd = page.lastIndexOf('{/if}', at);
	expect(page.indexOf('<Auth onSignedIn={loadMe}')).toBeLessThan(chainEnd);
	const guard = page.slice(page.lastIndexOf('{#if', at), at);
	expect(guard).toMatch(/\{#if me && !loading && !handoffTo\}/);
	expect(page.slice(at, page.indexOf('/>', at))).toMatch(/onSignOut=\{signOut\}/);
	expect(page.slice(at, page.indexOf('/>', at))).toMatch(
		/onHome=\{\(\) => go\(\{ v: 'home' \}\)\}/
	);
	// One way to sign out: the pill's account menu, never a line under the journey.
	expect(page).not.toMatch(/class="leave"/);
	expect(page.match(/onclick=\{signOut\}/g) ?? []).toHaveLength(0);
});
