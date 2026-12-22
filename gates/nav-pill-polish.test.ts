// I-89: the account menu centred on the logo. The brand: the pill is ink inside its ring of dots,
// and hovering the star only moves the star, never the pill.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

const pill = readFileSync('src/lib/NavPill.svelte', 'utf8');
const css = pill.split('<style>')[1] as string;
const rule = (selector: string) =>
	css.includes(`\t${selector} {`) ? css.split(`\t${selector} {`)[1]!.split('}')[0]! : '';

test('hovering the logo only moves the star', () => {
	const hover = rule('.star:hover:not(:disabled) :global(img)');
	expect(hover).toMatch(/^\s*transform: [^;]+;\s*$/);
});

test('the account menu is centred on the logo button', () => {
	expect(pill).toMatch(/bind:this=\{star\}\s+class="star"/);
	expect(pill).toContain('(star ?? button).getBoundingClientRect()');
});

test('the ring wraps the pill, takes no taps and scales with it', () => {
	expect(pill).toContain('<img class="outline" src={pillRing} alt="" />');
	expect(rule('.outline')).toContain('pointer-events: none');
	expect(rule('.outline')).toMatch(/width: calc\(var\(--unit\) \* \d+\)/);
});
