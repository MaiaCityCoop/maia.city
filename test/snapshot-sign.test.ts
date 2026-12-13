import { expectOnlyVerifiers } from './helpers/forge-effects';
import { generateKeyPair, SignJWT } from 'jose';
import { digest } from '../api/gates/snapshot';
import { expect, test } from 'bun:test';
import { register } from './helpers/release-key';
import { createHash } from 'node:crypto';
import { useLocal } from './helpers/local';
import { recordingForge } from './helpers/fixtures';

const head = '4'.repeat(40);
const approval = (pr: number) => ({ head, branch: 'test/release-' + pr, review: 'review-' + pr });
let alteration: Partial<ReturnType<typeof approval>> | null = {};
let outage = false;
let duringRead: (() => Promise<void>) | undefined;
const recorder = recordingForge({
	pulls: async (numbers, withReview) => {
		if (!withReview || outage) throw Error('reviews unavailable');
		await duringRead?.();
		return Object.fromEntries(
			numbers.map((pr) => [
				pr,
				{
					conflict: false,
					review: false,
					queued: false,
					checks: [],
					approved:
						pr !== 1 ? approval(pr) : alteration ? { ...approval(pr), ...alteration } : undefined
				}
			])
		);
	}
});
const webhook = 'isolated-review-key';
const { ctx, run, sql, actors } = useLocal('snapshot-sign', {
	forge: recorder.forge,
	env: { MAIA_GITHUB_WEBHOOK_SECRET: webhook }
});
const manifest = '3'.repeat(64),
	runner = 'b'.repeat(40),
	policy = '1'.repeat(64),
	key = '2'.repeat(64);
