import { expect, test } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { bind, plan, sourceHash, verdicts } from '../api/gates/snapshot';
import { register } from '../api/ops/snapshot';
import { selectAuthorization } from '../delivery/authorization';
import { collect } from '../delivery/verify';
import { liveRelease } from './helpers/live-release';

const { ctx, sql, start, signature, run, recorder } = liveRelease('snapshot-recovery');

test('lost signing and deployment replies recover from stored proof without another verifier', async () => {
	const db = ctx.db.pool;
	const bytes = Buffer.from('console.log(1);');
	const source = sourceHash(bytes);
	const check = bind(
		{ runner: 'metric', source, rule: '== 1', baseline: null, tolerance: 0 },
		'metric.ts'
	);
	const policy = plan([check], [check]);
	await register(db, policy);
	const runner = 'b'.repeat(40);
	await sql('insert into delivery.stream(verified,policy,runner) values($1,$2,$3)', [
		'a'.repeat(40),
		policy.policy,
		runner
	]);
	const j = await start('c');
	const { snapshot, candidate, artifact } = j;
	const manifest = '3'.repeat(64);
	const root = mkdtempSync(join(tmpdir(), 'maia-recovery-'));
	writeFileSync(join(root, check.path), bytes);
	const readings = await collect(root, { checks: [check] }, 1).finally(() =>
		rmSync(root, { recursive: true, force: true })
	);
	expect(readings).toEqual([{ key: check.key, value: 1 }]);
	const { proof, results } = verdicts(policy, readings, snapshot, manifest, artifact);
	await sql('select delivery.finish($1,$2,$3,$4,$5,$6,$7)', [
		snapshot,
		candidate,
		manifest,
		proof,
		artifact,
		JSON.stringify(results),
		JSON.stringify(readings)
	]);
	await j.attest();
	// Replace the fixture's placeholder policy with the registered obligation.
	await sql('update delivery.stage_evidence set policy=$1 where snapshot=$2', [
		policy.policy,
		snapshot
	]);

	const recover = () => selectAuthorization(db, 'live', snapshot);
	await expect(recover()).rejects.toThrow('unauthorized');
	const request = await signature();
	const loseReply = (result: Promise<unknown>) =>
		expect(
			result.then(() => {
				throw Error('reply lost');
			})
		).rejects.toThrow('reply lost');
	await loseReply(run('release.sign', request));
	await expect(run('release.sign', request)).rejects.toThrow();
	const [{ receipt }] = await sql('select receipt from delivery.release where observed is null');
	const expected = {
		snapshot,
		candidate,
		artifact,
		manifest,
		runner,
		verifier: '1',
		env: 'live' as const,
		signature: receipt,
		bundle: artifact,
		site: manifest
	};
	expect(await recover()).toEqual(expected);
	await sql('update delivery.snapshot set readings=$1 where id=$2', [
		JSON.stringify([{ key: check.key, value: 0 }]),
		snapshot
	]);
	await expect(recover()).rejects.toThrow('verification');
	await sql('update delivery.snapshot set readings=$1 where id=$2', [
		JSON.stringify(readings),
		snapshot
	]);
	expect(await recover()).toEqual(expected);
	await loseReply(j.observe());
	expect(await sql('select receipt,observed from delivery.release')).toEqual([
		{ receipt, observed: '1'.repeat(64) }
	]);
	await expect(recover()).rejects.toThrow('unauthorized');
	await expect(j.observe()).rejects.toThrow('unexpected deployment');
	expect(await j.phase()).toBe('live');
	expect(await sql('select proof,readings from delivery.snapshot')).toEqual([{ proof, readings }]);
	expect(recorder.dispatched).toHaveLength(1);
});
