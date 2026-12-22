// I-82: one logo, Maia City's star drawn in dots (design/navpill-decision.zip), and a nav pill that
// is easy to tap. v2 (I-196): the top bar, and with it the logo, is the app shell's.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

const read = (p: string) => readFileSync(p, 'utf8');

test('one component draws the logo, used wherever the brand shows', () => {
	const logo = read('src/lib/Logo.svelte');
	for (const file of ['mark', 'mark-large', 'star']) {
		expect(logo).toContain(`./assets/${file}.svg`);
		// The same star in the same gold, in dots only.
		const svg = read(`src/lib/assets/${file}.svg`);
		expect(svg).toContain('<g fill="#deb354">');
		expect(svg).not.toMatch(/<(path|rect|polygon)\b/);
	}
	for (const f of ['Landing', 'shell/Shell', 'NavPill', 'Waitlist', 'MaiaChat'])
		expect(read(`src/lib/${f}.svelte`)).toContain('<Logo ');
	expect(read('src/routes/+layout.svelte')).toContain('assets/mark.svg');
});

test('the nav pill is as tall as the bar and easy to tap', () => {
	const css = read('src/lib/NavPill.svelte').split('<style>')[1]!;
	const rule = (selector: string) => css.slice(css.indexOf(`\t${selector} {`)).split('}')[0]!;
	const height = Number(
		/--pill-height: ([\d.]+)rem/.exec(read('src/lib/brand/brand.css'))?.[1] ?? 0
	);
	expect(height * 16).toBeGreaterThanOrEqual(44);
	expect(rule('.pill')).toContain('--unit: calc(1 / 60 * var(--pill-height))');
	expect(rule('.home,\n\t.me')).toContain('height: var(--pill-height)');
	for (const target of ['.home,\n\t.me', '.star'])
		expect(Number(/width: calc\(var\(--unit\) \* (\d+)\)/.exec(rule(target))?.[1])).toBeGreaterThan(
			60
		);
});
