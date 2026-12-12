import { expect, test } from 'bun:test';
import { generateKeyPair, SignJWT } from 'jose';
import { CI_ISSUER, CI_REPOSITORY } from '../api/ci';
import { bind, plan, restore, sourceHash, verdicts } from '../api/gates/snapshot';
import { audience, register, snapshotResponse, workflow } from '../api/ops/snapshot';
import { liveRelease } from '../test/helpers/live-release';

const { ctx, sql, start, recorder } = liveRelease('pinned-snapshot-policy');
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
			async () => publicKey,
			async (h) => (h === source ? bytes : null)
		);
	const approved = await sign();
	const assignment = await send(await sign({}, audience(target)), target, 'plan');
	expect(assignment.status).toBe(200);
	expect(await assignment.json()).toEqual({
		checks: [metric],
		sources: { [source]: bytes.toString('base64') }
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
	expect(recorder.posted).toEqual([]);
});
