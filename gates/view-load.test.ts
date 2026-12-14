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
	const bare = files.filter((f) => /\{#await\s+import\(/.test(read(f)));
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
			new RegExp(`<LazyView load=\\{\\(\\) => import\\('#lib/${view}\\.svelte'\\)\\}`)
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
	expect(lazy).toMatch(/retryView\(/);
	expect(lazy).toMatch(/updated\.check\(\)/);
});

test('the retry: a new release loads the page fresh, otherwise the file is fetched again', async () => {
	const run = async (o: { check: () => Promise<boolean>; busy?: boolean }) => {
		const did: string[] = [];
		await retryView({
			check: o.check,
			busy: o.busy ?? false,
			reload: () => did.push('reload'),
			again: () => did.push('again')
		});
		return did;
	};
	// A release came out: the old file is gone, so only a fresh page can show the view.
	expect(await run({ check: async () => true })).toEqual(['reload']);
	// Same release (offline a moment, a blip): fetch the file again.
	expect(await run({ check: async () => false })).toEqual(['again']);
	// The check itself failed (offline): fetch again, never a reload into an offline error page.
	expect(
		await run({
			check: async () => {
				throw new Error('offline');
			}
		})
	).toEqual(['again']);
	// The chat is open: never lose what is typed; fetch again and keep saying so.
	expect(await run({ check: async () => true, busy: true })).toEqual(['again']);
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
			'const updated = { current: false, check: async () => false };'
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
