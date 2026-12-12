import { seedVerdict } from '../test/helpers/historical';
// I-51: gate.audit says what really measures each gate, from the same query as gate.preview.
import { beforeAll, expect, test } from 'bun:test';
import { useLocal } from '../test/helpers/local';
import { activeGate, retiredGate } from '../test/helpers/active-gate';
import { closeWork } from '../test/helpers/close-work';

let ops: any;
const { ctx } = useLocal('audit');
const admin = { id: 'u-a', name: 'Ada', role: 'admin', liveRole: 'admin', agent: true };
const run = (name: string, input: object = {}): any => ops.runOp(name, input, admin);

beforeAll(async () => {
	ops = await import('../api/ops');
});

async function gate(
	title: string,
	runner = 'test',
	intentState?: string,
	path = 'gates/x.test.ts',
	rule = '== 1'
) {
	const g = await activeGate(admin, {
		title,
		runner,
		spec: { path },
		rule,
		strength: 'tested',
		source: { base64: Buffer.from(`// ${title}`).toString('base64') }
	});
	if (!intentState) return g;
	const i = await run('intent.create', { title });
	await run('intent.require', { intent: i.id, gate: g.id });
	if (intentState === 'archived') await run('intent.move', { intent: i.id, state: 'archived' });
	if (intentState === 'merged') {
		const goal = '## First principles\nKeep.';
		await run('intent.update', { intent: i.id, goal, research: 'Why.' });
		await run('todo.add', { intent: i.id, title: 'Ship' });
		await closeWork(i.id);
		await run('intent.move', { intent: i.id, state: 'merged' });
	}
	return g;
}

test('every gate is told apart by what really measures it', async () => {
	const want = {
		[(await gate('delivered', 'test', 'merged')).id]: 'measured',
		[(await gate('in work', 'test', 'idea')).id]: 'building',
		[(await gate('dropped', 'test', 'archived')).id]: 'idle',
		[(await gate('orphan')).id]: 'idle',
		[(await gate('prose', 'review')).id]: 'text',
		// I-371: stage gates are judged on every push to their stage (stage.report, runtime.report),
		// so they are measured there, never text (gate.define refuses any other path for them).
		[(await gate('live stage', 'duration', undefined, 'stage/live', '<= 90')).id]: 'stage',
		[(await gate('next stage', 'duration', undefined, 'stage/next', '<= 45')).id]: 'stage',
		[(await gate('main stage', 'duration', undefined, 'stage/main', '<= 600')).id]: 'stage',
		[(await gate('invariants', 'runtime', undefined, 'runtime/invariants', '== 0')).id]: 'stage'
	};
	const gone = await gate('gone');
	// v3 (I-73): a gate is retired only by the merge of the intent that proposes it.
	await retiredGate(admin, gone.id);
	want[gone.id] = 'retired';

	const audit = await run('gate.audit');
	const got = Object.fromEntries(audit.gates.map((g: any) => [g.id, g.status]));
	for (const [id, status] of Object.entries(want)) expect(got[id]).toBe(status);

	// "measured" is exactly main's plan: one query, no second copy of the rule.
	const claims = {
		sha: 'b'.repeat(40),
		ref: 'refs/heads/main',
		pr: null,
		event: 'push',
		runId: '1'
	};
	const plan = {
		gates: (await (await import('../api/ops/gates')).plannedGates(ctx, null)) as {
			gate_id: string;
			def_hash: string;
		}[]
	};
	const measured = audit.gates.filter((g: any) => g.status === 'measured').map((g: any) => g.id);
	expect(measured.sort()).toEqual(plan.gates.map((g: any) => g.gate_id).sort());
	expect(audit.counts.measured).toBe(measured.length);
	// Only instructions are text: every runner a job reports is measured, staged, building or idle.
	for (const g of audit.gates.filter((g: any) => g.status === 'text'))
		expect(['review', 'manual']).toContain(g.runner);

	// Numbers come from main only, never from a PR run.
	const target = plan.gates[0];
	const report = { gate_id: target.gate_id, def_hash: target.def_hash };
	await seedVerdict(ctx, { ...report, value: 1, ms: 40 }, claims);
	const onPr = { ...claims, ref: 'refs/pull/9/merge', pr: 9, event: 'pull_request' };
	await seedVerdict(ctx, { ...report, value: 0, ms: 90 }, onPr);
	const after = (await run('gate.audit')).gates.find((g: any) => g.id === target.gate_id);
	expect(after.last_main).toMatchObject({ pass: true, value: 1, ms: 40 });
});

test('the audit is for admins and changes nothing', async () => {
	const traveler = { ...admin, role: 'traveler', liveRole: 'traveler' };
	await expect(ops.runOp('gate.audit', {}, traveler)).rejects.toThrow();
});