async function stage(seed: string) {
	const { drain } = await import('../api/ops/forge-outbox');
	const { id } = await run('intent.create', { title: 'Release ' + seed, state: 'working' });
	const candidate = seed.repeat(40),
		artifact = seed.repeat(64);
	const pr = recorder.dispatched.length + 1;
	await sql('update intent set branch=$2,pr_number=$3 where id=$1', [id, approval(pr).branch, pr]);
	await sql('select delivery.admit($1,$2,$3)', [
		id,
		head,
		digest('review', [id, pr, approval(pr), []])
	]);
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
			ctx.ports.forge
		);
	expect((await submit({ ...report, artifact: '9'.repeat(64) })).status).toBe(401);
	alteration = null;
	expect((await submit(report)).status).toBe(403);
	alteration = {};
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
	const assertKey = await register(sql, actors.admin.id);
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
		createHash('sha256')
			.update(Buffer.from(pending.digest + opts.nonce, 'hex'))
			.digest('base64url')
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
	await sql('update delivery.change set review=$1 where intent=$2', [
		digest('review', [first.id, 1, approval(1), []]),
		first.id
	]);
	expect(await sql('select counter from passkey')).toEqual([{ counter: 0 }]);
	expect(await sql('select snapshot from delivery.release where receipt is not null')).toEqual([]);
	// The initial batch remains in scope even when a later batch supplies the release.
	for (const change of [null, { review: 'other' }, { branch: 'moved' }, { head: 'a'.repeat(40) }]) {
		alteration = change;
		await expect(challenge(pending)).rejects.toThrow('unreviewed_head');
		await expect(run('release.sign', input)).rejects.toThrow('unreviewed_head');
	}
	alteration = {};
	outage = true;
	await expect(run('release.sign', input)).rejects.toThrow('review_unavailable');
	outage = false;
	duringRead = async () => {
		await sql('update intent set pr_number=123 where id=$1', [first.id]);
	};
	await expect(run('release.sign', input)).rejects.toThrow('stale_review');
	duringRead = undefined;
	await sql('update intent set pr_number=1 where id=$1', [first.id]);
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
	const { deploymentReview } = await import('../api/ops/deploy-review');
	const { confirmReview } = await import('../delivery/deploy-host');
	const auth = { ...rows[0].signed_payload, runner, signature: rows[0].receipt };
	const review = (req: Request) => deploymentReview(req, true, ctx, ctx.ports.forge);
	const verify = (target = auth, key = webhook, check = review) =>
		confirmReview({ review: check }, target, key, new AbortController().signal);
	await verify();
	await expect(verify(auth, 'other')).rejects.toThrow('withdrawn');
	await expect(verify({ ...auth, artifact: '9'.repeat(64) })).rejects.toThrow('withdrawn');
	await expect(
		verify(auth, webhook, (req) => deploymentReview(req, false, ctx, ctx.ports.forge))
	).rejects.toThrow('withdrawn');
	let cached: Response | undefined;
	const replay = async (req: Request) => (cached ??= await review(req));
	await verify(auth, webhook, replay);
	await expect(verify(auth, webhook, replay)).rejects.toThrow('withdrawn');
	for (const change of [null, { review: 'other' }, { branch: 'moved' }, { head: 'a'.repeat(40) }]) {
		alteration = change;
		await expect(verify()).rejects.toThrow('withdrawn');
	}
	alteration = {};
	outage = true;
	await expect(verify()).rejects.toThrow('withdrawn');
	outage = false;
	duringRead = async () => {
		await sql('update intent set pr_number=123 where id=$1', [first.id]);
	};
	await expect(verify()).rejects.toThrow('withdrawn');
	duringRead = undefined;
	await sql('update intent set pr_number=1 where id=$1', [first.id]);
	await verify();
	expect(await observe(rows[0].receipt, 'next')).toBe(401);
	expect(await observe('a'.repeat(64))).toBe(409);
	expect(await observe(rows[0].receipt)).toBe(409);
	const renew = () => run('release.pending', { renew: true });
	expect(await renew()).toBeNull();
	alteration = null;
	await expect(renew()).rejects.toThrow('unreviewed_head');
	alteration = { head: 'a'.repeat(40) };
	await expect(renew()).rejects.toThrow('unreviewed_head');
	alteration = { review: 'renewed' };
	expect(
		await run('release.pending', { renew: true }, { ...actors.admin, id: 'another-admin' })
	).toBeNull();
	await sql('update delivery.release set effects=null where id=$1', [release]);
	expect(await renew()).toBeNull();
	await sql("update delivery.release set effects='unused' where id=$1", [release]);
	await sql("update intent set branch='moved' where id=$1", [first.id]);
	await expect(renew()).rejects.toThrow('stale_review');
	await sql('update intent set branch=$2 where id=$1', [first.id, approval(1).branch]);
	// A host begins validation on the previous approval and pauses inside the remote read.
	const entered = Promise.withResolvers<void>();
	const resume = Promise.withResolvers<void>();
	duringRead = async () => {
		duringRead = undefined;
		entered.resolve();
		await resume.promise;
	};
	const oldGrant = confirmReview({ review }, auth, webhook, new AbortController().signal, true);
	await entered.promise;
	const renewed = await renew();
	expect(renewed).toMatchObject({
		supersedes: rows[0].receipt,
		artifact: auth.artifact,
		candidate: auth.candidate,
		members: auth.members
	});
	const renewal = { renew: true, release, digest: renewed.digest };
	await expect(run('release.challenge', renewal, actors.agent)).rejects.toThrow('humans_only');
	await expect(run('release.challenge', { ...renewal, digest: pending.digest })).rejects.toThrow(
		'stale_review'
	);
	const key2 = await register(sql, actors.admin.id, 'renew-key');
	const response = key2((await run('release.challenge', renewal)).challenge);
	const retry = { renew: true, release, response };
	alteration = { review: 'another' };
	await expect(run('release.sign', retry)).rejects.toThrow('no_challenge');
	alteration = { review: 'renewed' };
	const { receipt } = await run('release.sign', retry);
	alteration = {};
	resume.resolve();
	await expect(oldGrant).rejects.toThrow('withdrawn');
	alteration = { review: 'renewed' };
	expect(receipt).not.toBe(rows[0].receipt);
	await expect(run('release.sign', retry)).rejects.toThrow();
	expect(
		await sql("select evidence->>'receipt' as receipt from delivery.superseded_consent")
	).toEqual([{ receipt: rows[0].receipt }]);
	await expect(verify()).rejects.toThrow('withdrawn');
	const replacement = { ...auth, signature: receipt };
	await verify(replacement);
	expect(await observe(rows[0].receipt)).toBe(409);
	// A grant wins after challenge issuance. Losing its response must not allow renewal.
	alteration = { review: 'newer' };
	const another = await run('release.challenge', { ...renewal, digest: (await renew()).digest });
	alteration = { review: 'renewed' };
	const lost = async (req: Request) => {
		expect((await review(req)).status).toBe(204);
		throw Error('lost');
	};
	await expect(
		confirmReview({ review: lost }, replacement, webhook, new AbortController().signal, true)
	).rejects.toThrow();
	alteration = { review: 'newer' };
	expect(await renew()).toBeNull();
	await expect(
		run('release.sign', { ...retry, response: key2(another.challenge) })
	).rejects.toThrow('no_pending_release');
	await expect(run('release.sign', retry)).rejects.toThrow();
	alteration = { review: 'renewed' };
	expect(await observe(receipt)).toBe(200);
	await expect(verify(replacement)).rejects.toThrow('withdrawn');
	expect(await observe(receipt)).toBe(409);
	expect(await sql('select phase from delivery.board order by id')).toEqual([
		{ phase: 'live' },
		{ phase: 'live' }
	]);
	expect(await sql('select counter from passkey')).toEqual([{ counter: 1 }, { counter: 1 }]);
	expect(await sql("select kind from forge_outbox where kind<>'dispatch'")).toEqual([]);
	await expectOnlyVerifiers(
		sql,
		recorder,
		...[first, current].map(({ snapshot, candidate }) => ({ snapshot, candidate, manifest }))
	);
	expect(await sql("select id from release where state='signed'")).toEqual([]);
});
