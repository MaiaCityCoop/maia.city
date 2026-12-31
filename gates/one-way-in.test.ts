// One way in. Samuel 2026-12-08: the top tab bar goes; every app opens from the
// Dashboard, and the nav pill's home button leads back to it. src/lib/apps.ts is the one registry
// of the apps: the Dashboard draws a card for each app the person may open, so a new view cannot
// ship without a way in, and no second menu exists anywhere. Samuel, on the trace: the tiles are
// compact (icon, title, one count line) in a responsive grid, so many more fit. They are
// bento cards in three sizes, set per app in the registry.
import { readRoute } from '../src/lib/views';
import { Glob } from 'bun';
import { expect, test } from 'bun:test';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { APPS, appsFor, EXCEPTIONS, PARKED } from '../src/lib/apps';

const root = new URL('../', import.meta.url).pathname;
const read = (path: string) => readFileSync(join(root, path), 'utf8');
const markup = (src: string) =>
	src.includes('</script>')
		? src.slice(src.indexOf('</script>'), src.indexOf('<style>') >>> 0)
		: src;
const page = read('src/routes/+page.svelte');

function pageViews() {
	return [...new Set([...markup(page).matchAll(/\bview === '([a-z]+)'/g)].map((m) => m[1]))];
}
test('app links, selections and fallback routes resolve through one registry', () => {
	for (const v of [...APPS.map((a) => a.view), ...Object.keys(EXCEPTIONS)]) {
		// Levels 3 to 5 are parked: their addresses lead home until they are taken off the list.
		expect<string>(readRoute('?v=' + v).v, v).toBe(PARKED.includes(v) ? 'home' : v);
		expect(pageViews()).toContain(v);
	}
	for (const v of ['toString', 'constructor', '__proto__', 'unknown'])
		expect(readRoute('?v=' + v).v).toBe('home');
	expect(readRoute('?r=doc').v).toBe('artifacts');
	expect(readRoute('?v=identities&p=author').p).toBe('author');
	expect(readRoute('?v=inbox&m=m1')).toMatchObject({ v: 'inbox', m: 'm1' });
	const changes: string[] = [];
	expect(
		readRoute('?v=content&c=x', (q) => {
			changes.push(q);
		})
	).toMatchObject({ v: 'stories', c: 'x' });
	expect(changes).toEqual(['?v=stories&c=x']);
});
/** Views that are not apps: apps.ts names them, the Dashboard itself, the citizens' game
 *  (reached from Citizenship), the journey to it (both parked) and your own
 *  profile (reached from the account menu). One list, read here, not a copy. */
const NOT_APPS: string[] = Object.keys(EXCEPTIONS);

