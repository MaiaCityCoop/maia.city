// Bun 1.4.4's rejects.toThrow stalls the in-process PGlite socket while matching.
// Native async assertions let the same transaction and rollback finish normally.
import { rejects } from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { deployArchive } from '../delivery/deploy-host';
import { rehearsal } from './helpers/deploy-host';
import { memoryNeon, pointerDatabase } from './helpers/memory-neon';
import { doorKey } from '../api/door';
import { LIVE_API_URL, NEXT_API_URL } from '../api/urls';
import { readActive } from '../delivery/pointer';
import {
	cpSync,
	readFileSync,
	existsSync,
	mkdirSync,
	symlinkSync,
	mkdtempSync,
	rmSync,
	writeFileSync
} from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { releaseFixture } from './helpers/release-fixture';
import { beforeEach, expect, test } from 'bun:test';
import { bind, digest } from '../api/gates/snapshot';
import { liveRelease } from './helpers/live-release';
import { selectAuthorization, withDeploymentPreflight } from '../delivery/authorization';

const check = bind(
	{ runner: 'test', source: '1'.repeat(64), rule: '== 1', baseline: null, tolerance: 0 },
	'gates/auth.test.ts'
);
const { ctx, sql, activate, start, signature, run, recorder, runner, manifest, policy } =
	liveRelease('authorization', check);

beforeEach(async () => {
	recorder.dispatched.length = 0;
	await sql(
		'truncate delivery.superseded_consent,delivery.stage_evidence,delivery.release,delivery.snapshot,delivery.change,delivery.stream restart identity'
	);
	await activate();
});
async function verified(seed: string, value = 1, artifact?: string) {
	const j = await start(seed, artifact);
	await j.measured([{ key: check.key, value }]);
	return j;
}

test('only the current green artifact can stage, only signed bytes can go live, and reads never consume a receipt', async () => {
	const db = ctx.db.pool;
	const next = (id: string) => selectAuthorization(db, 'next', id);
	const live = (id: string) => selectAuthorization(db, 'live', id);
	await rejects(next('1'), Error);
	for (const id of ['', '01', '-1', '9223372036854775808']) await rejects(next(id), /Invalid/);
	await rejects(selectAuthorization(db, 'other' as never, '1'), /Invalid/);
	const red = await verified('c', 0);
	await rejects(next(red.snapshot), Error);
	const stale = await verified('d');
	expect((await next(stale.snapshot)).artifact).toBe(stale.artifact);
	const j = await verified('e');
	const { snapshot, candidate, artifact } = j;
	await rejects(next(stale.snapshot), Error);
	const expected = { snapshot, candidate, artifact, manifest, runner, verifier: '3' };
	expect(await next(snapshot)).toEqual({ ...expected, env: 'next' });
	await rejects(live(snapshot), Error);
	await sql('update delivery.snapshot set artifact=$1 where id=$2', ['6'.repeat(64), snapshot]);
	await rejects(next(snapshot), /verification/);
	await sql('update delivery.snapshot set artifact=$1 where id=$2', [artifact, snapshot]);
	await j.stage();
	await rejects(next(snapshot), Error);
	await rejects(live(snapshot), Error);
	// Stage evidence for an unrelated policy must not be signable.
	await j.attest({ policy: '1'.repeat(64) });
	await rejects(run('release.pending'), /stage_unattested/);
	await sql('update delivery.stage_evidence set policy=$1 where snapshot=$2', [policy, snapshot]);
	await rejects(live(snapshot), Error);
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
	await rejects(next(later.snapshot), Error);
	await rejects(live(later.snapshot), Error);
	expect(await live(snapshot)).toEqual(approved);
	await sql('update delivery.stream set runner=$1', ['9'.repeat(40)]);
	await rejects(live(snapshot), Error);
	await sql('update delivery.stream set runner=$1', [runner]);
	await sql('update delivery.release set receipt=$1 where snapshot=$2', ['8'.repeat(64), snapshot]);
	await rejects(live(snapshot), /signature/);
	await sql('update delivery.release set receipt=$1 where snapshot=$2', [receipt, snapshot]);
	await sql("update delivery.stage_evidence set details=details-'site' where snapshot=$1", [
		snapshot
	]);
	await rejects(live(snapshot), Error);
	await sql(
		"update delivery.stage_evidence e set details=r.signed_payload->'stage'->'details' from delivery.release r where e.snapshot=r.snapshot"
	);
	expect(await live(snapshot)).toEqual(approved);
	await j.observe();
	await rejects(live(snapshot), Error);
	expect((await next(later.snapshot)).artifact).toBe(later.artifact);
}, 60000);

