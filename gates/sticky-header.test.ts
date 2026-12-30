// The dashboard's top bar stays at the top of the viewport while the page scrolls, above the
// content but below the nav pill and the chat. It holds the brand only; the tabs are gone.
// v2: the top bar is the app shell's (src/lib/shell/Shell.svelte): the logo and the route's
// title; the pill sits in the shell's bottom bar, which stays above it. Layers resolve through the
// one --z-* scale in brand.css.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const page = read('../src/routes/+page.svelte');
const shell = read('../src/lib/shell/Shell.svelte');
const bar = read('../src/lib/shell/BottomBar.svelte');
const brand = read('../src/lib/brand/brand.css');
/** A layer of the one z-index scale: var(--z-name) read from brand.css. */
const layer = (v: string | undefined) => {
	const name = v?.match(/^var\((--z-[\w-]+)\)$/)?.[1];
	return Number(name ? brand.match(new RegExp(`${name}:\\s*(-?\\d+);`))?.[1] : v);
};
/** The declarations of the first rule whose selector is exactly `sel`. */
function rule(src: string, sel: string) {
	const style = src.slice(src.indexOf('<style>'));
	const m = style.match(new RegExp(`(?:^|\\n)\\t${sel.replace('.', '\\.')} \\{([^}]*)\\}`));
	return m?.[1] ?? '';
}
const decl = (body: string, prop: string) =>
	body.match(new RegExp(`(?:^|\\s)${prop}:\\s*([^;]+);`))?.[1].trim();

test('the header is sticky at the top', () => {
	// v3: its title is the .text-xl step.
	expect(shell).toMatch(
		/<header class="top" class:bare>[\s\S]*<h1 class="text-xl">[\s\S]*<\/header>/
	);
	const h = rule(shell, '.top');
	expect(decl(h, 'position')).toBe('sticky');
	expect(decl(h, 'top')).toBeDefined();
});

test('the Dashboard hides the top bar, and only from sight', () => {
	// So do the league's pages, which have their own bar.
	expect(page).toContain('bare={wide || (isAdmin && !handoffTo && home)}');
	const bare = rule(shell, '.top.bare');
	expect(decl(bare, 'clip-path')).toBe('inset(50%)');
	expect(bare).not.toContain('display: none');
});

test('it stacks above the content and below the bottom bar and the chat', () => {
	const z = layer(decl(rule(shell, '.top'), 'z-index'));
	expect(z).toBeGreaterThan(0);
	expect(z).toBeLessThan(layer(decl(rule(bar, '.bar'), 'z-index')));
	expect(z).toBeLessThan(layer('var(--z-modal)'));
});

test('no ancestor clips it: main sets no overflow', () => {
	expect(decl(rule(page, 'main'), 'overflow')).toBeUndefined();
	expect(decl(rule(page, 'main'), 'overflow-y')).toBeUndefined();
});
