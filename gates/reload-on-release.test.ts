// An open tab notices a new release and switches to it. SvelteKit itself detects a new
// version (`updated` from $app/state: a poll of _app/version.json, and a check when the tab
// regains focus); the app polls every minute instead of the default hour. Because the app moves
// between views with history.pushState, SvelteKit never sees a navigation it could turn into a
// full load, so the app does it: once a new version is out, the next in-app navigation loads the
// page fresh, and a tab in the background reloads while nobody looks. Never while the avenMAIA
// chat is open, so a half-written message is not lost.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { shouldReload } from '../src/lib/release';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('SvelteKit polls for a new version every minute at most', () => {
	const vite = read('../vite.config.ts');
	const poll = /version:\s*\{[^}]*pollInterval:\s*([\d_]+)/.exec(vite)?.[1];
	expect(poll).toBeDefined();
	const ms = Number(poll!.replaceAll('_', ''));
	expect(ms).toBeGreaterThan(0);
	expect(ms).toBeLessThanOrEqual(60_000);
});

test('the rule: reload on a navigation or in the background, once a new version is out, never mid-chat', () => {
	const at = (o: Partial<Parameters<typeof shouldReload>[0]>) =>
		shouldReload({ updated: true, hidden: false, navigating: false, busy: false, ...o });
	expect(at({ navigating: true })).toBe(true);
	expect(at({ hidden: true })).toBe(true);
	// Someone is looking and not moving: leave the page alone.
	expect(at({})).toBe(false);
	// No new version: never.
	expect(at({ updated: false, navigating: true })).toBe(false);
	expect(at({ updated: false, hidden: true })).toBe(false);
	// The chat is open: never.
	expect(at({ busy: true, navigating: true })).toBe(false);
	expect(at({ busy: true, hidden: true })).toBe(false);
});

test('the page applies it: navigation loads fresh, a hidden tab reloads', () => {
	const page = read('../src/routes/+page.svelte');
	expect(page).toMatch(/import \{[^}]*\bupdated\b[^}]*\} from '\$app\/state'/);
	expect(page).toMatch(/import \{[^}]*\bshouldReload\b[^}]*\} from '#lib\/release(\.ts)?'/);
	// In go(): a full load of the new URL instead of pushState when the rule says so.
	const go = page.slice(page.indexOf('function go('), page.indexOf('history.pushState'));
	expect(go).toMatch(/shouldReload\(\{[^}]*navigating: true[^}]*\}\)/);
	expect(go).toMatch(/location\.assign\(url\)/);
	// In the background: on visibility changes and when the new version is found while hidden.
	expect(page).toMatch(/visibilitychange/);
	expect(page).toMatch(/hidden: document\.hidden/);
	expect(page).toMatch(/location\.reload\(\)/);
	// The chat counts as busy.
	expect(page).toMatch(/busy: chatOpen/);
});