// Construct a real package proof. The test authenticator signs the evidence
// presented by Live, including a deliberately inconsistent stage observation.
async function signedPackage(seed: string, wrongSite = false) {
	const db = ctx.db.pool;
	const dir = mkdtempSync(join(tmpdir(), 'maia-auth-'));
	try {
		mkdirSync(join(dir, 'api'));
		const policyFiles = ['neon.ts', 'api/jobs.ts'];
		for (const file of policyFiles) cpSync(join(import.meta.dir, '..', file), join(dir, file));
		symlinkSync(join(import.meta.dir, '..', 'node_modules'), join(dir, 'node_modules'), 'dir');
		const path = join(dir, 'release.tar');
		const bytes = releaseFixture(seed.repeat(40), (files) => {
			for (const file of policyFiles) files.set(file, readFileSync(join(dir, file), 'utf8'));
		});
		writeFileSync(path, bytes);
		const { snapshot, candidate, artifact, attest } = await verified(
			seed,
			1,
			createHash('sha256').update(bytes).digest('hex')
		);
		const live = (id: string) => selectAuthorization(db, 'live', id);
		const checked = (env: 'live' | 'next', use: Parameters<typeof withDeploymentPreflight>[5]) =>
			withDeploymentPreflight(db, env, snapshot, path, dir, use);
		const forbidden = async () => {
			throw Error('unexpected callback');
		};
		await rejects(checked('live', forbidden), /unauthorized/);
		writeFileSync(path, releaseFixture('0'.repeat(40)));
		await rejects(checked('next', forbidden), /artifact|candidate|archive/i);
		writeFileSync(path, bytes);
		let root = '';
		let servedManifest: Uint8Array = new Uint8Array();
		await rejects(
			checked('next', async (plan) => {
				root = plan.root;
				expect(existsSync(root)).toBe(true);
				throw Error('preflight failed');
			}),
			/preflight failed/
		);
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
				// I-467: the deployment migrates this same database on live. While it runs it may hold its
				// own place in line, and nothing a migration of the delivery schema would wait for.
				const held = await sql(
					`select l.locktype, c.relname from pg_locks l left join pg_class c on c.oid=l.relation
 left join pg_namespace n on n.oid=c.relnamespace
 where l.granted and (l.locktype='advisory' or n.nspname='delivery')`
				);
				expect(held).toEqual([{ locktype: 'advisory', relname: null }]);
				await rejects(checked('next', forbidden), /target busy/);
				expect(existsSync(join(root, 'dist/fn/index.mjs'))).toBe(true);
				cpSync(join(plan.root, 'db'), join(dir, 'db'), { recursive: true });
				servedManifest = readFileSync(join(plan.root, 'build/build-manifest.txt'));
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
		const sample = (target: 'next' | 'live') =>
			rehearsal(dir, target, runner, candidate, stage.details.bundle, servedManifest, stage);
		const rehearse = async (target: 'next' | 'live') => {
			const apply = (host: ReturnType<typeof sample>['host']) =>
				deployArchive(db, target, snapshot, path, host);
			if (target === 'next') {
				for (const patch of [
					{ CI: '1' },
					{ GITHUB_ACTIONS: 'false' },
					{ GITHUB_REF: 'refs/heads/feature' },
					{ MAIA_OPERATION: 'live' },
					{ MAIA_DB: 'local' },
					{ AUTH_MODE: 'local' }
				]) {
					const blocked = sample(target);
					Object.assign(blocked.host.settings, patch);
					await rejects(apply(blocked.host), /Untrusted/);
					expect(blocked.calls).toHaveLength(0);
				}
				for (const patch of [
					{ MAIA_SNAPSHOT: '0' + snapshot },
					{ MAIA_ARTIFACT: 'f'.repeat(64) },
					{ MAIA_VERIFIER: '0' + stage.verifier },
					{ MAIA_ARTIFACT: undefined },
					{ MAIA_VERIFIER: undefined },
					{ MAIA_SNAPSHOT: undefined }
				]) {
					const bad = sample(target);
					Object.assign(bad.host.settings, patch);
					await rejects(apply(bad.host), /Deployment inputs differ/);
					expect(bad.calls).toHaveLength(0);
				}
				const differentRunner = sample(target);
				Object.assign(differentRunner.host.settings, {
					GITHUB_SHA: 'e'.repeat(40),
					GITHUB_WORKFLOW_SHA: 'e'.repeat(40)
				});
				await rejects(apply(differentRunner.host), /Untrusted installation/);
				expect(differentRunner.calls).toHaveLength(0);
				const wrong = sample(target);
				wrong.host.settings.MAIA_TARGET_PGHOST = wrong.host.settings.MAIA_LIVE_PGHOST;
				await rejects(apply(wrong.host), /Unexpected Neon database/);
				expect(wrong.calls.some(({ cmd }) => cmd === 'bun')).toBe(false);
				const failed = sample(target);
				failed.host.read = async () => new Response(null, { status: 503 });
				// The staged site does not wait for the API, but without it the delivery is red.
				await rejects(apply(failed.host), /rehearsal unhealthy/);
				expect(failed.calls.some(({ args }) => args.includes('push'))).toBe(true);
			}
			const { host, calls, captured } = sample(target);
			// Evaluate the actual pinned Neon policy and wrapper before the host removes its workspace.
			const execute = host.execute;
			host.execute = async (request) => {
				if (request.cmd === 'neon' && request.args[0] === 'deploy') {
					const loaded = Bun.spawnSync(
						[
							process.execPath,
							'--no-env-file',
							'-e',
							"import policy from './neon.ts'; const {MAIA_COMMIT,MAIA_BUNDLE}=policy.functions.api.env;console.log(JSON.stringify({MAIA_COMMIT,MAIA_BUNDLE}))"
						],
						{ cwd: request.cwd, env: request.env }
					);
					expect(loaded.exitCode).toBe(0);
					expect(JSON.parse(loaded.stdout.toString())).toEqual({
						MAIA_COMMIT: { value: candidate, required: true },
						MAIA_BUNDLE: { value: stage.details.bundle, required: true }
					});
				}
				return execute(request);
			};
			const result = await apply(host);
			const domain = target === 'live' ? 'maia.city' : 'next.maia.city';
			expect(captured.domain).toBe(domain);
			expect(captured.api).toBe('export default 1');
			expect(captured.site).toBe(Buffer.from(servedManifest).toString());
			expect(captured.policy).not.toContain('MAIA_BUNDLE');
			expect(captured.policy).toContain("onUndefined:'skip'");
			expect(captured.policy).toContain('if(' + String(target === 'live') + '){');
			expect(
				calls.some(({ env }) => Object.keys(env).some((key) => key.includes('MAIA_BOT_')))
			).toBe(false);
			const deploy = calls.find(({ args }) => args[0] === 'deploy')!;
			expect(existsSync(deploy.cwd)).toBe(false);
			expect(deploy.args).toContain('--no-env-pull');
			expect(deploy.env.MAIA_BUNDLE).toBe(stage.details.bundle);
			expect(deploy.env.MAIA_COMMIT).toBe(candidate);
			expect(deploy.env.POLAR_API_KEY).toBe(target + '-test-POLAR_API_KEY');
			if (target === 'next') expect(deploy.env.BETTER_AUTH_SECRET).toBeUndefined();
			expect(calls.find(({ cmd }) => cmd === 'bun')?.args).toEqual([
				'--no-env-file',
				'api/migrate.ts'
			]);
			expect(calls.find(({ args }) => args.includes('push'))?.args).toContain(
				target === 'live'
					? 'https://github.com/MaiaCityCoop/maia.city.git'
					: 'git@github.com:MaiaCityCoop/next.maia.city.git'
			);
			const webhook = calls.filter(({ args }) => args.includes('scripts/zernio-webhook.ts'));
			expect(webhook).toHaveLength(target === 'live' ? 1 : 0);
			if (target === 'live') {
				expect(webhook[0].args).toEqual(['--no-env-file', 'scripts/zernio-webhook.ts']);
				expect(webhook[0].env).toMatchObject({
					ZERNIO_API_KEY: deploy.env.ZERNIO_API_KEY,
					ZERNIO_WEBHOOK_SECRET: deploy.env.ZERNIO_WEBHOOK_SECRET
				});
				expect(calls.indexOf(webhook[0])).toBeGreaterThan(calls.indexOf(deploy));
				expect(calls.findIndex(({ args }) => args.includes('push'))).toBeGreaterThan(
					calls.indexOf(deploy)
				);
			}
			for (const { cmd, args, env } of calls) {
				expect(env.MAIA_COORDINATOR_URL).toBeUndefined();
				expect(env.MAIA_PAGES_TOKEN).toBeUndefined();
				expect(Boolean(env.NEON_API_KEY)).toBe(cmd === 'neon');
				expect(env.REDPILL_API_KEY).toBeUndefined();
				if (cmd === 'neon' && args[0] === 'env')
					expect(args[args.indexOf('--env') + 1]).toBe(
						'NEON_BRANCH,NEON_BRANCH_ID,NEON_FUNCTION_HOST_SUFFIX,DATABASE_URL_UNPOOLED,NEON_REALTIME_SECRET'
					);
				expect(Boolean(env.DATABASE_URL)).toBe(cmd === 'bun' && args.includes('api/migrate.ts'));
				const remote = args.includes('push') || args.includes('fetch');
				expect(env.NEXT_PAGES_DEPLOY_KEY).toBeUndefined();
				expect(Boolean(env.GIT_CONFIG_VALUE_0)).toBe(remote && target === 'live');
				expect(Boolean(env.GIT_SSH_COMMAND)).toBe(remote && target === 'next');
				if (env.MAIA_SSH_DIR) expect(existsSync(env.MAIA_SSH_DIR)).toBe(false);
			}
			return result;
		};
		// The same delivery through the front door (I-461): the real policy, pointer, guard and order.
		const throughDoor = async (target: 'next' | 'live', revokeAt = 0) => {
			const pointer = await pointerDatabase();
			const { host, calls } = sample(target);
			const city = memoryNeon(pointer, target === 'live' ? LIVE_API_URL : NEXT_API_URL, target);
			const order: string[] = [];
			const { execute, review } = host;
			host.front = city.front;
			host.review = async (req) => {
				order.push('confirm');
				const revoked = order.filter((o) => o === 'confirm').length === revokeAt;
				return revoked ? new Response(null, { status: 409 }) : review(req);
			};
			host.execute = async (command) => {
				const reply = await execute(command);
				if (command.args.includes('push')) order.push('site');
				if (command.args.includes('api/migrate.ts')) order.push('migrate');
				if (command.args[0] === 'deploy') {
					order.push('install');
					await city.install(command.cwd, command.env, (from) => doorKey(from, target));
				}
				return reply;
			};
			const done = await deployArchive(db, target, snapshot, path, host).then(
				() => 'delivered',
				(error: Error) => error.message
			);
			return { done, order, calls, served: await city.served(), active: await readActive(pointer) };
		};
		if (!wrongSite) {
			expect((await rehearse('next')).health).toBe(stage.details.health);
			const { done, served, active, calls } = await throughDoor('next');
			expect([done, served]).toEqual(['delivered', seed]);
			expect(active).toMatchObject({ slot: 'apia', commit: candidate });
			for (const { args, env } of calls)
				if (args[0] !== 'deploy') expect(env.MAIA_DOOR_KEY).toBeUndefined();
		}
		const evidence = await attest({ report: stage, runId: '991' + snapshot });
		const { receipt } = await run('release.sign', await signature('credential-' + seed));
		if (wrongSite) {
			await rejects(checked('live', forbidden), /differs from staged bytes/);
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
				await rejects(checked('live', forbidden), /target busy/);
				return 'accepted';
			})
		).toBe('accepted');
		expect(existsSync(root)).toBe(false);

		// I-467: a consent renewed while the job runs is as valid as the first, but not the one this job
		// began with. It stops at its next look, and goes on only under what it started with.
		await checked('live', async (_plan, auth, _signal, confirm) => {
			await confirm();
			const [now] = await sql(
				'select receipt,nonce,signed_payload,signed_by,credential_id,assertion from delivery.release where snapshot=$1',
				[snapshot]
			);
			const put = (nonce: string, signature: string) =>
				sql('update delivery.release set nonce=$2,receipt=$3 where snapshot=$1', [
					snapshot,
					nonce,
					signature
				]);
			const renewed = digest('live-signature', [
				digest('live-release', now.signed_payload),
				'renewed',
				now.signed_by,
				now.credential_id,
				now.assertion
			]);
			await put('renewed', renewed);
			const fresh = await live(snapshot);
			expect<unknown>(fresh).toEqual({ ...auth, signature: renewed });
			await rejects(confirm(), /Deployment authorization changed/);
			await put(now.nonce, now.receipt);
			await confirm();
		});

		// Approval can disappear after signing, or between setup and the first write.
		for (const revokeAt of [1, 2, 3, 4, 5]) {
			const withdrawn = sample('live');
			const review = withdrawn.host.review;
			const grants: boolean[] = [];
			withdrawn.host.review = async (req) => {
				grants.push((await req.clone().json()).reserve);
				return grants.length === revokeAt ? new Response(null, { status: 409 }) : review(req);
			};
			await rejects(deployArchive(db, 'live', snapshot, path, withdrawn.host), /withdrawn/);
			expect(grants).toEqual([false, true, false, false, false].slice(0, revokeAt));
			if (revokeAt === 1) expect(withdrawn.calls).toHaveLength(0);
			expect(withdrawn.calls.some((c) => c.args.includes('api/migrate.ts'))).toBe(revokeAt >= 3);
			expect(withdrawn.calls.some((c) => c.args.includes('deploy'))).toBe(revokeAt >= 4);
			// Withdrawn after everything was written, the job is still red.
			expect(
				withdrawn.calls.filter(
					({ args }) => args.includes('push') || args.includes('scripts/zernio-webhook.ts')
				)
			).toHaveLength(revokeAt === 5 ? 2 : 0);
		}
		// People never get a site whose API does not answer yet.
		const silent = sample('live');
		silent.host.read = async () => new Response(null, { status: 503 });
		await rejects(deployArchive(db, 'live', snapshot, path, silent.host), /rehearsal unhealthy/);
		expect(silent.calls.some(({ args }) => args.includes('deploy'))).toBe(true);
		expect(silent.calls.some(({ args }) => args.includes('push'))).toBe(false);
		// Zernio's check runs beside the site, and still decides whether the job succeeds.
		const unheard = sample('live');
		const answer = unheard.host.execute;
		let published = false;
		unheard.host.execute = async (command) => {
			if (command.args.includes('scripts/zernio-webhook.ts')) throw Error('zernio refused');
			if (!command.args.includes('push')) return answer(command);
			await Bun.sleep(20); // the push ends after the failure, and is still waited for
			published = true;
			return answer(command);
		};
		await rejects(
			deployArchive(db, 'live', snapshot, path, unheard.host),
			/Trusted bun command failed/
		);
		expect(published).toBe(true);
		// Each remote accepts the write before its acknowledgement is lost.
		// The next attempt must reacquire authorization even for identical bytes.
		for (const step of ['deploy', 'push']) {
			const lost = sample('live');
			const execute = lost.host.execute;
			lost.host.execute = async (command) => {
				const reply = await execute(command);
				if (command.args.includes(step)) throw Error('lost acknowledgement');
				return reply;
			};
			await rejects(
				deployArchive(db, 'live', snapshot, path, lost.host),
				step === 'deploy' ? /Trusted neon command failed/ : /Trusted git command failed/
			);
			expect(lost.captured.api).toBe('export default 1');
			expect(lost.captured.site).toBe(
				step === 'push' ? Buffer.from(servedManifest).toString() : ''
			);
			const writes = lost.calls.filter(({ args }) => args.includes(step));
			expect(writes).toHaveLength(1);
			expect(existsSync(writes[0].cwd)).toBe(false);
			if (step === 'deploy') {
				expect(
					lost.calls.some(
						({ args }) => args.includes('push') || args.includes('scripts/zernio-webhook.ts')
					)
				).toBe(false);
			}
			expect(await selectAuthorization(db, 'live', snapshot)).toMatchObject({
				signature: receipt,
				artifact
			});
			const [{ consent }] = await sql('select consent from delivery.release where snapshot=$1', [
				snapshot
			]);
			await sql('update delivery.release set consent=$1 where snapshot=$2', [
				'9'.repeat(64),
				snapshot
			]);
			const blocked = sample('live');
			await rejects(deployArchive(db, 'live', snapshot, path, blocked.host), /unauthorized/);
			expect(blocked.calls).toHaveLength(0);
			await sql('update delivery.release set consent=$1 where snapshot=$2', [consent, snapshot]);
		}
		// Through the door the signature is asked for once more, right before the switch.
		const signed = await throughDoor('live');
		expect([signed.done, signed.served]).toEqual(['delivered', seed]);
		expect(signed.order).toEqual(
			'confirm confirm migrate confirm install confirm install confirm site confirm'.split(' ')
		);
		const withdrawn = await throughDoor('live', 4);
		expect(withdrawn.done).toMatch(/withdrawn/);
		expect(withdrawn.order.filter((o) => o === 'install')).toHaveLength(1); // beside the old one
		expect([withdrawn.active, withdrawn.served]).toEqual([null, '0']);
		// Only authenticated observation can consume the pending deployment.
		expect(await rehearse('live')).toMatchObject({ signature: receipt, artifact });
		await sql('select delivery.observe($1,$2,$3,$4)', [snapshot, candidate, artifact, evidence]);
		await rejects(checked('live', forbidden), /unauthorized/);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}

test('trusted preflight serializes writes, rejects changed archives or consent and recovers after lost API and Pages acknowledgements', async () => {
	await signedPackage('7');
	await signedPackage('8', true);
}, 60000);
