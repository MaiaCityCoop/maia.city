// I-463: one list says when an intent is done. Its todos come first, each proof stands below the
// todo it proves, and the general checks are one quiet line that opens only what failed.
import { expect, test } from 'bun:test';
import type { IntentChecks } from '../api/shared';
import {
	doneWhen,
	generalLine,
	type Proof,
	reasonOf,
	stateOf,
	type Todo
} from '../src/lib/done-when';
import { bind, plan, verdicts } from '../api/gates';
import { assign, finishBatch } from './helpers/snapshot';
import { verifyGate } from './helpers/verified-gate';
import { activeGate } from './helpers/active-gate';
import { gateDef } from './helpers/fixtures';
import { useLocal } from './helpers/local';

const gate = (id: string, more: Partial<Proof> = {}) =>
	({ id, name: `G-${id}`, title: id, required: true, pass: null, ...more }) as Proof;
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
	failures: 0,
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
const ids = (rows: { todo: Todo; proofs: Proof[] }[]) =>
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
	// A required gate that proves no step is not a proof: it is handed out apart.
	expect(list.unlinked.map((p) => p.id)).toEqual(['c']);
});

test('a long list folds what is done, never a step that is open or whose proof has not passed', () => {
	const many = Array.from({ length: 40 }, (_, n) => todo(`t${n}`, n < 30));
	many[3].proofs = ['red'];
	many[4].proofs = ['green'];
	const list = doneWhen(many, [gate('red', { pass: null }), gate('green', { pass: true })]);
	expect(list.open.map((r) => r.todo.id)).toEqual(['t3', ...many.slice(30).map((t) => t.id)]);
	expect(list.done).toHaveLength(29);
	expect(doneWhen(many.slice(0, 5), []).done).toEqual([]);
	// A dropped step is not a finished one: it stays, with its reason.
	many[7].dropped = 'not needed';
	expect(doneWhen(many, []).open.map((r) => r.todo.id)).toContain('t7');
	expect(doneWhen([], [])).toEqual({ open: [], done: [], unlinked: [] });
});

