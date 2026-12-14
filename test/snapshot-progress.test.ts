import { expect, test } from 'bun:test';
import { activeGate } from './helpers/active-gate';
import { gateDef } from './helpers/fixtures';
import { useLocal } from './helpers/local';
import { inlineViews, VIEWS_SQL, type View } from '../api/adapters/views';

const { actors, run, sql, ctx } = useLocal('snapshot-progress');
const head = 'a'.repeat(40),
	runner = 'b'.repeat(40),
	tip = 'c'.repeat(40);

async function expectEvidence(intent: string, pass: true | null) {
	const { BOARD_SQL } = await import('../api/ops/intents');
	const detail = await run('intent.get', { intent });
	const progress = (await run('intent.progress'))[intent];
	const board = await sql(BOARD_SQL);
	const card = board.find((r) => r.id === intent);
	// What Neon's live feed is given reads no view and says the same.
	const fed = inlineViews(BOARD_SQL, await sql<View>(VIEWS_SQL));
	expect(fed).not.toMatch(/delivery\.(board|pending|stageable)\b/);
	expect(await sql(fed)).toEqual(board);
	expect(detail.gates.filter((g: { required: boolean }) => g.required)).toMatchObject([{ pass }]);
	expect(progress.green).toBe(Number(pass));
	expect(card.progress).toEqual(progress);
}

test('stream progress binds the admitted revision to its policy, gate source, mount and baseline', async () => {
	const { bind, plan } = await import('../api/gates');
	const path = 'gates/progress.test.ts';
	const gate = await activeGate(actors.admin, gateDef(path));
	const { id } = await run('intent.create', {
		title: 'Measure the admitted revision',
		state: 'working'
	});
	await run('intent.update', { intent: id, pr_number: 854 });
	await run('intent.require', { intent: id, gate: gate.id });
	await sql(
		`INSERT INTO verdict(id,gate_id,def_hash,commit_sha,value,pass,judge,ref,pr_number)
 VALUES(gen_random_uuid(),$1,$2,'old',1,true,'fixture','refs/pull/854/merge',854)`,
		[gate.id, gate.def_hash]
	);
	const expectGate = async (latest: unknown) => {
		const detail = await run('gate.get', { id: gate.id });
		const list = (await run('gate.library')).find((entry: { id: string }) => entry.id === gate.id);
		expect(detail.verdicts[0].commit_sha).toBe('old');
		expect(list.latest).toEqual(detail.latest);
		expect(detail.latest).toEqual(latest);
	};
	await expectEvidence(id, null);
	await expectGate(null);
	const [row] = await sql(
		'SELECT runner,rule,tolerance,source_hash AS source FROM gate_def WHERE gate_id=$1',
		[gate.id]
	);
	const obligation = bind({ ...row, baseline: null }, path);
	const proposal = plan([obligation], [obligation]);
	const { register } = await import('../api/ops/snapshot');
	await register(ctx.db.pool, proposal);
	const { policy } = proposal;
	await sql('insert into delivery.stream(verified,policy,runner) values($1,$2,$3)', [
		tip,
		policy,
		runner
	]);
	await expectEvidence(id, null);
	await expectGate(null);
	const [{ revision }] = await sql(
		"insert into delivery.change(intent,head,review,state) values($1,$2,$3,'verified') returning id as revision",
		[id, head, policy]
	);
	await expectEvidence(id, null);
	await sql(
		`insert into delivery.snapshot(base,policy,members,candidate,manifest,artifact,proof,state,runner_sha,verdicts)
 values($1,$2,array[$3::bigint],$4,$2,$2,$2,'green',$5,$6)`,
		[head, policy, revision, tip, runner, { [obligation.key]: true }]
	);
	await expectEvidence(id, null);
	await expectGate(null);
	const reading = { key: obligation.key, value: 1 };
	const verified = expect.objectContaining({
		snapshot: expect.any(String),
		pass: true,
		value: 1,
		limit: 1,
		commit_sha: tip
	});
	for (const values of [
		[reading, reading],
		[{ ...reading, value: 0 }],
		[{ ...reading, key: policy }]
	]) {
		await sql('update delivery.snapshot set readings=$1,finished_at=now()', [
			JSON.stringify(values)
		]);
		await expectEvidence(id, null);
		await expectGate(null);
	}
	await sql('update delivery.snapshot set readings=$1,finished_at=now()', [
		JSON.stringify([reading])
	]);
	await expectEvidence(id, true);
	await expectGate(verified);
	await sql('update delivery.stream set verified=$1', [runner]);
	await expectGate(null);
	await sql('update delivery.stream set verified=$1', [tip]);
	await sql("insert into pr_facts(pr_number,head_sha,facts) values(854,$1,'{}')", [tip]);
	await expectEvidence(id, null);
	await sql('update pr_facts set head_sha=$1 where pr_number=854', [head]);
	await sql('update delivery.snapshot set conflicts=members');
	await expectEvidence(id, null);
	await sql("update delivery.snapshot set conflicts='{}',runner_sha=$1", [tip]);
	await expectEvidence(id, null);
	await expectGate(null);
	await sql('update delivery.snapshot set runner_sha=$1,verdicts=$2', [runner, { [policy]: true }]);
	await expectEvidence(id, null);
	await expectGate(null);
	await sql('update delivery.snapshot set verdicts=$1', [{ [obligation.key]: true }]);
	await expectEvidence(id, true);
	await sql('update delivery.snapshot set policy=$1', [obligation.key]);
	await expectEvidence(id, null);
	await expectGate(null);
	await sql('update delivery.snapshot set policy=$1', [policy]);
	await sql('update delivery.obligation set location=$1', ['gates/other.test.ts']);
	await expectEvidence(id, null);
	await expectGate(null);
	await sql('update delivery.obligation set location=$1', [path]);
	await sql('insert into baseline(id,gate_id,value,commit_sha) values(gen_random_uuid(),$1,1,$2)', [
		gate.id,
		tip
	]);
	await expectEvidence(id, null);
	await expectGate(null);
	const library = await run('gate.library');
	const detail = await run('intent.get', { intent: id });
	const byId = (g: { id: string }) => g.id === gate.id;
	expect((await run('gate.get', { id: gate.id })).baseline).toBe(1);
	expect(library.find(byId).baseline).toBe(1);
	expect(detail.gates.find(byId).baseline).toBe(1);
	await sql('delete from baseline where gate_id=$1', [gate.id]);
	await expectGate(verified);
	await expectEvidence(id, true);
	await sql("update delivery.change set state='superseded' where id=$1", [revision]);
	await sql('update pr_facts set head_sha=$1 where pr_number=854', [tip]);
	await sql("insert into delivery.change(intent,head,review,state) values($1,$2,$3,'verified')", [
		id,
		tip,
		policy
	]);
	await expectEvidence(id, null);
});
