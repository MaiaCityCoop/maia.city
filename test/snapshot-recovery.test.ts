import { expect, test } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { bind, sourceHash } from '../api/gates/snapshot';
import { selectAuthorization } from '../delivery/authorization';
import { collect } from '../delivery/verify';
import { liveRelease } from './helpers/live-release';

const bytes = Buffer.from('console.log(1);');
const source = sourceHash(bytes);
const check = bind(
	{ runner: 'metric', source, rule: '== 1', baseline: null, tolerance: 0 },
	'metric.ts'
);
const { ctx, sql, activate, start, signature, run, recorder, runner, manifest } = liveRelease(
	'snapshot-recovery',
	check
);

test('lost signing and deployment replies recover from stored proof without another verifier', async () => {
	const db = ctx.db.pool;
	await activate();
	const j = await start('c');
	const { snapshot, candidate, artifact } = j;
	const root = mkdtempSync(join(tmpdir(), 'maia-recovery-'));
	writeFileSync(join(root, check.path), bytes);
	const readings = await collect(root, { checks: [check] }, 1).finally(() =>
		rmSync(root, { recursive: true, force: true })
	);
	expect(readings).toEqual([{ key: check.key, value: 1 }]);
	const proof = await j.measured(readings);
	await j.attest();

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
