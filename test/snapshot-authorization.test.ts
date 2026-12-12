import { expect, test } from 'bun:test';
import { bind, plan, verdicts } from '../api/gates/snapshot';
import { liveRelease } from './helpers/live-release';
import { selectAuthorization } from '../delivery/authorization';

const { ctx, sql, start, signature, run } = liveRelease('authorization');
const runner = 'b'.repeat(40);
const manifest = '3'.repeat(64);
const check = bind(
	{ runner: 'test', source: '1'.repeat(64), rule: '== 1', baseline: null, tolerance: 0 },
	'gates/auth.test.ts'
);
const policy = plan([check], [check]);

async function verified(seed: string, value = 1) {
	const j = await start(seed);
	const readings = [{ key: check.key, value }];
	const { proof, results } = verdicts(policy, readings, j.snapshot, manifest, j.artifact);
	await sql('select delivery.finish($1,$2,$3,$4,$5,$6,$7)', [
		j.snapshot,
		j.candidate,
		manifest,
		proof,
		j.artifact,
		JSON.stringify(results),
		JSON.stringify(readings)
	]);
	return j;
}

test('only the current green artifact can stage, only signed bytes can go live, and reads never consume a receipt', async () => {
	const { register } = await import('../api/ops/snapshot');
	const db = ctx.db.pool;
	const next = (id: string) => selectAuthorization(db, 'next', id);
	const live = (id: string) => selectAuthorization(db, 'live', id);
	await expect(next('1')).rejects.toThrow();
	for (const id of ['', '01', '-1', '9223372036854775808'])
		await expect(next(id)).rejects.toThrow('Invalid');
	await expect(selectAuthorization(db, 'other' as never, '1')).rejects.toThrow('Invalid');
	await register(db, policy);
	await sql('insert into delivery.stream(verified,policy,runner) values($1,$2,$3)', [
		'a'.repeat(40),
		policy.policy,
		runner
	]);
	const red = await verified('c', 0);
	await expect(next(red.snapshot)).rejects.toThrow();
	const stale = await verified('d');
	expect((await next(stale.snapshot)).artifact).toBe(stale.artifact);
	const j = await verified('e');
	const { snapshot, candidate, artifact } = j;
	await expect(next(stale.snapshot)).rejects.toThrow();
	const expected = { snapshot, candidate, artifact, manifest, runner, verifier: '3' };
	expect(await next(snapshot)).toEqual({ ...expected, env: 'next' });
	await expect(live(snapshot)).rejects.toThrow();
	await sql('update delivery.snapshot set artifact=$1 where id=$2', ['6'.repeat(64), snapshot]);
	await expect(next(snapshot)).rejects.toThrow('verification');
	await sql('update delivery.snapshot set artifact=$1 where id=$2', [artifact, snapshot]);
	await j.stage();
	await expect(next(snapshot)).rejects.toThrow();
	await expect(live(snapshot)).rejects.toThrow();
	await j.attest();
	// The shared release fixture has a placeholder policy. It must not be signable.
	await expect(run('release.pending')).rejects.toThrow('stage_unattested');
	await sql('update delivery.stage_evidence set policy=$1 where snapshot=$2', [
		policy.policy,
		snapshot
	]);
	await expect(live(snapshot)).rejects.toThrow();
	const { receipt } = await run('release.sign', await signature());
	const approved = {
		...expected,
		env: 'live' as const,
		signature: receipt,
		bundle: artifact,
		site: manifest
	};
	expect(await live(snapshot)).toEqual(approved);
	expect(Object.isFrozen(await live(snapshot))).toBe(true);
	const later = await verified('f');
	await expect(next(later.snapshot)).rejects.toThrow();
	await expect(live(later.snapshot)).rejects.toThrow();
	expect(await live(snapshot)).toEqual(approved);
	await sql('update delivery.stream set runner=$1', ['9'.repeat(40)]);
	await expect(live(snapshot)).rejects.toThrow();
	await sql('update delivery.stream set runner=$1', [runner]);
	await sql('update delivery.release set receipt=$1 where snapshot=$2', ['8'.repeat(64), snapshot]);
	await expect(live(snapshot)).rejects.toThrow('signature');
	await sql('update delivery.release set receipt=$1 where snapshot=$2', [receipt, snapshot]);
	await sql("update delivery.stage_evidence set details=details-'site' where snapshot=$1", [
		snapshot
	]);
	await expect(live(snapshot)).rejects.toThrow();
	await sql(
		"update delivery.stage_evidence e set details=r.signed_payload->'stage'->'details' from delivery.release r where e.snapshot=r.snapshot"
	);
	expect(await live(snapshot)).toEqual(approved);
	await j.observe();
	await expect(live(snapshot)).rejects.toThrow();
	expect((await next(later.snapshot)).artifact).toBe(later.artifact);
}, 30000);
