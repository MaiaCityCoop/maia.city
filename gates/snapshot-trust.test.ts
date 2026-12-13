import { expectOnlyVerifiers } from '../test/helpers/forge-effects';
import { expect, test } from 'bun:test';
import { generateKeyPair, SignJWT } from 'jose';
import { CI_ISSUER, CI_REPOSITORY } from '../api/ci';
import { bind, plan, restore, sourceHash, verdicts } from '../api/gates/snapshot';
import { audience, register, snapshotResponse, workflow } from '../api/ops/snapshot';
import { liveRelease } from '../test/helpers/live-release';

const { ctx, sql, start, recorder, run } = liveRelease('pinned-snapshot-policy');
const bytes = Buffer.from('console.log(2)');
const source = sourceHash(bytes);
const metric = bind(
	{ source, runner: 'metric', rule: '<= 10', baseline: 3, tolerance: 0 },
	'gates/value.ts'
);
const extra = bind(
	{ ...metric.check, source: sourceHash(Buffer.from('console.log(1)')) },
	'gates/other.ts'
);
const manifest = '3'.repeat(64);

test('the immutable policy always includes protected and fresh obligations and rejects stale or incomplete evidence', () => {
	const policy = plan([metric], [metric, extra]);
	expect(policy.protected).toEqual([metric]);
	expect(policy.candidate).toEqual([extra]);
	const job = { ...policy, extra: [extra.key], definitions: [metric, extra] };
	expect(restore(job)).toEqual(policy);
	for (const definitions of [
		[metric],
		[metric, metric],
		[{ ...metric, path: extra.path }, extra],
		[{ ...metric, check: { ...metric.check, baseline: 4 } }, extra]
	])
		expect(() => restore({ ...job, definitions })).toThrow();
	expect(() => restore({ ...job, policy: source })).toThrow();
	const row = { key: metric.key, value: 3 },
		other = { key: extra.key, value: 1 };
	const judge = (r: (typeof row)[]) => verdicts(policy, r, '1', manifest, source);
	const green = judge([row, other]);
	expect(green.results).toEqual({ [row.key]: true, [other.key]: true });
	expect(judge([other, row])).toEqual(green);
	for (const rows of [
		[],
		[row],
		[other],
		[row, row],
		[row, other, other],
		[row, { ...other, key: 'stale' }],
		[{ ...row, value: NaN }, other]
	])
		expect(() => judge(rows)).toThrow();
	expect(judge([{ ...row, value: 4 }, other]).results[metric.key]).toBe(false);
	expect(judge([{ ...row, value: 1 }, other]).proof).not.toBe(green.proof);
	expect(policy.protected[0].check.baseline).toBe(3);
});