test('no tab bar: the page and its views have no Main nav and no tab buttons', () => {
	const shown = markup(page);
	expect(shown).not.toContain('aria-label="Main"');
	expect(shown).not.toMatch(/class:on=\{view === /);
	// The header keeps the brand and nothing to navigate with. It is the shell's top bar.
	const shell = read('src/lib/shell/Shell.svelte');
	const header = shell.slice(shell.indexOf('<header class="top'), shell.indexOf('</header>'));
	expect(header).toContain('<Logo ');
	expect(header).not.toMatch(/<nav\b|<button\b|go\(/);
	// Only the nav pill is a nav; no other view draws a second menu.
	for (const f of readdirSync(join(root, 'src/lib')).filter((f) => f.endsWith('.svelte'))) {
		if (f === 'NavPill.svelte') continue;
		expect(markup(read(`src/lib/${f}`)), f).not.toMatch(/<nav aria-label="(Main|Apps|Tabs)"/);
	}
});

test('every view the page routes to is an app in the registry, or a named exception', () => {
	const views = pageViews();
	expect(views.length).toBeGreaterThanOrEqual(8);
	for (const v of views.filter((v) => !NOT_APPS.includes(v)))
		expect(
			APPS.map((a) => a.view as string),
			`no app for ?v=${v}`
		).toContain(v);
	// And every app is routed, so its deep link (?v=<view>) still opens it.
	for (const a of APPS) expect(views, `?v=${a.view} is not routed`).toContain(a.view);
});

test('the Dashboard draws one card per app the person may open, for their role', () => {
	const admin = appsFor('admin').map((a) => a.view);
	expect(PARKED).toEqual(['membership', 'game', 'journey']);
	expect(admin).toEqual(APPS.map((a) => a.view).filter((v) => !PARKED.includes(v)));
	const traveler = appsFor('traveler').map((a) => a.view);
	expect(traveler).toEqual([]);
	for (const v of ['members', 'artifacts', 'stories', 'inbox']) expect(traveler).not.toContain(v);
	// The cards come from the registry, never a hand-kept list.
	const dash = read('src/lib/Dashboard.svelte');
	expect(dash).toContain("from './apps'");
	expect(markup(dash)).toMatch(/\{#each apps as app \(app\.view\)\}/);
	expect(markup(dash)).toMatch(/onclick=\{\(\) => onGo\(app\.view\)\}/);
	expect(dash).toMatch(/appsFor\(role\)/);
	expect(markup(page)).toMatch(/<Dashboard role=\{me\.role\} onGo=\{\(v\) => go\(\{ v \}\)\} \/>/);
	// Each title says what the card opens.
	for (const a of APPS) expect(a.title.length).toBeGreaterThan(2);
});

test('the front page is a welcome and the way in; nominating a founder is for agents only', () => {
	const shown = markup(page);
	expect(shown).toMatch(/\{#if !me && !handoffTo\}\s*<Landing onEnter=/);
	expect(shown).toContain('<Auth onSignedIn={signedIn} />');
	// The operations stay (api/ops/league.ts); no page, address or button leads to them.
	for (const gone of ['league', 'nominate', 'signin'])
		expect<string>(readRoute('?v=' + gone).v, gone).toBe('home');
	expect(existsSync('src/routes/league')).toBe(false);
	for (const file of new Glob('src/**/*.{svelte,ts}').scanSync('.'))
		expect(readFileSync(file, 'utf8'), file).not.toContain('league.nominate');
});

test('the home button always leads to the Dashboard; back still works inside an app', () => {
	const shown = markup(page);
	expect(shown).toMatch(/<NavPill[\s\S]*?onHome=\{\(\) => go\(\{ v: 'home' \}\)\}/);
	expect(shown).toMatch(/\{:else if view === 'home'\}\s*<Dashboard /);
	// An unknown or empty ?v= lands on the Dashboard.
	expect(page).toMatch(/: 'home',\n/);
	// The detail views keep their back button to their app.
	for (const f of ['ArtifactView', 'StoryPage'])
		expect(read(`src/lib/${f}.svelte`), f).toMatch(/back: [^\n]*\{ to: '\w+', onclick: /);
});

test('each registered app has its card on the grid, sized by the registry', () => {
	// The compact uniform tile became a bento card (gates/dashboard-bento.test.ts holds
	// its look and the grid); this gate keeps every app reachable through exactly one card.
	const shown = markup(read('src/lib/Dashboard.svelte'));
	const card = shown.slice(shown.indexOf('{#each apps as app'), shown.lastIndexOf('{/each}'));
	expect(card).toMatch(/<Icon name=\{app\.icon\}/);
	expect(card).toMatch(/<span class="title">\{app\.title\}<\/span>/);
	expect(card).toMatch(/<Card\s+as="button"\s+class=\{\['tile', app\.size,/);
	expect(new Set(APPS.map((a) => a.view)).size).toBe(APPS.length);
	for (const a of APPS) {
		expect(a.icon, a.view).toBeTruthy();
		expect(['feature', 'wide', 'small'], a.view).toContain(a.size);
	}
});
