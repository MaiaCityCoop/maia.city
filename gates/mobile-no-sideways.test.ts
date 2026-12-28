// No view pans sideways on a phone, and progress is a line. Samuel, 2026-12-08, on an
// iPhone: after scrolling down a page could be panned left and right (the nav tabs and the content
// were wider than the screen). Every route is drawn inside one container that is never wider than
// the screen and clips sideways overflow; there are no nav tabs to widen it (the Dashboard's
// tiles wrap); progress is one line component. The e2e run checks every view at 390 px, at the
// top and scrolled to the bottom; this gate fails when a view bypasses the container.
import { expect, test } from 'bun:test';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { compile } from 'svelte/compiler';
import { render } from 'svelte/server';

const root = new URL('../', import.meta.url).pathname;
const read = (path: string) => readFileSync(join(root, path), 'utf8');
const markup = (src: string) => src.slice(src.indexOf('</script>'), src.indexOf('<style>'));
const style = (src: string) => src.slice(src.indexOf('<style>'));

function files(dir: string): string[] {
	return readdirSync(join(root, dir), { withFileTypes: true }).flatMap((e) =>
		e.isDirectory() ? files(`${dir}/${e.name}`) : [`${dir}/${e.name}`]
	);
}

test('one container: the root layout draws every route inside .page', () => {
	const layout = read('src/routes/+layout.svelte');
	expect(markup(layout)).toMatch(/<div class="page">\s*\{@render children\(\)\}[\s\S]*<\/div>\s*$/);
	const routes = files('src/routes');
	// No second layout and no layout reset (+page@, +layout@) can draw a view outside it.
	expect(routes.filter((f) => /\+layout.*\.svelte$/.test(f))).toEqual([
		'src/routes/+layout.svelte'
	]);
	expect(routes.filter((f) => f.includes('@'))).toEqual([]);
	expect(routes.filter((f) => f.endsWith('+page.svelte')).length).toBeGreaterThan(1);
	// No other file draws a page wrapper of its own.
	const wrappers = files('src')
		.filter((f) => f.endsWith('.svelte') && f !== 'src/routes/+layout.svelte')
		.filter((f) => /<div class="page"/.test(read(f)));
	expect(wrappers).toEqual([]);
});

test('the container is never wider than the screen and clips sideways overflow', () => {
	const css = style(read('src/routes/+layout.svelte'));
	expect(css).toMatch(/\n\t\.page \{[^}]*max-width:\s*100vw/);
	expect(css).toMatch(/\n\t\.page \{[^}]*overflow-x:\s*clip/);
	expect(css).toMatch(/\.page > :global\(main\) \{[^}]*min-width:\s*0/);
});

test('no tab bar widens the page; the Dashboard tiles wrap to the screen', () => {
	// The header tabs are gone; the tiles sit in a grid that fits as many as the width holds.
	expect(markup(read('src/routes/+page.svelte'))).not.toMatch(/<nav\b/);
	const css = style(read('src/lib/Dashboard.svelte'));
	expect(css).toMatch(/\n\t\.grid\s*\{[^}]*repeat\(auto-fill, minmax\(min\([^)]+\), 1fr\)\)/);
	expect(css).toMatch(/\n\t\.grid :global\(\.tile\) \{[^}]*min-width:\s*0/);
});

test('the progress line is clamped and an accessible progressbar', async () => {
	// Compiled and rendered on the server, from the component's own source.
	const { js } = compile(read('src/lib/ProgressBar.svelte'), {
		generate: 'server',
		filename: 'ProgressBar.svelte'
	});
	const dir = join(root, 'node_modules/.cache/gate-progress-bar');
	mkdirSync(dir, { recursive: true });
	const file = join(dir, `ProgressBar-${process.pid}.js`);
	writeFileSync(file, js.code);
	const ProgressBar = (await import(file)).default;
	const draw = (value: number) => render(ProgressBar, { props: { value } }).body;

	const html = draw(0.4);
	expect(html).toContain('role="progressbar"');
	expect(html).toContain('aria-valuenow="40"');
	expect(html).toContain('width: 40%');
	expect(draw(1.7)).toContain('aria-valuenow="100"');
	expect(draw(-1)).toContain('aria-valuenow="0"');
	expect(html).not.toMatch(/<svg|<circle/);
});

test('the e2e run checks every view at 390 px, at the top and scrolled down', () => {
	const e2e = read('e2e/app.spec.ts');
	expect(e2e).toMatch(/setViewportSize\(\{ width: 390/);
	for (const view of [
		"noSideways('Dashboard')",
		"['artifacts', 'members', 'playground', 'asset library', 'timeline viewer']",
		'artifact page',
		"'/site-notice/', '/privacy-policy/'"
	])
		expect(e2e).toContain(view);
	expect(e2e).toContain('scrollWidth');
	expect(e2e).toMatch(/for \(const y of \[0, 100_000\]\)/);
});
