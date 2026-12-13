// G (I-158) The Dashboard is a composed bento grid. Samuel 2026-12-08: the I-154 tiles were too
// small, plain and uniform, the old game home's cards too large. A hybrid: cards in three sizes
// (feature 2x2, wide 2x1, small 1x1) set per app in the app registry, never placed by hand in the
// page; each card in the game home's style (group as eyebrow, serif title, one line, live figure,
// amber arrow, one navy accent card) at about half its height; and no empty cell in the grid at
// desktop (4 columns), tablet (2) and mobile (1), with the CSS breakpoints the registry names.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { APPS, BENTO, appsFor, pack, span } from '../src/lib/apps';

const root = new URL('../', import.meta.url).pathname;
const dash = readFileSync(join(root, 'src/lib/Dashboard.svelte'), 'utf8');
const markup = dash.slice(dash.indexOf('</script>'), dash.indexOf('<style>'));
const css = dash.slice(dash.indexOf('<style>'));

test('the packing sees holes when there are some', () => {
	expect(pack(['small'], 4)).toEqual({ rows: 1, holes: 3 });
	expect(pack(['small', 'feature', 'small'], 4)).toEqual({ rows: 2, holes: 2 });
	expect(pack(['feature', 'feature'], 4)).toEqual({ rows: 2, holes: 0 });
	expect(pack(['wide', 'small', 'wide'], 4)).toEqual({ rows: 2, holes: 3 });
	expect(span('feature', 1)).toEqual({ cols: 1, rows: 1 });
});

test('the admins’ grid has no empty cell at desktop, tablet and mobile', () => {
	const sizes = appsFor('admin').map((a) => a.size);
	expect(BENTO.map((b) => b.columns)).toEqual([4, 2, 1]);
	for (const b of BENTO) expect(pack(sizes, b.columns), b.name).toMatchObject({ holes: 0 });
	// A composed grid, not a uniform one: at least two features, and more than one size.
	expect(sizes.filter((s) => s === 'feature').length).toBeGreaterThanOrEqual(2);
	expect(new Set(sizes).size).toBe(3);
});

test('the CSS uses the registry’s breakpoints and spans, and nothing is placed by hand', () => {
	const [desktop, tablet] = BENTO;
	expect(css).toMatch(
		new RegExp(
			`@media \\(min-width: ${tablet.from}px\\) \\{\\s*\\.grid \\{\\s*grid-template-columns: repeat\\(${tablet.columns}, minmax\\(0, 1fr\\)\\);`
		)
	);
	expect(css).toMatch(
		new RegExp(
			`@media \\(min-width: ${desktop.from}px\\) \\{\\s*\\.grid \\{\\s*grid-template-columns: repeat\\(${desktop.columns}, minmax\\(0, 1fr\\)\\);`
		)
	);
	// Below the tablet width one column: two 18rem tracks never fit under 560 px.
	expect(css).toMatch(/\n\t\.grid \{[^}]*repeat\(auto-fill, minmax\(min\(18rem, 100%\), 1fr\)\)/);
	expect(18 * 16 * 2).toBeGreaterThan(tablet.from);
	// From the tablet width up a feature and a wide card span 2 columns; on the desktop grid a
	// feature also spans 2 rows; on one column every card is one row that grows with its content.
	expect(css).toMatch(
		new RegExp(
			`@media \\(min-width: ${tablet.from}px\\) \\{[^@]*\\.tile\\.feature,\\s*\\.tile\\.wide \\{\\s*grid-column: span 2;`
		)
	);
	expect(css).toMatch(
		new RegExp(
			`@media \\(min-width: ${desktop.from}px\\) \\{[^@]*\\.tile\\.feature \\{\\s*grid-row: span 2;`
		)
	);
	expect(span('feature', 2)).toEqual({ cols: 2, rows: 1 });
	expect(span('feature', 4)).toEqual({ cols: 2, rows: 2 });
	expect(css.slice(0, css.indexOf('@media'))).not.toMatch(/grid-row|grid-column/);
	expect(css).not.toMatch(/grid-auto-flow:\s*[a-z ]*dense/);
	// The size comes from the registry; no card is placed by its name.
	expect(markup).toMatch(/class="tile panel panel-control \{app\.size\}"/);
	expect(css).not.toMatch(/data-app|grid-(column|row)-start|grid-area/);
	// Rows are about half a game-home card (20rem): 9.5rem, a feature two of them.
	expect(css).toMatch(/grid-auto-rows: minmax\(9\.5rem, auto\)/);
});

test('each card wears the game home’s parts: eyebrow, serif title, one line, figure, arrow', () => {
	const card = markup.slice(markup.indexOf('{#each apps as app'), markup.lastIndexOf('{/each}'));
	expect(card).toMatch(/<span class="eyebrow">[^]*?\{app\.group\}<\/span>/);
	expect(card).toMatch(/<span class="title">\{app\.title\}<\/span>/);
	expect(card).toMatch(/<span class="line text-item">\{app\.line\}<\/span>/);
	expect(card).toMatch(/<span class="big">\{f\.n\}<\/span>/);
	expect(card).toMatch(/<span class="go radius-circle"><Icon name="arrow"/);
	expect(card).toMatch(/class:accent=\{app\.accent\}/);
	expect(css).toMatch(/\.title \{[^}]*font-family: var\(--serif\)/);
	expect(css).toMatch(/\.go \{[^}]*background: var\(--amber\)/);
	expect(css).toMatch(/\.accent \{\s*background: var\(--navy\)/);
	expect(APPS.filter((a) => a.accent)).toHaveLength(1);
	for (const a of APPS) {
		expect(a.group.length, a.view).toBeGreaterThan(2);
		expect(a.line.length, a.view).toBeLessThanOrEqual(60);
	}
});
