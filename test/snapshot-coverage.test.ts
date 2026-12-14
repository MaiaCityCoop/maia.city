import { expect, test } from 'bun:test';
import { bind, plan, type Bound } from '../api/gates/snapshot';
import { activeGate } from './helpers/active-gate';
import { gateDef, recordingForge } from './helpers/fixtures';
import { useLocal } from './helpers/local';

const head = 'a'.repeat(40),
	branch = 'test/coverage';
let duringReview: (() => Promise<unknown>) | undefined;
const { actors, ctx, run, sql } = useLocal('snapshot-coverage', {
	forge: recordingForge({
		pulls: async () => {
			await duringReview?.();
			return {
				854: {
					conflict: false,
					review: false,
					queued: false,
					checks: [],
					approved: { head, branch, review: 'approved' }
				}
			};
		}
	}).forge
});

test('admission requires exact signed coverage and freezes requirements until the revision is released', async () => {
	const { register } = await import('../api/ops/snapshot');
	await activeGate(actors.admin, gateDef('gates/global.test.ts', { scope: 'global' }));
	const path = 'gates/required.ts';
	const required = await activeGate(
		actors.admin,
		gateDef(path, {
			runner: 'metric',
			rule: '<= 10',
			tolerance: 0.05,
			spec: { path, name: 'size' }
		})
	);
	const manual = await activeGate(actors.admin, gateDef('review/manual', { runner: 'manual' }));
	const { id: intent } = await run('intent.create', {
		title: 'Prove requirements',
		state: 'working'
	});
	await run('intent.update', { intent, branch, pr_number: 854 });
	await run('intent.claim', { intent });
	const requireGate = (gate: string) => run('intent.require', { intent, gate });
	await requireGate(required.id);
	await requireGate(manual.id);
	const submit = () => run('intent.submit', { intent, head });
	const { policyPlan } = await import('../api/ops/policy-plan');
	const full = await policyPlan(ctx, intent);
	expect(full.required).toHaveLength(2);
	const metric = full.protected.find((g) => g.path === path)!;
	const testGate = full.protected.find((g) => g.path !== path)!;
	await register(ctx.db.pool, full);
	await sql('insert into delivery.stream(verified,policy,runner) values($1,$2,$3)', [
		'b'.repeat(40),
		full.policy,
		'c'.repeat(40)
	]);
	const other = await activeGate(actors.admin, gateDef('gates/unrelated.test.ts'));
	const reject = async (...checks: Bound[]) => {
		const partial = plan(checks, full.protected);
		await register(ctx.db.pool, partial);
		await sql('update delivery.stream set policy=$1', [partial.policy]);
		await expect(submit()).rejects.toThrow('policy_review_required');
		expect(await sql('select id from delivery.change where intent=$1', [intent])).toEqual([]);
	};
	// The correct obligation exists in storage and as an extra. Neither authorizes it.
	await reject(testGate);
	await reject(metric);
	await reject(testGate, bind(metric.check, `${path}.moved`));
	for (const patch of [
		{ source: 'e'.repeat(64) },
		{ filter: 'other' },
		{ rule: '<= 11' },
		{ baseline: 5 },
		{ tolerance: 0 }
	]) {
		await reject(testGate, bind({ ...metric.check, ...patch }, path));
	}
	await sql('update delivery.stream set policy=$1', [full.policy]);
	// An edit committed while the external review is in flight must be included.
	duringReview = () => requireGate(other.id);
	await expect(submit()).rejects.toThrow('policy_review_required');
	duringReview = undefined;
	await run('ref.remove', { from: intent, rel: 'requires', to: other.id });
	const idea = await run('intent.create', { title: 'Independent' });
	const shared = await run('todo.add', { intent: idea.id, title: 'Shared work' });
	const ref = { from: intent, rel: 'todo', to: shared.id };
	const attach = () => run('ref.add', ref);
	const reopen = () => run('todo.update', { id: shared.id, done: false });
	await attach();
	await run('todo.update', { id: shared.id, done: true });
	duringReview = reopen;
	await expect(submit()).rejects.toThrow('open_work');
	duringReview = undefined;
	await expect(run('ref.remove', ref)).rejects.toThrow('open_work');
	await run('todo.update', { id: shared.id, drop: 'Covered elsewhere' });
	const admitted = await submit();
	const late = await run('todo.add', { intent: idea.id, title: 'Unresolved' });
	const addOpen = () => run('ref.add', { ...ref, to: late.id });
	const fresh = () => run('todo.add', { intent, title: 'New work' });
	const byId = () => run('todo.add', { about: intent, title: 'New work' });
	expect(admitted.revision_state).toBe('ready');
	const add = () => run('ref.add', { from: intent, rel: 'requires', to: other.id });
	const remove = () => run('ref.remove', { from: intent, rel: 'requires', to: required.id });
	for (const state of ['ready', 'checking', 'verified']) {
		await sql('update delivery.change set state=$1 where intent=$2', [state, intent]);
		for (const edit of [() => requireGate(other.id), add, remove, fresh, byId, addOpen, reopen])
			await expect(edit()).rejects.toThrow('revision_pinned');
	}
	await run('todo.update', { id: shared.id, title: 'Updated note' });
	expect((await run('intent.get', { intent })).todos).toMatchObject([
		{ id: shared.id, title: 'Updated note', done: true, dropped: 'Covered elsewhere' }
	]);
	await sql("update delivery.change set state='superseded' where intent=$1", [intent]);
	await reopen();
	await addOpen();
	await expect(submit()).rejects.toThrow('open_work');
	await run('todo.update', { id: shared.id, done: true });
	await run('todo.update', { id: late.id, done: true });
	await remove();
	await add();
	await requireGate(required.id);
	await expect(submit()).rejects.toThrow('policy_review_required');
});
