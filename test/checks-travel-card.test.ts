// I-467: the signer reads every changed check in words, with nothing left to find out alone.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { difference, facts, oldSays, summary, type CheckChange } from '../src/lib/check-card';

const side = (over: object = {}) => ({
	title: 'Holds',
	path: 'gates/a.ts',
	runner: 'metric',
	rule: '<= 3',
	tolerance: 0,
	baseline: 2,
	source: 'a',
	...over
});
const check = (over: Partial<CheckChange> = {}): CheckChange => ({
	id: '1',
	name: 'G-1',
	skill: 'Security',
	before: side(),
	after: side(),
	loosens: false,
	intents: ['I-7'],
	...over
});

test('every part of a check that moves is said: title, file, runner, name, limit, slack, baseline, source', () => {
	const after = side({
		title: 'Harmless',
		path: 'gates/b.ts',
		runner: 'test',
		filter: 'one',
		rule: '<= 9',
		tolerance: 0.05,
		baseline: null,
		source: 'b'
	});
	expect(facts(check({ after }))).toEqual([
		'Title: Holds becomes Harmless',
		'File: gates/a.ts becomes gates/b.ts',
		'Runs as: metric becomes test',
		'Only the test named: none becomes one',
		'Limit: <= 3 becomes <= 9',
		'Slack: 0 becomes 0.05',
		'Held at: 2 becomes none',
		'The check itself is rewritten',
		'By I-7'
	]);
	expect(facts(check({ after: null }))).toEqual([
		'File: gates/a.ts',
		'Limit: <= 3',
		'Held at: 2',
		'By I-7'
	]);
});

test('an old version that fails or did not run is a failure, and a pass is only a hint', () => {
	const says = (old: CheckChange['old']) => oldSays(check({ old }));
	expect(says(undefined)).toBeNull();
	expect(says({ value: null, limit: null, pass: false })).toMatchObject({ failed: true });
	expect(says({ value: 5, limit: 2, pass: false })!.text).toContain('FAILS on the new code: 5');
	expect(says({ value: 1, limit: 2, pass: true })).toMatchObject({ failed: false });
	expect(says({ value: 1, limit: 2, pass: true })!.text).toContain('not proof');
});

test('the line above the button counts what needs the closest look', () => {
	const failed = { value: null, limit: null, pass: false };
	expect(
		summary([
			check({ loosens: true, old: failed }),
			check({ skill: 'Coding', after: null, loosens: true }),
			check({ skill: null, before: null })
		])
	).toBe(
		'3 checks change, 1 in Security, 1 removed, 2 allow more than before, 1 failed in the old version'
	);
	expect(summary([check({ skill: 'Coding' })])).toBe('1 check changes');
});

test('the source difference keeps every changed line and folds only what stayed the same', () => {
	const before = Array.from({ length: 20 }, (_, n) => 'line ' + n);
	const after = before.with(10, 'weaker');
	const lines = difference(before.join('\n') + '\n', after.join('\n') + '\n');
	expect(lines.filter((l) => l.kind === 'gone').map((l) => l.text)).toEqual(['line 10']);
	expect(lines.filter((l) => l.kind === 'new').map((l) => l.text)).toEqual(['weaker']);
	expect(lines.filter((l) => l.kind === 'skip')).toHaveLength(2);
	expect(difference('a\nb\n', '').map((l) => l.kind)).toEqual(['gone', 'gone']);
	expect(difference('', 'a\n').map((l) => l.kind)).toEqual(['new']);
	expect(difference('a\n', 'a\n')).toEqual([{ kind: 'skip', text: '...' }]);
});

test('the checks stand above the button, and a Security check has nothing to unfold', () => {
	const card = readFileSync('src/lib/SignRelease.svelte', 'utf8');
	expect(card.indexOf('<SignChecks')).toBeGreaterThan(0);
	expect(card.indexOf('<SignChecks')).toBeLessThan(card.indexOf('{@render consent(release)}'));
	const ui = readFileSync('src/lib/SignChecks.svelte', 'utf8');
	const open = ui.slice(ui.indexOf('{#if guarded(c)}'), ui.indexOf('{:else}\n\t\t\t\t\t<details'));
	expect(open).toContain('{@render source(c)}');
	expect(open).not.toContain('<details');
});
