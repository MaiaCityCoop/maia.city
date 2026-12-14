// I-463: one list says when an intent is done. Its todos come first, each proof stands below the
// todo it proves, and the general checks are one quiet line that opens only what failed.
import { expect, test } from 'bun:test';
import { doneWhen, generalLine, reasonOf, stateOf } from '../src/lib/done-when';
import type { IntentChecks } from '../src/lib/done-when';
import type { Gate, Todo } from '../src/lib/intents.svelte';
import { verifyGate } from './helpers/verified-gate';
import { activeGate } from './helpers/active-gate';
import { gateDef } from './helpers/fixtures';
import { useLocal } from './helpers/local';

const gate = (id: string, more: Partial<Gate> = {}) =>
	({ id, name: `G-${id}`, title: id, required: true, pass: null, ...more }) as Gate;
const todo = (id: string, done = false, proofs: string[] = []): Todo => ({
	id,
	title: id,
	done,
	proofs
});
const none: IntentChecks = {
	total: 0,
	state: 'waiting',
	at: null,
	snapshot: null,
	run: null,
	own: [],
	failed: []
};
const result = (passed: boolean) => ({
	gate: 'a',
	name: 'G-1',
	title: 'a',
	passed,
	value: 0,
	rule: '== 1',
	runner: 'test',
	baseline: null
});
const ids = (rows: { todo: Todo; proofs: Gate[] }[]) =>
	rows.map((r) => [r.todo.id, ...r.proofs.map((p) => p.id)]);

test('todos keep their order and a proof stands below the one it proves, once', () => {
	const list = doneWhen(
		[todo('one', false, ['a']), todo('two', true, ['a', 'b'])],
		[gate('a'), gate('b'), gate('c'), gate('general', { required: false })]
	);
	expect(ids(list.open)).toEqual([
		['one', 'a'],
		['two', 'b']
	]);
	expect(list.done).toEqual([]);
	// Only the intent's own gates are proofs; one that proves no known todo comes after them.
	expect(list.proofs.map((p) => p.id)).toEqual(['c']);
});

test('a long list folds what is done, never a step that is open or whose proof has not passed', () => {
	const many = Array.from({ length: 40 }, (_, n) => todo(`t${n}`, n < 30));
	many[3].proofs = ['red'];
	many[4].proofs = ['green'];
	const list = doneWhen(many, [gate('red', { pass: null }), gate('green', { pass: true })]);
	expect(list.open.map((r) => r.todo.id)).toEqual(['t3', ...many.slice(30).map((t) => t.id)]);
	expect(list.done).toHaveLength(29);
	expect(doneWhen(many.slice(0, 5), []).done).toEqual([]);
	expect(doneWhen([], [])).toEqual({ open: [], done: [], proofs: [] });
});

test('a proof says one state, and a result for older checks is not called a pass', () => {
	expect(stateOf(gate('a'), none)).toBe('open');
	expect(stateOf(gate('a', { pass: true }), none)).toBe('passed');
	expect(stateOf(gate('a'), { ...none, own: [result(false)] })).toBe('failed');
	expect(stateOf(gate('a'), { ...none, own: [result(true)] })).toBe('outdated');
	expect(stateOf(gate('a'), undefined)).toBe('open'); // a page painted from an older stored answer
});

test('a failure says why in plain words', () => {
	expect(reasonOf(result(false))).toBe('The test did not pass.');
	const metric = { ...result(false), runner: 'metric', value: 7, rule: '<= 5' };
	expect(reasonOf(metric)).toBe('Measured 7, allowed <= 5.');
	expect(reasonOf({ ...metric, value: 5, baseline: 4 })).toBe(
		'Measured 5, allowed <= 5. The best so far is 4, and it may not get worse.'
	);
	expect(reasonOf({ ...metric, value: null })).toBe('No value was measured.');
});

