// G (I-364) The landing on phones. Samuel, 2026-12-10 (a phone screenshot of the landing): the
// social links go above the waitlist button, and Instagram sits on the same row as YouTube and
// LinkedIn: five tiles reading low-high-low-high-low on one shape for every width. The shape lives
// in src/lib/landing-socials.ts; its box, the tiles' places and the snapping anchor follow from
// the cells. The socials come before the button in the markup, so a phone shows them above it and
// tabs to them first; wide screens still put them right of the button, base on the button's row.
// Added the same day (same phone view): the phone sky is taller, cropped from the top of the plan
// (y 0) to under the singularity's label (y 580), and on the smallest screens the scene's two
// lines sit in that sky as HTML text in the scene's colours, not as a row under it.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { SOCIAL_CELLS, socialLayout, social } from '../src/lib/landing-socials';

const src = readFileSync('src/lib/Landing.svelte', 'utf8');
const links = readFileSync('src/lib/LandingLinks.svelte', 'utf8');
const R = 32;
const ROW = Math.sqrt(3) * R;
const COL = 1.5 * R;
const layout = socialLayout(R, COL, ROW);
const order = [...links.matchAll(/\{ name: '(\w+)'/g)].map((m) => m[1]);

test('Instagram sits on the base row between YouTube and LinkedIn: low-high-low-high-low', () => {
	expect(order).toEqual(['YouTube', 'TikTok', 'Instagram', 'X', 'LinkedIn']);
	const tops = SOCIAL_CELLS.map((_, i) => layout.top(i));
	const base = layout.height - ROW;
	expect(tops[0]).toBeCloseTo(base);
	expect(tops[2]).toBeCloseTo(base);
	expect(tops[4]).toBeCloseTo(base);
	expect(tops[1]).toBeCloseTo(0);
	expect(tops[3]).toBeCloseTo(0);
	expect(tops[1]).toBeCloseTo(base - ROW / 2);
});

test('the box holds every tile, one and a half rows high, as wide as the button', () => {
	expect(layout.height).toBeCloseTo(1.5 * ROW);
	expect(layout.width).toBeCloseTo(8 * R);
	SOCIAL_CELLS.forEach((_, i) => {
		expect(layout.left(i)).toBeGreaterThanOrEqual(0);
		expect(layout.left(i) + 2 * R).toBeLessThanOrEqual(layout.width + 1e-9);
		expect(layout.top(i) + ROW).toBeLessThanOrEqual(layout.height + 1e-9);
	});
	// The anchor is the centre of Instagram's tile, the middle column's base cell.
	expect(layout.anchor.x).toBeCloseTo(layout.left(2) + R);
	expect(layout.anchor.y).toBeCloseTo(layout.top(2) + ROW / 2);
	expect(social.anchor).toEqual(layout.anchor);
	expect(social.width).toBe(layout.width);
	expect(social.height).toBe(layout.height);
	expect(links).toContain('social.left(i)');
	expect(links).toContain('social.top(i)');
	expect(src + links).not.toMatch(/triangle/i);
});

test('the socials come before the waitlist button in the markup (above it on a phone, tabbed first)', () => {
	const actions = src.slice(src.indexOf('<div class="actions">'));
	expect(links).toContain('class="socials"');
	const nav = actions.indexOf('<LandingLinks');
	const cta = actions.indexOf('<HexButton');
	expect(nav).toBeGreaterThan(-1);
	expect(cta).toBeGreaterThan(nav);
});

const narrow = src.slice(
	src.indexOf('@media (max-width: 1000px)'),
	src.indexOf('@media (max-width: 560px)')
);
const phone = src.slice(src.indexOf('@media (max-width: 560px)'));

test('the phone sky runs from the top of the plan to under the singularity, horizon labels in view', () => {
	expect(narrow).toMatch(/aspect-ratio: 1440 \/ 580;/);
	expect(narrow).not.toMatch(/margin-top: calc\(-120/);
	expect(narrow).toMatch(/top: calc\(100vw \* 450 \/ 1440/);
});

test("on phones the two lines sit over the sky in the scene's colours (cream night, navy sun)", () => {
	const worlds = phone.slice(
		phone.indexOf('.worlds {'),
		phone.indexOf('}', phone.indexOf('.worlds {'))
	);
	expect(worlds).toMatch(/position: absolute;/);
	expect(worlds).toMatch(/top: 0;/);
	expect(phone).toMatch(/\.worlds span \{[^}]*color: var\(--cream\);/);
	expect(phone).toMatch(/\.worlds span:last-child \{[^}]*color: var\(--ground\);/);
	expect(src).toMatch(/<p class="worlds( text-xs)?" aria-hidden="true">/);
});
