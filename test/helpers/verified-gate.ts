import { bind, plan, verdicts } from '../../api/gates';
import type { Local } from './local';

// Run the real queue and measurement transactions for one fixture gate.
// Only the external checkout, runner and artifact identifiers are synthetic.
export async function verifyGate(
	sql: Local['sql'],
	intent: string,
	gate: { id: string; def_hash: string },
	value = 1
) {
	const [{ path, ...spec }] = await sql(
		`select spec->>'path' as path,runner,rule,tolerance,source_hash as source
 from gate_def where gate_id=$1 and def_hash=$2`,
		[gate.id, gate.def_hash]
	);
	const o = bind({ ...spec, baseline: null }, path);
	const p = plan([o], [o]);
	const base = 'f'.repeat(40);
	await sql('insert into delivery.obligation values ($1,$2,$3,$4) on conflict do nothing', [
		o.key,
		o.mount,
		path,
		o.check
	]);
	await sql('insert into delivery.policy values ($1,$2) on conflict do nothing', [
		p.policy,
		p.required
	]);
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
	await sql('update delivery.snapshot set requested_at=now(),runner_sha=$2 where id=$1', [
		snapshot,
		base
	]);
	await sql('select delivery.assign($1,$2)', [snapshot, snapshot]);
	const readings = [{ key: o.key, value }];
	const { results, proof } = verdicts(p, readings, snapshot, p.policy, o.key);
	await sql('select delivery.finish($1,$2,$3,$4,$5,$6,$7)', [
		snapshot,
		candidate,
		p.policy,
		proof,
		o.key,
		JSON.stringify(results),
		JSON.stringify(readings)
	]);
	return { candidate, snapshot };
}
