import { assign, finishBatch } from './snapshot';
import { bind, plan, verdicts } from '../../api/gates';
import type { Local } from './local';

// Run the real queue and measurement transactions for one fixture gate.
// Only the external checkout, runner and artifact identifiers are synthetic.
export async function verifyGate(
	ctx: Local['ctx'],
	intent: string,
	gate: { id: string; def_hash: string },
	value = 1
) {
	const sql: Local['sql'] = ctx.db.query;
	const [{ path, ...spec }] = await sql(
		`select spec->>'path' as path,runner,rule,tolerance,source_hash as source
 from gate_def where gate_id=$1 and def_hash=$2`,
		[gate.id, gate.def_hash]
	);
	const o = bind({ ...spec, baseline: null }, path);
	const p = plan([o], [o]);
	const base = 'f'.repeat(40);
	const { register } = await import('../../api/ops/snapshot');
	await register(ctx.db.pool, p);
	await sql(
		'insert into delivery.stream(verified,policy,runner) values($1,$2,$1) on conflict(singleton) do update set policy=excluded.policy',
		[base, p.policy]
	);
	await sql('select delivery.admit($1,$2,$3)', [
		intent,
		gate.id.replaceAll('-', '').padStart(40, '0'),
		o.key
	]);
	const [{ snapshot }] = await sql('select id::text as snapshot from delivery.take()');
	const candidate = snapshot.padStart(40, '1');
	await sql("select delivery.compose($1,'{}',$2,$3,'{}')", [snapshot, candidate, p.policy]);
	await assign(sql, snapshot, base);
	const readings = [{ key: o.key, value }];
	const { results, proof } = verdicts(p, readings, snapshot, p.policy, o.key);
	await finishBatch(
		sql,
		{ snapshot, candidate, manifest: p.policy },
		proof,
		o.key,
		results,
		readings
	);
	return { candidate, snapshot };
}
