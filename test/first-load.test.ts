// I-116: the first-load gate counts the scripts a page preloads, not the ones it fetches later.
import { expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { firstLoad } from '../scripts/first-load';

test('the scripts named as modulepreload, once each, whatever the attribute order', () => {
	const html = `
		<link href="./_app/immutable/entry/start.a.js" rel="modulepreload">
		<link rel="modulepreload" href="/_app/immutable/nodes/2.b.js">
		<link rel="modulepreload" href="./_app/immutable/entry/start.a.js">
		<link rel="stylesheet" href="./_app/immutable/assets/0.c.css">
		<link rel="preload" href="./_app/immutable/chunks/late.js" as="script">
		<script>import("./_app/immutable/nodes/9.lazy.js")</script>`;
	expect(firstLoad(html)).toEqual([
		'_app/immutable/entry/start.a.js',
		'_app/immutable/nodes/2.b.js'
	]);
	expect(firstLoad('<p>no scripts</p>')).toEqual([]);
});

/** The files a page loads with it: what it imports, and what those import, but not import(). */
function loadedWith(entry: string) {
	const seen = new Set<string>();
	const visit = (file: string) => {
		if (seen.has(file)) return;
		seen.add(file);
		const text = readFileSync(file, 'utf8');
		for (const [, what, from] of text.matchAll(
			/^\s*(?:import|export)\s+(?!type\b)([^;'"]*?from\s+)?['"]((?:\.|#lib)[^'"]*)['"]/gm
		)) {
			// Types alone load nothing.
			const names = /^\{([\s\S]*)\}\s*from/.exec(what ?? '')?.[1];
			if (names?.split(',').every((n) => !n.trim() || /^\s*type\s/.test(n))) continue;
			const base = from!.startsWith('#lib')
				? from!.replace('#lib', 'src/lib')
				: join(dirname(file), from!);
			const path = [base, `${base}.ts`, `${base}/index.ts`].find(
				(p) => /\.(ts|svelte)$/.test(p) && existsSync(p)
			);
			if (path) visit(path);
		}
	};
	visit(entry);
	return seen;
}

test('the intent page comes with the app: no file of its own can be missing when it is opened', () => {
	// I-463: as its own file, opening an intent offline or across a release broke the whole app.
	const page = readFileSync('src/routes/+page.svelte', 'utf8');
	expect(page).not.toMatch(/import\(\s*['"][^'"]*IntentDetail/);
	const first = loadedWith('src/routes/+page.svelte');
	for (const file of ['IntentDetail', 'DoneWhen', 'Question', 'IntentNotes'])
		expect([...first]).toContain(`src/lib/${file}.svelte`);
});

test("a view of its own file leaves nothing behind: the router does not load the Brain's code", () => {
	const first = [...loadedWith('src/routes/+page.svelte')];
	expect(first).toContain('src/lib/views.ts');
	expect(first.filter((f) => /\/brain\.ts$|\/Brain[A-Z]/.test(f))).toEqual([]);
});
