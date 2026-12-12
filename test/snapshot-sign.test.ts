import { generateKeyPair, SignJWT } from 'jose';
import { digest } from '../api/gates/snapshot';
import { expect, test } from 'bun:test';
import { isoCBOR } from '@simplewebauthn/server/helpers';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { useLocal } from './helpers/local';
import { recordingForge } from './helpers/fixtures';

const recorder = recordingForge();
const { ctx, run, sql, actors } = useLocal('snapshot-sign', { forge: recorder.forge });
const sha = (data: string | Buffer) => createHash('sha256').update(data).digest();

// Local ES256 authenticator. The assertion follows the browser format and is
// verified by the production WebAuthn code against the registered public key.
async function register() {
	const { config } = await import('../api/config');
	const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
	const { x, y } = publicKey.export({ format: 'jwk' });
	const cose = isoCBOR.encode(
		new Map<number, number | Buffer>([
			[1, 2],
			[3, -7],
			[-1, 1],
			[-2, Buffer.from(x!, 'base64url')],
			[-3, Buffer.from(y!, 'base64url')]
		])
	);
	const id = 'test-snapshot-key';
	await sql(
		'CREATE TABLE IF NOT EXISTS passkey(id text primary key,"publicKey" text,"userId" text,"credentialID" text,counter int,transports text)'
	);
	await sql(
		'INSERT INTO passkey(id,"publicKey","userId","credentialID",counter) VALUES ($1,$2,$3,$1,0)',
		[id, Buffer.from(cose).toString('base64'), actors.admin.id]
	);
	return (challenge: string, origin = config.signOrigins[0]) => {
		const auth = Buffer.concat([sha(config.rpID), Buffer.from([5, 0, 0, 0, 1])]);
		const client = Buffer.from(
			JSON.stringify({ type: 'webauthn.get', challenge, origin, crossOrigin: false })
		);
		return {
			id,
			rawId: id,
			type: 'public-key',
			clientExtensionResults: {},
			response: {
				authenticatorData: auth.toString('base64url'),
				clientDataJSON: client.toString('base64url'),
				signature: sign('sha256', Buffer.concat([auth, sha(client)]), privateKey).toString(
					'base64url'
				)
			}
		};
	};
}
const runner = 'b'.repeat(40),
	policy = '1'.repeat(64),
	key = '2'.repeat(64);
async function stage(seed: string) {
	const { drain } = await import('../api/ops/forge-outbox');
	const { id } = await run('intent.create', { title: 'Release ' + seed, state: 'working' });
	const candidate = seed.repeat(40),
		artifact = seed.repeat(64),
		manifest = '3'.repeat(64);
	await sql('select delivery.admit($1,$2,$3)', [id, '4'.repeat(40), '5'.repeat(64)]);
	const [{ snapshot }] = await sql('select id::text as snapshot from delivery.take()');
	await sql("select delivery.compose($1,'{}',$2,$3,'{}')", [snapshot, candidate, manifest]);
	await drain(ctx);
	await sql('select delivery.finish($1,$2,$3,$4,$5,$6,$7)', [
		snapshot,
		candidate,
		manifest,
		'6'.repeat(64),
		artifact,
		JSON.stringify({ [key]: true }),
		JSON.stringify([{ key, value: 1 }])
	]);
	const { snapshotResponse, audience, stageWorkflow } = await import('../api/ops/snapshot');
	const { CI_REPOSITORY, CI_ISSUER } = await import('../api/ci');
	const { privateKey, publicKey } = await generateKeyPair('RS256');
	const run_id = String(900000 + Number(snapshot));
	const report = {
		snapshot,
		candidate,
		artifact,
		manifest,
		verifier: String(recorder.dispatched.length),
		details: {
			bundle: artifact,
			site: '7'.repeat(64),
			health: digest('deployment', [
				snapshot,
				candidate,
				artifact,
				'next',
				artifact,
				'7'.repeat(64)
			])
		}
	};
	const token = (body: typeof report, env = 'next') =>
		new SignJWT({
			repository: CI_REPOSITORY,
			ref: 'refs/heads/main',
			event_name: 'workflow_dispatch',
			workflow_ref: stageWorkflow,
			run_id: env === 'live' ? '8' + run_id : run_id,
			run_attempt: '1',
			sha: runner,
			workflow_sha: runner,
			environment: env
		})
			.setIssuer(CI_ISSUER)
			.setSubject('repo:' + CI_REPOSITORY + ':environment:' + env)
			.setAudience(audience(body))
			.setIssuedAt()
			.setExpirationTime('1m')
			.setJti(crypto.randomUUID())
			.setProtectedHeader({ alg: 'RS256' })
			.sign(privateKey);
	const jwt = await token(report);
	const submit = (body: typeof report, bearer = jwt, op = 'stage') =>
		snapshotResponse(
			new Request('https://localhost/ci/snapshot.' + op, {
				method: 'POST',
				headers: { authorization: 'Bearer ' + bearer },
				body: JSON.stringify(body)
			}),
			true,
			() => ctx.db.pool,
			async () => publicKey,
			async () => null
		);
	expect((await submit({ ...report, artifact: '9'.repeat(64) })).status).toBe(401);
	const response = await submit(report);
	expect(response.status).toBe(200);
	const { receipt: evidence } = (await response.json()) as { receipt: string };
	expect((await submit(report)).status).toBe(409);
	const observe = async (signature: string, env = 'live') => {
		const body = {
			...report,
			signature,
			details: {
				...report.details,
				health: digest('deployment', [
					snapshot,
					candidate,
					artifact,
					'live',
					report.details.bundle,
					report.details.site
				])
			}
		};
		return (await submit(body, await token(body, env), 'observe')).status;
	};
	return { observe, snapshot, candidate, artifact, id, stage: { run_id, evidence } };
}

