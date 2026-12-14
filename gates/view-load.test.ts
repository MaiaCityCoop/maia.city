// I-474: a view whose file cannot load says so and offers a retry, instead of breaking the app.
// Views fetched when opened (their own chunk) go through one component, LazyView. Offline, or in
// a tab that was open across a release (the old file answers 404), it shows what failed and a
// "Try again". The retry asks SvelteKit for a new version first: after a release the old file can
// never load again, so it loads the page fresh, by the same rule as a navigation (release.ts),
// never while the chat would lose what is typed; otherwise it fetches the file again.
import { afterAll, expect, test } from 'bun:test';
import { mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { compile } from 'svelte/compiler';
import { render } from 'svelte/server';
import { retryView } from '../src/lib/release';

const root = join(import.meta.dir, '..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');

function svelteFiles(dir: string): string[] {
	return readdirSync(join(root, dir)).flatMap((name) => {
		const path = join(dir, name);
		if (statSync(join(root, path)).isDirectory()) return svelteFiles(path);
		return path.endsWith('.svelte') ? [path] : [];
	});
}

test('no view is fetched by a bare {#await import()}: every one goes through LazyView', () => {
	const files = [...svelteFiles('src/routes'), ...svelteFiles('src/lib')];
	// Every dynamic import() in a component is the load of a LazyView, nothing else.
	const bare = files.flatMap((f) =>
		[...read(f).matchAll(/([\s\S]{0,30})\bimport\s*\(/g)]
			.filter((m) => !/<LazyView\s+load=\{\(\) => $/.test(m[1]))
			.map((m) => `${f}: ${m[0]}`)
	);
	expect(bare).toEqual([]);
	const page = read('src/routes/+page.svelte');
	for (const view of [
		'Journey',
		'Profile',
		'Membership',
		'GameScreen',
		'Identities',
		'BrainView',
		'Flows',
		'Inbox',
		'StoriesView',
		'IntentBoard'
	])
		expect(page).toMatch(
			new RegExp(`<LazyView\\s+load=\\{\\(\\) => import\\('#lib/${view}\\.svelte'\\)\\}`)
		);
	expect(read('src/lib/BrainView.svelte')).toMatch(
		/<LazyView load=\{\(\) => import\('\.\/BrainGraph\.svelte'\)\}/
	);
});

test('LazyView has a failure path: it says what failed and offers a retry', () => {
	const lazy = read('src/lib/LazyView.svelte');
	expect(lazy).toMatch(/\{:catch\b/);
	const failed = lazy.slice(lazy.indexOf('{:catch'), lazy.indexOf('{/await}'));
	expect(failed).toMatch(/role="alert"/);
	expect(failed).toMatch(/<button type="button" onclick=\{retry\}>Try again<\/button>/);
	// The wiring: a retry asks for a new version, re-runs the import (attempt is read by the
	// derived promise), reloads only through retryView, and reads the page's busy state.
	expect(lazy).toMatch(/retryView\(\{[^}]*check: \(\) => updated\.check\(\)/);
	expect(lazy).toMatch(/reload: \(\) => location\.reload\(\)/);
	expect(lazy).toMatch(/again: \(\) => attempt\+\+/);
	expect(lazy).toMatch(/\$derived\.by\(\(\) => \{\s*void attempt;\s*return load\(\);/);
	expect(lazy).toMatch(/const busy = reloadBusy\(\);/);
	expect(lazy).toMatch(/\bbusy,\n/);
	expect(lazy.match(/location\.reload/g)).toHaveLength(1);
	// Drawn by the page's children, or else as the loaded component with its props.
	expect(lazy).toMatch(
		/\{#if children\}\s*\{@render children\(loaded\.default\)\}\s*\{:else\}\s*<loaded\.default \{\.\.\.props/
	);
	// A release blocked by the open chat says how out: close the chat.
	expect(failed).toMatch(/\{#if updated\.current && busy\(\)\}[\s\S]*Close the chat/);
	// The page hands in the chat as what a reload would lose.
	expect(read('src/routes/+page.svelte')).toMatch(/setReloadBusy\(\(\) => chatOpen\)/);
});

test('the retry: a new release loads the page fresh, otherwise the file is fetched again', async () => {
	// What SvelteKit's version check answers: a new release, the same one, or no answer (offline).
	const answers = (updated: boolean) => () => Promise.resolve(updated);
	const offline = () => Promise.reject(new Error('offline'));
	const run = async (o: { check: () => Promise<boolean>; busy?: boolean }) => {
		const did: string[] = [];
		await retryView({
			check: o.check,
			busy: () => o.busy ?? false,
			reload: () => did.push('reload'),
			again: () => did.push('again')
		});
		return did;
	};
	// A release came out: the old file is gone, so only a fresh page can show the view.
	expect(await run({ check: answers(true) })).toEqual(['reload']);
	// Same release (offline a moment, a blip): fetch the file again.
	expect(await run({ check: answers(false) })).toEqual(['again']);
	// The check itself failed (offline): fetch again, never a reload into an offline error page.
	expect(await run({ check: offline })).toEqual(['again']);
	// The chat is open: never lose what is typed; fetch again and keep saying so.
	expect(await run({ check: answers(true), busy: true })).toEqual(['again']);
	// The chat opened while the check ran: still never a reload over it.
	let open = false;
	const did: string[] = [];
	await retryView({
		check: () => {
			open = true;
			return Promise.resolve(true);
		},
		busy: () => open,
		reload: () => did.push('reload'),
		again: () => did.push('again')
	});
	expect(did).toEqual(['again']);
});

const dir = join(root, 'node_modules/.cache/gate-view-load');
afterAll(() => rmSync(dir, { recursive: true, force: true }));

test('while the file loads, LazyView says so', async () => {
	mkdirSync(dir, { recursive: true });
	const file = join(dir, `LazyView-${process.pid}.js`);
	const source = read('src/lib/LazyView.svelte')
		// The server render has no SvelteKit app around it.
		.replace(
			/import \{ updated \} from '\$app\/state';/,
			'const updated = { current: false, check: () => Promise.resolve(false) };'
		)
		.replace(/from '\.\/release(\.ts)?'/, `from '${join(root, 'src/lib/release.ts')}'`);
	writeFileSync(file, compile(source, { generate: 'server', filename: 'LazyView.svelte' }).js.code);
	const LazyView = (await import(file)).default;
	const html = render(LazyView, {
		props: { load: () => new Promise(() => {}), children: () => {} },
		context: new Map()
	}).body;
	expect(html).toMatch(/role="status"/);
	expect(html).toContain('Loading…');
});
