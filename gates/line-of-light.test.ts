// The brand's one border is a thin line of light on the edge of a shape; nothing is dotted any more.
import { expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';

const css = readFileSync('src/lib/brand/brand.css', 'utf8');
const rule = (selector: string) => css.split(`\n${selector} {`)[1]?.split('}')[0] ?? '';

test('cards and buttons have the line of light, and a shape sets its colour', () => {
	expect(css).toMatch(/--light: #[0-9a-f]{6};/);
	expect(css).toMatch(/:is\(\.card, \.glass, \.ringed\)::after \{[^}]*conic-gradient/);
	expect(rule(':is(.btn, .edged)')).toContain('1.5px var(--edge, var(--light))');
});

test('no ring of dots is left', () => {
	const files = readdirSync('src', { recursive: true, encoding: 'utf8' });
	const dotted = files.filter(
		(f) => /\.(svelte|css)$/.test(f) && /--dots|--ring|\.dotted|list dotted|<Ring/.test(read(f))
	);
	expect(dotted).toEqual([]);
	expect(readFileSync('src/lib/assets/pill-ring.svg', 'utf8')).not.toContain('<circle');
});

const read = (file: string) => readFileSync(`src/${file}`, 'utf8');