test('a human signature authorizes one exact staged snapshot without promoting a branch', async () => {
	const assertKey = await register();
	await sql('insert into delivery.policy values($1,array[$2::delivery.digest])', [policy, key]);
	await sql('insert into delivery.stream(verified,policy,runner) values($1,$2,$3)', [
		'a'.repeat(40),
		policy,
		runner
	]);
	const first = await stage('c');
	const old = await run('release.pending');
	expect(old.snapshot).toBe(first.snapshot);
	const challenge = ({ id: release, digest }: { id: string; digest: string }) =>
		run('release.challenge', { release, digest });
	const stale = await challenge(old);
	const { id, observe, ...current } = await stage('d');
	const pending = await run('release.pending');
	expect(pending).toMatchObject(current);
	expect(pending.intents.map((i: { id: string }) => i.id).sort()).toEqual([first.id, id].sort());
	await expect(challenge(old)).rejects.toThrow('no_pending_release');
	await expect(
		run('release.sign', { release: old.id, response: assertKey(stale.challenge) })
	).rejects.toThrow();
	const release = pending.id;
	await expect(run('release.challenge', { release })).rejects.toThrow('stale_review');
	await expect(run('release.challenge', { release, digest: old.digest })).rejects.toThrow(
		'stale_review'
	);
	const opts = await challenge(pending);
	expect(opts.userVerification).toBe('required');
	expect(opts.digest).toBe(pending.digest);
	expect(opts.challenge).toBe(
		sha(Buffer.from(pending.digest + opts.nonce, 'hex')).toString('base64url')
	);
	const input = { release, response: assertKey(opts.challenge) };
	for (const user of [actors.agent, actors.traveler]) {
		const why = user.agent ? 'humans_only' : 'forbidden';
		await expect(
			run('release.challenge', { release, digest: pending.digest }, user)
		).rejects.toThrow(why);
		await expect(run('release.sign', input, user)).rejects.toThrow(why);
	}
	await expect(
		run('release.sign', input, { ...actors.admin, id: 'another-admin' })
	).rejects.toThrow();
	await expect(
		run('release.sign', { release, response: assertKey(opts.challenge, 'https://wrong.example') })
	).rejects.toThrow('bad_signature');
	await expect(
		run('release.sign', { release, response: assertKey(stale.challenge) })
	).rejects.toThrow('bad_signature');
	await sql('insert into release(id,next_sha,intents,digest) values(gen_random_uuid(),$1,$2,$3)', [
		'e'.repeat(40),
		[id],
		'f'.repeat(64)
	]);
	await expect(challenge(pending)).rejects.toThrow('ambiguous_release');
	await expect(run('release.sign', input)).rejects.toThrow('ambiguous_release');
	await sql("update release set state='superseded'");
	await sql('update delivery.snapshot set artifact=$1 where id=$2', [
		'8'.repeat(64),
		current.snapshot
	]);
	await expect(run('release.sign', input)).rejects.toThrow('stage_unattested');
	await sql('update delivery.snapshot set artifact=$1 where id=$2', [
		current.artifact,
		current.snapshot
	]);
	// A mutation to the first batch between challenge and signature must roll back both counter and signature.
	await sql('update delivery.change set review=$1 where intent=$2', ['a'.repeat(64), first.id]);
	await expect(run('release.sign', input)).rejects.toThrow();
	await sql('update delivery.change set review=$1 where intent=$2', ['5'.repeat(64), first.id]);
	expect(await sql('select counter from passkey')).toEqual([{ counter: 0 }]);
	expect(await sql('select snapshot from delivery.release where receipt is not null')).toEqual([]);
	const fresh = await challenge(pending);
	expect(fresh.challenge).not.toBe(opts.challenge);
	await expect(run('release.sign', input)).rejects.toThrow('bad_signature');
	const signed = { release, response: assertKey(fresh.challenge) };
	expect(await run('release.sign', signed)).toMatchObject({ signed_by: actors.admin.name });
	await expect(run('release.sign', signed)).rejects.toThrow();
	expect(await run('release.pending')).toBeNull();
	const rows = await sql(
		'select snapshot::text,receipt,signed_by,credential_id,assertion,signed_payload from delivery.release where receipt is not null'
	);
	expect(digest('live-release', rows[0].signed_payload)).toBe(pending.digest);
	expect(rows).toMatchObject([
		{
			snapshot: current.snapshot,
			receipt: digest('live-signature', [
				pending.digest,
				fresh.nonce,
				actors.admin.id,
				signed.response.id,
				signed.response
			]),
			signed_by: actors.admin.id,
			credential_id: signed.response.id,
			assertion: signed.response
		}
	]);
	expect(await observe(rows[0].receipt, 'next')).toBe(401);
	expect(await observe('a'.repeat(64))).toBe(409);
	expect(await observe(rows[0].receipt)).toBe(200);
	expect(await observe(rows[0].receipt)).toBe(409);
	expect(await sql('select phase from delivery.board order by id')).toEqual([
		{ phase: 'live' },
		{ phase: 'live' }
	]);
	expect(await sql('select counter from passkey')).toEqual([{ counter: 1 }]);
	expect(await sql("select kind from forge_outbox where kind<>'dispatch'")).toEqual([]);
	expect(recorder.posted).toEqual([]);
	expect(await sql("select id from release where state='signed'")).toEqual([]);
});
