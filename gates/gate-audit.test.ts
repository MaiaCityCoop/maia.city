import { activate } from '../test/helpers/snapshot';
import { defHash } from '../api/gates';
import { gateDef, b64 } from '../test/helpers/fixtures';
import { historicalPR, historicalMain, seedVerdict } from '../test/helpers/historical';
// I-51: gate.audit says what really measures each gate, from the same query as gate.preview.
import { beforeAll, expect, test } from 'bun:test';
import { useLocal } from '../test/helpers/local';
import { activeGate, retiredGate } from '../test/helpers/active-gate';

let ops: any;
const { ctx, sql } = useLocal('audit');
const admin = { id: 'u-a', name: 'Ada', role: 'admin', liveRole: 'admin', agent: true };
const run = (name: string, input: object = {}): any => ops.runOp(name, input, admin);

beforeAll(async () => {
	ops = await import('../api/ops');
});

async function gate(title: string, runner = 'test', intentState?: string) {
	const g = await activeGate(
		admin,
		gateDef(`gates/${title.replaceAll(' ', '-')}.test.ts`, {
			title,
			runner,
			source: { base64: b64(`// ${title}`) }
		})
	);
	if (!intentState) return g;
	const i = await run('intent.create', { title });
	await run('intent.require', { intent: i.id, gate: g.id });
	if (intentState === 'archived') await run('intent.move', { intent: i.id, state: 'archived' });
	// A stored label must never inject a check into an installed policy.
	if (intentState === 'merged') await sql("UPDATE intent SET state='merged' WHERE id=$1", [i.id]);
	return g;
}

test('every gate is told apart by what really measures it', async () => {
	const { register } = await import('../api/ops/snapshot');
	const { policyPlan } = await import('../api/ops/policy-plan');
	const kept = await gate('unlinked');
	const { id } = await run('intent.create', { title: 'Install' });
	const full = await policyPlan(ctx, id);
	await register(ctx.db.pool, full);
	await activate(sql, full.policy);
	const want = {
		[kept.id]: 'measured',
		[(await gate('historical', 'test', 'merged')).id]: 'building',
		[(await gate('in work', 'test', 'idea')).id]: 'building',
		[(await gate('dropped', 'test', 'archived')).id]: 'idle',
		[(await gate('orphan')).id]: 'idle',
		[(await gate('prose', 'review')).id]: 'text'
	};
	const gone = await gate('gone');
	await retiredGate(admin, gone.id);
	want[gone.id] = 'retired';

	const audit = await run('gate.audit');
	const got = Object.fromEntries(audit.gates.map((g: any) => [g.id, g.status]));
	for (const [id, status] of Object.entries(want)) expect(got[id]).toBe(status);

	// "measured" is exactly main's plan: one query, no second copy of the rule.
	const claims = historicalMain('b'.repeat(40), '1');
	const plan = {
		gates: (await (await import('../api/ops/gates')).plannedGates(ctx, null)) as {
			gate_id: string;
			def_hash: string;
		}[]
	};
	const measured = audit.gates.filter((g: any) => g.status === 'measured').map((g: any) => g.id);
	expect(measured.sort()).toEqual(plan.gates.map((g: any) => g.gate_id).sort());
	expect(audit.counts.measured).toBe(measured.length);
	// Only instructions are text.
	for (const g of audit.gates.filter((g: any) => g.status === 'text'))
		expect(['review', 'manual']).toContain(g.runner);

	// Numbers come from main only, never from a PR run.
	const target = plan.gates[0];
	const report = { gate_id: target.gate_id, def_hash: target.def_hash };
	await seedVerdict(ctx, { ...report, value: 1, ms: 40 }, claims);
	const onPr = historicalPR(9, claims.sha, claims.runId);
	await seedVerdict(ctx, { ...report, value: 0, ms: 90 }, onPr);
	const after = (await run('gate.audit')).gates.find((g: any) => g.id === target.gate_id);
	expect(after.last_main).toMatchObject({ pass: true, value: 1, ms: 40 });
});

test.each([
	['duration', 'stage/live', '<= 90'],
	['duration', 'stage/next', '<= 45'],
	['duration', 'stage/main', '<= 600'],
	['runtime', 'runtime/invariants', '== 0'],
	['divergence', 'divergence/gate-sources', '== 0']
])(
	'preserve historical %s evidence at %s without accepting new reports',
	async (runner, path, rule) => {
		const { storeBlob } = await import('../api/ops/blob-store');
		const { storeVersion } = await import('../api/ops/gate-changes');
		const input = gateDef(path, { runner, rule });
		await expect(run('gate.define', input)).rejects.toThrow('bad_input');
		// Seed a pre-cutover row directly. Only the historical record can carry this runner.
		const source_hash = await storeBlob(ctx, new TextEncoder().encode(path), 'text/plain');
		const def = { runner, spec: { path }, rule, tolerance: 0, source_hash };
		const def_hash = defHash(def);
		const id = crypto.randomUUID();
		await sql(
			`insert into gate (id,title,runner,spec,rule,strength,state,def_hash)
	values ($1,$2,$3,$4,$5,'measured','active',$6)`,
			[id, path, runner, JSON.stringify(def.spec), rule, def_hash]
		);
		await storeVersion(ctx, id, def, def_hash, path, undefined);
		await seedVerdict(
			ctx,
			{ gate_id: id, def_hash, value: 0 },
			historicalMain('c'.repeat(40), '42')
		);
		const { id: intent } = await run('intent.create', { title: path });
		await expect(run('gate.define', { ...input, id, intent })).rejects.toThrow('bad_input');
		const audit = await run('gate.audit');
		expect(audit.gates.find((g: { id: string }) => g.id === id)).toMatchObject({
			state: 'active',
			runner,
			status: 'historical',
			last_main: { pass: true, value: 0 }
		});
		expect(audit.counts).not.toHaveProperty('stage');
		expect(audit.counts.historical).toBe(
			audit.gates.filter((g: { status: string }) => g.status === 'historical').length
		);
	}
);

test('the audit is for admins and changes nothing', async () => {
	const traveler = { ...admin, role: 'traveler', liveRole: 'traveler' };
	await expect(ops.runOp('gate.audit', {}, traveler)).rejects.toThrow();
});
