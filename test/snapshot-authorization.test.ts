import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { releaseFixture } from './helpers/release-fixture';
import { register as registerKey } from './helpers/release-key';
import { beforeEach, expect, test } from 'bun:test';
import { bind, digest, sourceHash, plan, verdicts } from '../api/gates/snapshot';
import { liveRelease } from './helpers/live-release';
import { selectAuthorization, withDeploymentPreflight } from '../delivery/authorization';

const { ctx, actors, sql, start, signature, run, recorder } = liveRelease('authorization');
const runner = 'b'.repeat(40);
const manifest = '3'.repeat(64);
const check = bind(
	{ runner: 'test', source: '1'.repeat(64), rule: '== 1', baseline: null, tolerance: 0 },
	'gates/auth.test.ts'
);
const policy = plan([check], [check]);

beforeEach(async () => {
	recorder.dispatched.length = 0;
	await sql(
		'truncate delivery.stage_evidence,delivery.release,delivery.snapshot,delivery.change,delivery.stream restart identity'
	);
	const { register } = await import('../api/ops/snapshot');
	const db = ctx.db.pool;
	await register(db, policy);
	await sql('insert into delivery.stream(verified,policy,runner) values($1,$2,$3)', [
		'a'.repeat(40),
		policy.policy,
		runner
	]);
});
async function verified(seed: string, value = 1, artifact = seed.repeat(64)) {
	const j = await start(seed);
	const readings = [{ key: check.key, value }];
	const { proof, results } = verdicts(policy, readings, j.snapshot, manifest, artifact);
	await sql('select delivery.finish($1,$2,$3,$4,$5,$6,$7)', [
		j.snapshot,
		j.candidate,
		manifest,
		proof,
		artifact,
		JSON.stringify(results),
		JSON.stringify(readings)
	]);
	return { ...j, artifact };
}

test('only the current green artifact can stage, only signed bytes can go live, and reads never consume a receipt', async () => {
	const db = ctx.db.pool;
	const next = (id: string) => selectAuthorization(db, 'next', id);
	const live = (id: string) => selectAuthorization(db, 'live', id);
	await expect(next('1')).rejects.toThrow();
	for (const id of ['', '01', '-1', '9223372036854775808'])
		await expect(next(id)).rejects.toThrow('Invalid');
	await expect(selectAuthorization(db, 'other' as never, '1')).rejects.toThrow('Invalid');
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

// Construct a real package proof. The test authenticator signs the evidence
// presented by Live, including a deliberately inconsistent stage observation.
async function signedPackage(seed: string, wrongSite = false) {
	const db = ctx.db.pool;
	const dir = mkdtempSync(join(tmpdir(), 'maia-auth-'));
	try {
		mkdirSync(join(dir, 'api'));
		for (const file of ['neon.ts', 'api/jobs.ts']) writeFileSync(join(dir, file), 'export {}');
		const path = join(dir, 'release.tar');
		const bytes = releaseFixture(seed.repeat(40));
		writeFileSync(path, bytes);
		const { snapshot, candidate, artifact } = await verified(seed, 1, sourceHash(bytes));
		const checked = (env: 'live' | 'next', use: Parameters<typeof withDeploymentPreflight>[5]) =>
			withDeploymentPreflight(db, env, snapshot, path, dir, use);
		const forbidden = async () => {
			throw Error('unexpected callback');
		};
		await expect(checked('live', forbidden)).rejects.toThrow('unauthorized');
		writeFileSync(path, releaseFixture('0'.repeat(40)));
		await expect(checked('next', forbidden)).rejects.toThrow(/artifact|candidate|archive/i);
		writeFileSync(path, bytes);
		let root = '';
		await expect(
			checked('next', async (plan) => {
				root = plan.root;
				expect(existsSync(root)).toBe(true);
				throw Error('preflight failed');
			})
		).rejects.toThrow('preflight failed');
		expect(existsSync(root)).toBe(false);
		const stage = await withDeploymentPreflight(
			db,
			'next',
			snapshot,
			path,
			dir,
			async (plan, auth, signal) => {
				expect(signal.aborted).toBe(false);
				root = plan.root;
				await expect(checked('next', forbidden)).rejects.toThrow('target busy');
				expect(existsSync(join(root, 'dist/fn/index.mjs'))).toBe(true);
				const bundle = plan.bundle,
					site = wrongSite ? '8'.repeat(64) : plan.site;
				const health = digest('deployment', [snapshot, candidate, artifact, 'next', bundle, site]);
				return {
					snapshot,
					candidate,
					artifact,
					manifest,
					verifier: auth.verifier,
					details: { bundle, site, health }
				};
			}
		);
		expect(existsSync(root)).toBe(false);
		const runId = '991' + snapshot;
		const evidence = digest('stage', [stage, runner, runId, '1']);
		await sql('select delivery.stage($1,$2,$3)', [snapshot, artifact, evidence]);
		await sql(
			`insert into delivery.stage_evidence(snapshot,candidate,manifest,artifact,policy,runner_sha,run_id,attempt,evidence,details)
 values($1,$2,$3,$4,$5,$6,$7,'1',$8,$9)`,
			[
				snapshot,
				candidate,
				manifest,
				artifact,
				policy.policy,
				runner,
				runId,
				evidence,
				JSON.stringify(stage.details)
			]
		);
		const sign = await registerKey(sql, actors.admin.id, 'credential-' + seed);
		const { id: release, digest: review } = await run('release.pending');
		const { challenge } = await run('release.challenge', { release, digest: review });
		const { receipt } = await run('release.sign', { release, response: sign(challenge) });
		if (wrongSite) {
			await expect(checked('live', forbidden)).rejects.toThrow('differs from staged bytes');
			return;
		}
		expect(
			await checked('live', async (plan, auth) => {
				root = plan.root;
				expect(auth).toMatchObject({
					env: 'live',
					signature: receipt,
					site: plan.site,
					bundle: plan.bundle
				});
				await expect(checked('live', forbidden)).rejects.toThrow('target busy');
				return 'accepted';
			})
		).toBe('accepted');
		expect(existsSync(root)).toBe(false);
		await sql('select delivery.observe($1,$2,$3,$4)', [snapshot, candidate, artifact, evidence]);
		await expect(checked('live', forbidden)).rejects.toThrow('unauthorized');
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}

test('trusted preflight serializes the target, rejects changed archives and releases every temporary directory', async () => {
	await signedPackage('7');
	await signedPackage('8', true);
}, 30000);
