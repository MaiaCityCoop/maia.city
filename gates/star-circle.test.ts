// I-290: the nav pill's star sits on a true circle (Samuel, 2026-12-10, on an iPhone: a thin light
// gap, the disc a little oval). The circle is the button: a 1:1 box that never shrinks, round, filled
// with a token; the star alone is drawn on it, so no second disc can leave a gap. Renders the real
// Logo on the server and compiles NavPill's styles with Svelte.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { compile } from 'svelte/compiler';
import { render } from 'svelte/server';

const root = new URL('../', import.meta.url).pathname;
const read = (p: string) => readFileSync(root + p, 'utf8');

// Components load compiled for the server; the logo's SVG loads as its path, as Vite serves it.
Bun.plugin({
	name: 'svelte-server',
	setup(b) {
		b.onLoad({ filter: /\.svelte$/ }, async (a) => ({
			contents: compile(await Bun.file(a.path).text(), { generate: 'server', filename: a.path }).js
				.code,
			loader: 'js'
		}));
		b.onLoad({ filter: /\.svg$/ }, (a) => ({
			contents: `export default ${JSON.stringify(a.path)};`,
			loader: 'js'
		}));
	}
});

/** The compiled .star rule of NavPill, scoped as the browser gets it. */
function star() {
	const css = compile(read('src/lib/NavPill.svelte'), {
		filename: 'NavPill.svelte',
		css: 'external'
	}).css!.code;
	const body = css.match(/(?:^|\n)\s*\.star\.svelte-[\w-]+\s*\{([^}]*)\}/)?.[1] ?? '';
	return (prop: string) => body.match(new RegExp(`(?:^|[\\s;])${prop}:\\s*([^;]+);`))?.[1]?.trim();
}

test('the pill draws the star alone, square and centred', async () => {
	const Logo = (await import('../src/lib/Logo.svelte')).default;
	const { body } = render(Logo, { props: { size: '82%', star: true } });
	expect(body).toMatch(/<img[^>]*star\.svg/);
	expect(body).toMatch(/style="[^"]*width: 82%;[^"]*height: 82%/);
	expect(read('src/lib/NavPill.svelte')).toMatch(/class="star"[\s\S]*?<Logo size="82%" star \/>/);
	// No disc in the drawing: every dot is one of the two golds and small beside the viewBox.
	const svg = read('src/lib/assets/star.svg');
	const size = Number(/viewBox="[\d.]+ [\d.]+ ([\d.]+)/.exec(svg)?.[1]);
	const dots = [...svg.matchAll(/ r="([\d.]+)"/g)].map((m) => Number(m[1]));
	expect(new Set(svg.match(/fill="[^"]+"/g))).toEqual(
		new Set(['fill="#deb354"', 'fill="#eed397"'])
	);
	expect(Math.max(...dots)).toBeLessThan(size / 10);
});

test('the disc is the button: round and filled', () => {
	const get = star();
	expect(get('background')).toBe('var(--ink-lift)');
	expect(get('border-radius')).toBe('var(--radius-pill)');
	expect(get('border')).toBeUndefined();
});

test('the button is never squeezed into an oval', () => {
	const get = star();
	expect(get('width')).toBeDefined();
	expect(get('width')).toBe(get('height'));
	expect(get('aspect-ratio')).toBe('1');
	expect(get('flex')).toBe('none');
});
