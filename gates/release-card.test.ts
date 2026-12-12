// G (I-291) The Proposal review reads at a glance. On a phone, I-272's review was a wall of text per
// intent: the First principles in full, every gate change, "areas unknown", and the intent's board
// card again below. Now: one compact card per intent, intents that loosen a gate first and marked in
// red, the sign button says how many loosen, details open on tap, unknown areas are left out, and the
// areas of a merge whose paths were never reported are read once from the forge.
import { afterAll, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

import type { CiClaims } from '../api/ci';
import type { User } from '../api/identity';
import {
	cardOrder,
	chips,
	gateLine,
	gateOrder,
	numbersLine,
	principleLines,
	type ReleaseIntent,
	signLabel
} from '../src/lib/release-card';
import { closeWork } from '../test/helpers/close-work';
import { claims, recordingForge } from '../test/helpers/fixtures';
import { useLocal } from '../test/helpers/local';

const intent = (name: string, more: Partial<ReleaseIntent> = {}): ReleaseIntent => ({
	id: name,
	name,
	title: `Title of ${name}`,
	pr_number: 1,
	gates: [],
	...more
});
const retired = {
	name: 'G-52',
	title: 'x',
	change: 'retired' as const,
	prev_rule: '== 1',
	loosens: true
};
const fresh = { name: 'G-315', title: 'y', change: 'new' as const, rule: '== 1' };
const changed = {
	name: 'G-44',
	title: 'z',
	change: 'changed' as const,
	rule: '<= 2',
	prev_rule: '<= 3'
};

test('the sign button says how many intents it signs and how many loosen a gate', () => {
	const a = intent('I-1', { gates: [retired] });
	const b = intent('I-2', { gates: [fresh] });
	const c = intent('I-3');
	expect(signLabel([a, b, c])).toBe('Sign 3 for live, 1 loosens a gate');
	expect(signLabel([b, c])).toBe('Sign 2 for live');
	expect(signLabel([a, a])).toBe('Sign 2 for live, 2 loosen a gate');
});

test('intents that loosen a gate come first, and gate changes list loosening, then new, then changed', () => {
	const order = cardOrder([intent('I-1'), intent('I-2', { gates: [retired] }), intent('I-3')]);
	expect(order.map((i) => i.name)).toEqual(['I-2', 'I-1', 'I-3']);
	expect(gateOrder([changed, fresh, retired]).map((g) => g.name)).toEqual([
		'G-52',
		'G-315',
		'G-44'
	]);
	expect(gateLine(retired)).toBe('G-52 retired, was == 1');
	expect(gateLine(fresh)).toBe('G-315 new, == 1');
	expect(gateLine(changed)).toBe('G-44 changed, <= 3 to <= 2');
});

test('the chip row: loosens in red, the gate count, the areas; unknown areas are left out', () => {
	const i = intent('I-1', { gates: [retired, fresh], areas: ['access', 'billing'] });
	expect(chips(i)).toEqual([
		{ text: 'loosens', loud: true },
		{ text: '2 gates' },
		{ text: 'access' },
		{ text: 'billing' }
	]);
	expect(chips(intent('I-2', { gates: [fresh], areas: null }))).toEqual([{ text: '1 gate' }]);
	expect(
		numbersLine(
			intent('I-3', { numbers: { fix_rounds: 1, reverts: 0, idea_to_proposal_s: 68400 } })
		)
	).toBe('1 fix round · 0 reverts · 19 h from idea');
});

test('the First principles become four short labelled lines', () => {
	const text = [
		'- What it cuts: the old hook and the maiaRules block.',
		'- What it unifies: one carrier, CLAUDE.md.',
		'  It reads the heading.',
		'- What it rebuilds from verified ground: the desktop app drops the instructions.',
		'- What it leaves out on purpose: a SessionStart hook.'
	].join('\n');
	expect(principleLines(text)).toEqual([
		{ label: 'Cuts', text: 'the old hook and the maiaRules block.' },
		{ label: 'Unifies', text: 'one carrier, CLAUDE.md. It reads the heading.' },
		{ label: 'Rebuilds', text: 'the desktop app drops the instructions.' },
		{ label: 'Leaves out', text: 'a SessionStart hook.' }
	]);
	expect(principleLines('A person signs at a glance.')).toEqual([
		{ label: '', text: 'A person signs at a glance.' }
	]);
	expect(principleLines(null)).toEqual([]);
});

const ui = readFileSync('src/lib/SignRelease.svelte', 'utf8');
const board = readFileSync('src/lib/IntentBoard.svelte', 'utf8');
const css = (sel: string) => {
	const at = ui.indexOf(`\t${sel} {`);
	return at < 0 ? '' : ui.slice(at, ui.indexOf('}', at));
};

test('collapsed, a card is a clamped title, one chip row and one muted line; details on tap', () => {
	expect(ui).not.toContain('areas unknown');
	expect(ui).toMatch(/signLabel\(release\.intents\)/);
	expect(ui).toMatch(/cardOrder\(release\.intents\)/);
	// Cards start collapsed: nothing opens the details by default.
	expect(ui).toMatch(/<details>/);
	expect(ui).not.toMatch(/<details open/);
	expect(css('.rtitle')).toMatch(/-webkit-line-clamp: 2/);
	expect(css('dd.clamp')).toMatch(/-webkit-line-clamp: 2/);
	expect(css('.chips')).toMatch(/max-height: 2.6rem/);
	expect(css('.meta')).toMatch(/white-space: nowrap/);
	// The principles, the gate changes and the diff live inside the details, after the summary.
	const after = ui.slice(ui.indexOf('</summary>'));
	for (const part of ['principleLines(', 'gateOrder(', '/files']) expect(after).toContain(part);
});

test('review hides duplicate proposals and cannot hide a signed deployment', () => {
	expect(board).toMatch(/<SignRelease\s+bind:carried/);
	expect(ui).toContain('digest: selected.digest');
	expect(ui).toContain('release.artifact');
	expect(ui).toContain('release.stage.run_id');
	expect(board).toMatch(
		/inColumn\(s\)\.filter\(\s*\(i\) => s !== 'proposal' \|\| !carried\.includes\(i\.id\)\s*\)/
	);
});

const admin: User = { id: 'u-card', name: 'Ada', role: 'admin', liveRole: 'admin', agent: true };
const { run, ci, ctx } = useLocal('card', { as: admin });
afterAll(async () => {
	const { setForge } = await import('../api/forge');
	setForge(null);
});

const main = (sha: string): CiClaims => claims.main(sha, { runId: `r-${sha.slice(0, 4)}` });

test('a merge whose paths were never reported gets its areas from the forge, read once', async () => {
	const sha = '7'.repeat(40);
	const asked: string[] = [];
	const { setForge } = await import('../api/forge');
	setForge(
		recordingForge({
			commit: async (s: string) => {
				asked.push(s);
				return { tree: 't', parents: ['6'.repeat(40)] };
			},
			compare: async () => [
				{ path: 'api/access/capabilities.json', status: 'modified' },
				{ path: 'src/lib/X.svelte', status: 'modified' }
			]
		}).forge
	);
	const i = await run('intent.create', { title: 'Old merge', state: 'working' });
	await run('intent.update', {
		intent: i.id,
		goal: '## Goal\n\nDo.\n\n## First principles\n\n- Cuts: x\n\n## Touches\n\n- x',
		pr_number: 9291
	});
	await ci('state.merged', { pr: 9291 }, main(sha));
	await closeWork(i.id);
	await run('intent.move', { intent: i.id, state: 'proposal' });
	const { openRelease } = await import('../api/ops/release');
	await openRelease(ctx, '8'.repeat(40));

	const first = await run('release.pending');
	const card = first.intents.find((x: { id: string }) => x.id === i.id);
	expect(card.areas).toEqual(['access']);
	await run('release.pending');
	expect(asked).toEqual([sha]);
});
