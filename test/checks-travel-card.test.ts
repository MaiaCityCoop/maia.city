// I-467: the signer reads every changed check in words, with nothing left to find out alone.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import {
	difference,
	facts,
	headlines,
	inOrder,
	losses,
	oldSays,
	type CheckChange
} from '../src/lib/check-card';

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
	expect(says({ value: 5, limit: 2, pass: false })!.text).toBe(
		'The old version fails on the new code: it measures 5, allowed 2'
	);
	expect(says({ value: 1, limit: 2, pass: true })).toMatchObject({ failed: false });
	expect(says({ value: 1, limit: 2, pass: true })!.text).toContain('not proof');
});

test('what got weaker is named first, Security before all, and a test says no bare numbers', () => {
	const failed = { value: 0, limit: 1, pass: false };
	const checks = [
		check({ id: '4', name: 'G-4', skill: 'Coding', before: null }),
		check({ id: '3', name: 'G-3', skill: 'Coding' }),
		check({ id: '2', name: 'G-2', skill: 'Coding', after: null, loosens: true }),
		check({ id: '1', name: 'G-1', before: side({ runner: 'test' }), old: failed })
	];
	expect(inOrder(checks).map((c) => c.name)).toEqual(['G-1', 'G-2', 'G-3', 'G-4']);
	expect(headlines(checks)).toEqual({
		all: '4 checks change, 2 weaker',
		weak: ['Security G-1 would have failed as it was', 'G-2 is no longer checked']
	});
	expect(oldSays(checks[3])!.text).toBe('The old version fails on the new code');
	// A rewritten check can be weaker without any rule saying so: the card asks for a reader.
	const after = side({ source: 'b' });
	expect(headlines([check({ skill: 'Coding', after })])).toEqual({
		all: '1 check changes, 1 rewritten, read the source',
		weak: []
	});
	expect(
		headlines([check({ skill: 'Coding', after })], { '1': ['has 0 assertions instead of 2'] })
	).toEqual({
		all: '1 check changes, 1 weaker, 1 rewritten, read the source',
		weak: ['G-1 has 0 assertions instead of 2']
	});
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
	const open = ui.slice(
		ui.indexOf('{#if guarded(c) ||'),
		ui.indexOf('{:else}\n\t\t\t\t\t<details')
	);
	expect(open).toContain('{@render source(c)}');
	expect(open).not.toContain('<details');
});

test('a rewritten check that loses an assertion or a test, or leaves one out, says so', () => {
	const two =
		"test('a', () => {\n\texpect(1).toBe(1);\n\texpect(2).toBe(2);\n});\ntest('b', () => {});\n";
	expect(losses(two, two)).toEqual([]);
	expect(losses(two, two.replace('\texpect(2).toBe(2);\n', ''))).toEqual([
		'has 1 assertions instead of 2'
	]);
	expect(losses(two, two.replace('\texpect(2)', '\t// expect(2)'))).toEqual([
		'has 1 assertions instead of 2'
	]);
	expect(losses(two, two.replace('\texpect(2)', '\t/* expect(2) */ void (2)'))).toEqual([
		'has 1 assertions instead of 2'
	]);
	expect(losses(two, two.replace("test('b', () => {});\n", ''))).toEqual([
		'has 1 tests instead of 2'
	]);
	for (const how of ['skip', 'only', 'todo', 'if(false)', 'skipIf(true)', 'failing'])
		expect(losses(two, two.replace("test('b'", `test.${how}('b'`)).join()).toContain(
			'leaves a test out'
		);
	// An address is no comment, and more is not less.
	expect(losses("expect('https://a');", "expect('https://a');expect(2);")).toEqual([]);
});
