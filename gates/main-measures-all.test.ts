import { parsePreview } from '../api/gates/preview';
import { bind, verdicts, type Reading } from '../api/gates/snapshot';
import { beforeAll, expect, test } from 'bun:test';

import type { User } from '../api/identity';
import { activeGate } from '../test/helpers/active-gate';
import { gateDef } from '../test/helpers/fixtures';
import { useLocal } from '../test/helpers/local';

const person: User = { id: 'u-ada', name: 'Ada', role: 'admin', liveRole: 'admin', agent: false };
const { provide, run, ctx, sql } = useLocal('gate-main-all', { as: person });

beforeAll(async () => {
	provide('forge', null);
});

async function gate(title: string, skill?: string, scope = 'global') {
	return (await activeGate(
		person,
		gateDef(`gates/${title}.test.ts`, {
			title,
			scope,
			...(skill ? { skill } : {})
		})
	)) as { id: string; def_hash: string };
}
const planIds = async () => {
	const { plannedGates } = await import('../api/ops/gates');
	return new Set((await plannedGates(ctx, null)).map((g) => g.gate_id));
};
let b: { id: string; def_hash: string };
test('every active global and Security gate remains in the policy preview', async () => {
	const a = await gate('main-all-alpha', 'Security');
	b = await gate('main-all-beta', 'Coding');
	const security = await gate('security-referenced', 'Security', 'referenced');
	const ids = await planIds();
	expect(ids.has(security.id)).toBe(true);
	const { id } = await run('intent.create', { title: 'First policy' });
	const preview = await run('gate.preview', { intent: id });
	expect(parsePreview(preview).mapping.map((g) => g.original)).toContain(security.def_hash);
	expect(ids.has(a.id)).toBe(true);
	expect(ids.has(b.id)).toBe(true);
	for (const gate of await run('gate.list', { limit: 500 }))
		if (gate.state === 'active' && ['test', 'metric', 'proof'].includes(gate.runner))
			expect(ids.has(gate.id)).toBe(true);
});
const quality = async () => (await run('harness.metrics')).quality;
test('verified coverage names the first missing signed check and rejects stale or duplicate evidence', async () => {
	const { register } = await import('../api/ops/snapshot');
	const { policyPlan } = await import('../api/ops/policy-plan');
	const { id } = await run('intent.create', { title: 'Coverage', state: 'working' });
	const p = await policyPlan(ctx, id);
	const beta = p.protected.find((g) => g.path === 'gates/main-all-beta.test.ts')!;
	const name = ((await run('gate.list', { limit: 500 })) as { id: string; name: string }[]).find(
		(g) => g.id === b.id
	)!.name;
	const tip = 'b'.repeat(40),
		runner = 'c'.repeat(40);
	await register(ctx.db.pool, p);
	await sql('insert into delivery.stream(verified,policy,runner) values($1,$2,$3)', [
		tip,
		p.policy,
		runner
	]);
	const extra = await gate('unsigned', 'Coding', 'referenced');
	await run('intent.require', { intent: id, gate: extra.id });
	expect((await planIds()).has(extra.id)).toBe(false);
	const updated = await policyPlan(ctx, id);
	expect(updated.required).toHaveLength(p.required.length + 1);
	expect(updated.required).toEqual(expect.arrayContaining(p.required));
	expect((await quality()).missing).toBeNull();
	const all = p.required.map((key) => ({ key, value: 1 }));
	const measure = (rows: Reading[]) => verdicts(p, rows, '1', p.policy, p.policy);
	const { results, proof } = measure(all);
	await sql(
		`insert into delivery.snapshot(base,policy,members,candidate,manifest,artifact,proof,state,runner_sha,verdicts,finished_at)
 values($1,$2,array[1::bigint],$3,$2,$2,$4,'green',$1,$5,now())`,
		[runner, p.policy, tip, proof, results]
	);
	const others = all.filter((r) => r.key !== beta.key);
	const stale = bind({ ...beta.check, source: 'f'.repeat(64) }, beta.path);
	const read = async (rows: Reading[]) => {
		await sql('update delivery.snapshot set readings=$1', [JSON.stringify(rows)]);
		return quality();
	};
	for (const rows of [
		others,
		[...others, { key: stale.key, value: 1 }],
		[...all, { key: beta.key, value: 1 }]
	]) {
		expect(() => measure(rows)).toThrow();
		const q = await read(rows);
		expect(q.missing).toEqual([name]);
		expect(q.rising).toContain('missing');
	}
	const q = await read(all);
	expect(q.missing).toEqual([]);
	expect(q.rising).not.toContain('missing');
	await sql('update delivery.snapshot set runner_sha=$1', [tip]);
	expect((await quality()).missing).toBeNull();
	await sql('update delivery.snapshot set runner_sha=$1,policy=$2', [runner, beta.key]);
	expect((await quality()).missing).toBeNull();
});