test('a proof says one state, and a result for a replaced version is not called a pass', () => {
	expect(stateOf(gate('a'), none)).toBe('open');
	expect(stateOf(gate('a', { pass: true }), none)).toBe('passed');
	expect(stateOf(gate('a'), { ...none, own: [result(false)] })).toBe('failed');
	// I-487: a pass of the version in question now is a pass; of a replaced one, it needs a new check.
	expect(stateOf(gate('a'), { ...none, own: [{ ...result(true), current: true }] })).toBe('passed');
	expect(stateOf(gate('a'), { ...none, own: [{ ...result(true), current: false }] })).toBe(
		'outdated'
	);
	expect(stateOf(gate('a'), { ...none, own: [result(true)] })).toBe('outdated');
	expect(stateOf(gate('a', { state: 'retired' }), none)).toBe('retired');
	// What was measured before it was retired still stands.
	const failed = { ...none, own: [result(false)] };
	expect(stateOf(gate('a', { state: 'retired' }), failed)).toBe('failed');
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
	expect(generalLine({ ...none, total: 332, state: 'failed', at, failures: 2 })).toBe(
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
	// A gate the intent does not require proves nothing: neither READY nor the page takes it.
	const loose = await activeGate(actors.admin, gateDef('gates/dw-loose.test.ts', { title: 'L' }));
	await run('ref.add', { from: bare.id, rel: 'about', to: loose.id });
	expect((await get()).todos[1].proofs).toEqual([]);
	expect(
		(await run('trace.append', { intent: id, kind: 'note', title: 'READY at abc' })).unproved
	).toEqual(['Without proof']);
	await run('todo.update', { id: bare.id, drop: 'not needed' });
	expect(
		(await run('trace.append', { intent: id, kind: 'note', title: 'READY at abc' })).unproved
	).toEqual([]);

	await verifyGate(ctx, id, mine, 0);
	got = await get();
	expect(got.checks).toMatchObject({ state: 'failed', total: 0, failed: [] });
	expect(got.checks.own).toMatchObject([
		{ gate: mine.id, title: 'Own', passed: false, value: 0, current: true }
	]);
	expect(got.checks.at).toBeTruthy();

	// Without the link to the intent the same failure is a general one.
	await sql("DELETE FROM ref WHERE from_id = $1 AND rel = 'requires'", [id]);
	got = await get();
	expect(got.checks).toMatchObject({ state: 'failed', total: 1, own: [], failures: 1 });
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

/** Verifies these intents together in one snapshot: n general checks, all with this value. */
async function verify(intents: string[], n: number, value: number, conflicts: string[] = []) {
	const hex = (k: number) => k.toString(16).padStart(64, '0');
	const bound = Array.from({ length: n }, (_, k) =>
		bind(
			{ runner: 'test', rule: '== 1', tolerance: 0, source: hex(k + 1), baseline: null },
			`gates/dw-many-${k}.test.ts`
		)
	);
	const p = plan(bound, bound);
	const { register } = await import('../api/ops/snapshot');
	await register(ctx.db.pool, p);
	await sql(
		`insert into delivery.stream(verified,policy,runner) values($1,$2,$1)
		 on conflict(singleton) do update set policy=excluded.policy`,
		['f'.repeat(40), p.policy]
	);
	for (const i of intents)
		await sql('select delivery.admit($1,$2,$3)', [
			i,
			i.replaceAll('-', '').padStart(40, '0'),
			hex(9)
		]);
	const [{ snapshot }] = await sql('select id::text as snapshot from delivery.take()');
	const [{ out }] = await sql(
		`select coalesce(array_agg(id),'{}')::text as out from delivery.change
		 where intent=any($1::uuid[]) and state='checking'`,
		[conflicts]
	);
	const candidate = snapshot.padStart(40, '2');
	await sql('select delivery.compose($1,$2::bigint[],$3,$4,$5)', [
		snapshot,
		out,
		candidate,
		p.policy,
		'{}'
	]);
	const [{ runner }] = await sql('select runner from delivery.stream');
	await assign(sql, snapshot, runner);
	const readings = bound.map((b) => ({ key: b.key, value }));
	const { results, proof } = verdicts(p, readings, snapshot, p.policy, hex(8));
	await finishBatch(
		sql,
		{ snapshot, candidate, manifest: p.policy },
		proof,
		hex(8),
		results,
		readings
	);
	return snapshot;
}
const checksOf = async (intent: string) => (await run('intent.get', { intent })).checks;
const intents = async (...titles: string[]) => {
	const made = [];
	for (const title of titles) made.push((await run('intent.create', { title })).id as string);
	return made;
};

test('a red batch blames nobody; the run that failed alone does', async () => {
	const [a, b] = await intents('Batch A', 'Batch B');
	const shared = await verify([a, b], 2, 0);
	for (const id of [a, b])
		expect(await checksOf(id)).toMatchObject({ state: 'waiting', failures: 0, at: null });
	// The batch is split: each one is now measured alone, and the newest run speaks.
	const alone = [await verify([], 2, 0), await verify([], 2, 0)];
	expect(alone).not.toContain(shared);
	const seen = [await checksOf(a), await checksOf(b)];
	expect(seen.map((c) => c.state)).toEqual(['failed', 'failed']);
	expect(seen.map((c) => c.snapshot).sort()).toEqual(alone.sort());
});

test('a conflicted member was not measured by the run that left it out', async () => {
	const [a, b] = await intents('Merged', 'Conflicted');
	const snapshot = await verify([a, b], 2, 1, [b]);
	expect(await checksOf(a)).toMatchObject({ state: 'passed', snapshot, total: 2 });
	expect(await checksOf(b)).toMatchObject({ state: 'waiting', snapshot: null });
	// Not even when its row says verified.
	await sql("update delivery.change set state='verified' where intent=$1", [b]);
	expect(await checksOf(b)).toMatchObject({ state: 'waiting', snapshot: null });
});

test('when everything fails, fifty are named and all are counted', async () => {
	const [a] = await intents('Broken build');
	await verify([a], 60, 0);
	const checks = await checksOf(a);
	expect([checks.total, checks.failures, checks.failed.length]).toEqual([60, 60, 50]);
});

test('a gate retired before any check says so', async () => {
	const [id] = await intents('Retired');
	const g = await activeGate(actors.admin, gateDef('gates/dw-retired.test.ts', { title: 'Old' }));
	await run('intent.require', { intent: id, gate: g.id });
	await sql("update gate set state='retired' where id=$1", [g.id]);
	const got = await run('intent.get', { intent: id });
	const mine = got.gates.find((x: { id: string }) => x.id === g.id);
	expect(stateOf(mine, got.checks)).toBe('retired');
});

test("the page's one feed says when a proof is linked or a gate required", async () => {
	const { PAGE_SQL } = await import('../api/ops/tasks');
	const [id] = await intents('Followed');
	const step = await run('todo.add', { intent: id, title: 'Step' });
	const g = await activeGate(actors.admin, gateDef('gates/dw-feed.test.ts', { title: 'Feed' }));
	const says = async () => JSON.stringify(await sql(PAGE_SQL, [id]));
	const before = await says();
	await run('intent.require', { intent: id, gate: g.id });
	const required = await says();
	expect(required).not.toBe(before);
	await run('ref.add', { from: step.id, rel: 'about', to: g.id });
	expect(await says()).not.toBe(required);
});
