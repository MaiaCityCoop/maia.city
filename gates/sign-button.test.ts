// G (I-77) The Proposal column's sign button. Samuel, 2026-12-07: 'Sign 3 for live' was squeezed
// beside 'PROPOSAL 3' in an outlined pill and wrapped into four lines, and the signed note
// overlapped the first card. Now the button and the signed note take their own full-width slot
// below the column title and above the cards: brand yellow with a readable warning.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { signLabel, type ReleaseIntent } from '../src/lib/release-card';

const board = readFileSync('src/lib/IntentBoard.svelte', 'utf8');
const sign = readFileSync('src/lib/SignRelease.svelte', 'utf8');
const css = (sel: string) => {
	const at = sign.indexOf(`\t${sel} {`);
	return at < 0 ? '' : sign.slice(at, sign.indexOf('}', at));
};

test('the sign slot sits between the column title and the cards, not in the title row', () => {
	const header = board.slice(board.indexOf('<header title={COLUMN_HINT[s]}>'));
	const headerEnd = header.indexOf('</header>');
	expect(header.slice(0, headerEnd)).not.toContain('<SignRelease');
	const after = header.slice(headerEnd);
	const slot = after.indexOf('<SignRelease');
	expect(slot).toBeGreaterThan(-1);
	expect(slot).toBeLessThan(after.indexOf('{#each inColumn(s)'));
	expect(after.slice(0, slot)).toMatch(/s === 'proposal'/);
});

test('the button is brand yellow, the full column width and wraps every warning', () => {
	const b = css('.sign');
	expect(b).toMatch(/background: var\(--amber\)/);
	expect(b).toMatch(/color: var\(--amber-ink\)/);
	expect(b).toMatch(/width: 100%/);
	expect(b).toMatch(/white-space: normal/);
	expect(b).toMatch(/overflow-wrap: anywhere/);
	expect(b).not.toMatch(/ellipsis|nowrap|overflow: (hidden|clip)/);
	expect(b).not.toMatch(/margin-left: auto|background: transparent/);
});

test('the signed note takes the same full-width slot', () => {
	expect(sign).toMatch(/class="note radius-tile text-sm" role="status"/);
	expect(css('.note')).toMatch(/width: 100%/);
});

test('the one-line label counts affected intents once even in a large batch with multiple loosenings', () => {
	expect(sign).toContain('signLabel(release.intents)');
	const batch: ReleaseIntent[] = Array.from({ length: 60 }, (_, i) => ({
		id: String(i),
		name: 'I-' + i,
		title: 'Test',
		base: 'a',
		head: 'b',
		gates: [{ name: 'G-1', title: 'Strict', change: 'changed', loosens: false }]
	}));
	expect(signLabel(batch)).toBe('Sign 60 for live');
	for (const [i, intent] of batch.entries()) {
		for (const name of ['G-2', 'G-3'])
			intent.gates.push({ name, title: 'Removed', change: 'retired', loosens: true });
		if (i === 0) expect(signLabel(batch)).toBe('Sign 60 for live, 1 loosens a gate');
	}
	expect(signLabel(batch)).toBe('Sign 60 for live, 60 loosen a gate');
});