test('only a pinned workflow for the assigned run and exact snapshot body can submit proof once', async () => {
	const db = ctx.db.pool;
	const policy = plan([metric], [metric]);
	await register(db, policy);
	const sha = 'b'.repeat(40);
	await sql('insert into delivery.stream(verified,policy,runner) values($1,$2,$3)', [
		'a'.repeat(40),
		policy.policy,
		sha
	]);
	const { snapshot, candidate, artifact: bundle } = await start('c');
	const target = { snapshot, candidate, manifest };
	const report = { ...target, bundle, readings: [{ key: metric.key, value: 2 }] };
	const { privateKey, publicKey } = await generateKeyPair('RS256');
	const other = await generateKeyPair('RS256');
	const sign = (
		payload = {},
		aud = audience(report),
		key = privateKey,
		issuer = CI_ISSUER,
		exp = '1m'
	) =>
		new SignJWT({
			repository: CI_REPOSITORY,
			workflow_ref: workflow,
			ref: 'refs/heads/main',
			event_name: 'workflow_dispatch',
			sha,
			workflow_sha: sha,
			run_id: '1',
			run_attempt: '1',
			...payload
		})
			.setIssuer(issuer)
			.setAudience(aud)
			.setIssuedAt()
			.setExpirationTime(exp)
			.setJti(crypto.randomUUID())
			.setProtectedHeader({ alg: 'RS256' })
			.sign(key);
	const send = (token: string, body: object = report, name = 'report') =>
		snapshotResponse(
			new Request('https://localhost/ci/snapshot.' + name, {
				method: 'POST',
				headers: { authorization: 'Bearer ' + token },
				body: JSON.stringify(body)
			}),
			true,
			() => db,
			async () => publicKey
		);
	const approved = await sign();
	const assignment = await send(await sign({}, audience(target)), target, 'plan');
	expect(assignment.status).toBe(200);
	expect(await assignment.json()).toEqual({
		protectedCount: 1,
		checks: [metric]
	});
	for (const change of [
		{ repository: 'other/fork' },
		{ workflow_ref: workflow.replace('main', 'feature') },
		{ ref: 'refs/heads/next' },
		{ ref: 'refs/heads/live' },
		{ event_name: 'push' },
		{ event_name: 'merge_group' },
		{ event_name: 'pull_request' },
		{ event_name: 'schedule' },
		{ workflow_sha: candidate }
	])
		expect((await send(await sign(change))).status).toBe(401);
	for (const token of [
		await sign({}, audience(target)),
		await sign({}, undefined, other.privateKey),
		await sign({}, undefined, undefined, 'bad'),
		await sign({}, undefined, undefined, undefined, '-1m')
	])
		expect((await send(token)).status).toBe(401);
	for (const change of [
		{ snapshot: '2' },
		{ manifest: source },
		{ candidate: sha },
		{ bundle: source },
		{ readings: [{ key: metric.key, value: 1 }] }
	])
		expect((await send(approved, { ...report, ...change })).status).toBe(401);
	for (const change of [
		{ run_id: '2' },
		{ run_attempt: '2' },
		{ sha: candidate, workflow_sha: candidate }
	])
		expect((await send(await sign(change))).status).toBe(409);
	const foreign = { ...report, readings: [{ key: source, value: 1 }] };
	expect((await send(await sign({}, audience(foreign)), foreign)).status).toBe(400);
	expect(await sql('select active::text,verified from delivery.stream')).toEqual([
		{ active: snapshot, verified: 'a'.repeat(40) }
	]);
	expect((await send(approved)).status).toBe(200);
	expect((await send(approved)).status).toBe(409);
	expect(await sql('select active::text,verified from delivery.stream')).toEqual([
		{ active: null, verified: candidate }
	]);
	expect(recorder.dispatched).toHaveLength(1);
	await expectOnlyVerifiers(sql, recorder, target);

	// A loss after the green response may also trigger the failure job.
	const late = { ...target, failure: 'verification' } as const;
	expect((await send(await sign({}, audience(late)), late)).status).toBe(409);
	const second = await start('d');
	const refusal = {
		snapshot: second.snapshot,
		candidate: second.candidate,
		manifest,
		failure: 'verification'
	} as const;
	const rejectToken = await sign({ run_id: '2' }, audience(refusal));
	expect((await send(rejectToken, { ...refusal, bundle })).status).toBe(400);
	expect((await send(rejectToken, { ...refusal, manifest: source })).status).toBe(401);
	expect((await send(approved, refusal)).status).toBe(401);
	expect(
		(await send(await sign({ run_id: '2', workflow_ref: 'fork' }, audience(refusal)), refusal))
			.status
	).toBe(401);
	for (const change of [
		{ run_id: '3' },
		{ run_attempt: '2' },
		{ sha: candidate, workflow_sha: candidate }
	])
		expect(
			(await send(await sign({ run_id: '2', ...change }, audience(refusal)), refusal)).status
		).toBe(409);
	const attempts = await Promise.all([send(rejectToken, refusal), send(rejectToken, refusal)]);
	expect(attempts.map((r) => r.status).sort()).toEqual([200, 409]);
	await expect(second.finish({ [metric.key]: true })).rejects.toThrow();
	// The same bounded recovery as a lost runner, without waiting for its lease.
	for (let n = 1; n <= 3; n++) {
		const [{ retry }] = await sql('select id::text as retry from delivery.take()');
		if (n === 3) {
			expect(retry).toBeNull();
			break;
		}
		const next = { ...refusal, snapshot: retry };
		await sql("select delivery.compose($1,'{}',$2,$3,'{}')", [retry, next.candidate, manifest]);
		await (await import('../api/ops/forge-outbox')).drain(ctx);
		expect((await send(await sign({ run_id: String(n + 2) }, audience(next)), next)).status).toBe(
			200
		);
	}
	expect(await sql('select active,verified from delivery.stream')).toEqual([
		{ active: null, verified: candidate }
	]);
	expect(
		await sql('select state,proof,artifact,readings,verdicts from delivery.snapshot where id=$1', [
			second.snapshot
		])
	).toEqual([{ state: 'expired', proof: null, artifact: null, readings: null, verdicts: null }]);
	expect(
		await sql('select state,attempts from delivery.change where intent=$1', [second.id])
	).toEqual([{ state: 'paused', attempts: 3 }]);

	// Unassigned requests cannot reject. On failure split only the measured members.
	for (const seed of ['1', '2', '3']) {
		const { id } = await run('intent.create', { title: 'Batch ' + seed, state: 'working' });
		await sql('select delivery.admit($1,$2,$3)', [id, seed.repeat(40), source]);
	}
	const [{ batch }] = await sql('select id::text as batch from delivery.take()');
	const group = { ...refusal, snapshot: batch, candidate: 'e'.repeat(40) };
	await sql(
		"select delivery.compose(id,members[1:1],$2,$3,'{}') from delivery.snapshot where id=$1",
		[batch, group.candidate, manifest]
	);
	const groupToken = await sign({ run_id: '5' }, audience(group));
	expect((await send(groupToken, group)).status).toBe(409);
	await (await import('../api/ops/forge-outbox')).drain(ctx);
	expect((await send(groupToken, group)).status).toBe(200);
	expect(await sql('select cardinality(members) as size from delivery.take()')).toEqual([
		{ size: 1 }
	]);
	expect(
		await sql(
			'select c.state,c.width from delivery.change c join delivery.snapshot j on c.id=any(j.members) where j.id=$1 order by c.id',
			[batch]
		)
	).toEqual([
		{ state: 'conflict', width: 32 },
		{ state: 'checking', width: 1 },
		{ state: 'ready', width: 1 }
	]);
});