test('the general checks are one line', () => {
	const at = '2026-12-14T16:20:00.000Z';
	expect(generalLine(undefined)).toBe('The general checks run during verification');
	expect(generalLine(none)).toBe('The general checks run during verification');
	expect(generalLine({ ...none, total: 332 })).toBe(
		'All 332 general checks run during verification'
	);
	expect(generalLine({ ...none, total: 332 }, true)).toBe('332 general checks are running');
	expect(generalLine({ ...none, total: 332, state: 'passed', at })).toBe(
		'All 332 general checks passed, 2026-12-14 16:20 UTC'
	);
	const failed = [result(false), result(false)];
	expect(generalLine({ ...none, total: 332, state: 'failed', at, failed })).toBe(
		'2 of 332 general checks failed, 2026-12-14 16:20 UTC'
	);
	// Only a proof of the intent failed: the general ones did not.
	expect(generalLine({ ...none, total: 332, state: 'failed', at })).toBe(
		'All 332 general checks passed, 2026-12-14 16:20 UTC'
	);
});

const { run, sql, ctx, actors } = useLocal('done-when');

test('live answers each proof, the failed general checks and the link to its todo', async () => {
	const { id } = await run('intent.create', { title: 'Done when' });
	const mine = await activeGate(actors.admin, gateDef('gates/dw-own.test.ts', { title: 'Own' }));
	await run('intent.require', { intent: id, gate: mine.id });
	const step = await run('todo.add', { intent: id, title: 'Step' });
	const bare = await run('todo.add', { intent: id, title: 'Without proof' });
	await run('ref.add', { from: step.id, rel: 'about', to: mine.id });
	const get = () => run('intent.get', { intent: id });
	let got = await get();
	expect(got.todos.map((t: Todo) => [t.title, t.proofs])).toEqual([
		['Step', [mine.id]],
		['Without proof', []]
	]);
	expect(got.checks).toMatchObject({ state: 'waiting', own: [], failed: [], at: null });

	// READY names the todos nothing proves; any other record stays as it was.
	const ready = await run('trace.append', { intent: id, kind: 'note', title: 'READY at abc' });
	expect(ready.unproved).toEqual(['Without proof']);
	expect(
		await run('trace.append', { intent: id, kind: 'note', title: 'Ready?' })
	).not.toHaveProperty('unproved');
	await run('todo.update', { id: bare.id, drop: 'not needed' });
	expect(
		(await run('trace.append', { intent: id, kind: 'note', title: 'READY at abc' })).unproved
	).toEqual([]);

	await verifyGate(ctx, id, mine, 0);
	got = await get();
	expect(got.checks).toMatchObject({ state: 'failed', total: 0, failed: [] });
	expect(got.checks.own).toMatchObject([{ gate: mine.id, title: 'Own', passed: false, value: 0 }]);
	expect(got.checks.at).toBeTruthy();

	// Without the link to the intent the same failure is a general one.
	await sql("DELETE FROM ref WHERE from_id = $1 AND rel = 'requires'", [id]);
	got = await get();
	expect(got.checks).toMatchObject({ state: 'failed', total: 1, own: [] });
	expect(got.checks.failed).toMatchObject([{ title: 'Own', passed: false }]);

	// A new commit has not been checked: the old result is not its result.
	await run('intent.update', { intent: id, pr_number: 9463 });
	await sql("insert into pr_facts(pr_number,head_sha,facts) values(9463,$1,'{}')", [
		'c'.repeat(40)
	]);
	expect((await get()).checks).toMatchObject({ state: 'waiting', total: 1, failed: [] });
});

test("a todo is linked to its proof only by who holds the todo's intent", async () => {
	const { id } = await run('intent.create', { title: 'Held' });
	const step = await run('todo.add', { intent: id, title: 'Step' });
	const g = await activeGate(actors.admin, gateDef('gates/dw-held.test.ts', { title: 'Held' }));
	await run('intent.claim', { intent: id });
	const other = { ...actors.admin, id: 'someone-else', session: 'another-session' };
	await expect(run('ref.add', { from: step.id, rel: 'about', to: g.id }, other)).rejects.toThrow(
		'claimed'
	);
});
