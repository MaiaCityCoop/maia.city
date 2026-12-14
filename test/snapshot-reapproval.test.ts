import { beforeAll, expect, spyOn, test } from 'bun:test';
import type { PrFacts, SnapshotTarget } from '../api/forge';
import { recordingForge } from './helpers/fixtures';
import { expectOnlyVerifiers } from './helpers/forge-effects';
import { useLocal } from './helpers/local';
import { register } from './helpers/release-key';
import { activate, verifiedBatch, runner, manifest } from './helpers/verified-batch';

const head = '4'.repeat(40),
	changed = '5'.repeat(40);
const webhook = 'isolated-review-key';
const facts: Record<number, Partial<PrFacts>> = {};
const recorder = recordingForge({
	pulls: async (numbers, withReview) => {
		expect(withReview).toBe(true);
		return Object.fromEntries(
			numbers.map((n) => [
				n,
				{ conflict: false, review: false, queued: false, checks: [], ...facts[n] }
			])
		);
	}
});
const { ctx, run, sql, actors } = useLocal('snapshot-reapproval', {
	forge: recorder.forge,
	env: { MAIA_GITHUB_WEBHOOK_SECRET: webhook }
});
beforeAll(() => activate(sql));
const expected: SnapshotTarget[] = [];
async function admit(pr: number) {
	const branch = 'codex/verified-' + pr;
	facts[pr] = { approved: { head, branch, review: 'review-' + pr } };
	const { id: intent } = await run('intent.create', { title: 'Item ' + pr, state: 'working' });
	await run('intent.update', { intent, branch, pr_number: pr });
	const { claim } = await run('intent.claim', { intent });
	const { review, revision } = await run('intent.submit', { intent, head });
	return { intent, branch, claim, review, revision };
}

async function staged(pr: number, seed: string) {
	const sign = await register(sql, actors.admin.id, 'credential-' + pr);
	const original = await admit(pr);
	const batch = await verifiedBatch({ sql, ctx }, seed, recorder.dispatched);
	const { snapshot, candidate, observe } = batch;
	expected.push({ snapshot, candidate, manifest });
	expect((await batch.submit(batch.report)).status).toBe(200);
	const evidence = () =>
		sql(
			`select c.review,c.admitted_review_id,c.head,j.proof,j.artifact,r.members,r.consent,r.staged
 from delivery.change c join delivery.snapshot j on c.id=any(j.members)
 join delivery.release r on r.snapshot=j.id where j.id=$1`,
			[snapshot]
		);
	const before = await evidence();
	expect(before).toMatchObject([
		{ review: original.review, head, admitted_review_id: 'review-' + pr }
	]);
	const assertion = async ({ id: release, digest }: { id: string; digest: string }) => {
		const { challenge } = await run('release.challenge', { release, digest });
		return { release, response: sign(challenge) };
	};
	const { intent, branch } = original;
	const { seq, revision_state } = await run('intent.get', { intent });
	expect(revision_state).toBe('verified');
	await expect(run('intent.pr', { intent, title: 'Edit (I-' + seq + ')' })).rejects.toThrow(
		'revision_pinned'
	);
	expect(await sql('select id from forge_outbox where key=$1', ['pr:' + branch])).toEqual([]);
	expect(recorder.attempted).toEqual([]);
	const old = await run('release.pending');
	const stale = await assertion(old);
	async function finish(chain?: number[]) {
		expect(await evidence()).toEqual(before);
		await expect(run('release.sign', stale)).rejects.toThrow();
		expect(await sql('select receipt from delivery.release where snapshot=$1', [snapshot])).toEqual(
			[{ receipt: null }]
		);
		const latest = await run('release.pending');
		expect(latest.digest).not.toBe(old.digest);
		const reviewed = [
			{ id: original.intent, head, pr_number: chain?.at(-1) ?? pr, pr_chain: chain ?? [] }
		];
		expect(latest.intents).toMatchObject(reviewed);
		const fresh = await assertion(latest);
		if (chain) {
			const changePr = (n: number) =>
				sql('update intent set pr_number=$2 where id=$1', [original.intent, n]);
			await changePr(chain[0]!);
			await expect(run('release.pending')).rejects.toThrow('incomplete_release_review');
			await expect(run('release.sign', fresh)).rejects.toThrow('incomplete_release_review');
			await changePr(chain.at(-1)!);
		}
		await run('release.sign', fresh);
		const [{ receipt, signed_payload }] = await sql(
			'select receipt,signed_payload from delivery.release where snapshot=$1',
			[snapshot]
		);
		expect(signed_payload.intents).toMatchObject(reviewed);
		const { deploymentReview } = await import('../api/ops/deploy-review');
		const { confirmReview } = await import('../delivery/deploy-host');
		await confirmReview(
			{ review: (req: Request) => deploymentReview(req, true, ctx, ctx.ports.forge) },
			{ ...signed_payload, runner, signature: receipt },
			webhook,
			new AbortController().signal,
			true
		);
		expect(await observe(receipt)).toBe(200);
		expect(await observe(receipt)).toBe(409);
		expect(await sql('select phase from delivery.board where id=$1', [original.revision])).toEqual([
			{ phase: 'live' }
		]);
		await expectOnlyVerifiers(sql, recorder, ...expected);
	}
	return { ...original, stale, finish };
}

test('reopened PR needs a current holder and a fresh approval on the original verified head', async () => {
	const { intent, branch, claim, review, revision, stale, finish } = await staged(1, 'c');
	facts[1] = { approved: { branch, head: changed, review: 'different-head' } };
	await expect(run('release.sign', stale)).rejects.toThrow('unreviewed_head');
	await expect(run('intent.submit', { intent, head: changed })).rejects.toThrow('revision_pinned');
	const refresh = () => run('intent.submit', { intent, head, refresh_review: review });
	facts[1] = { closed: { branch, head } };
	await expect(refresh()).rejects.toThrow('unreviewed_head');
	await run('intent.release', { intent, token: claim.token });
	facts[1] = { approved: { branch, head, review: 'reopened' } };
	await expect(refresh()).rejects.toThrow('not_holder');
	expect((await run('intent.claim', { intent })).claim.token).toBeGreaterThan(claim.token);
	const fresh = await refresh();
	expect(fresh).toMatchObject({ revision, head, revision_state: 'verified' });
	expect(fresh.review).not.toBe(review);
	await expect(refresh()).rejects.toThrow('refresh_unavailable');
	await finish();
});

test('only an explicitly closed PR may transfer the same verified head to a newly reviewed PR', async () => {
	const { intent, branch, review, revision, finish } = await staged(2, 'd');
	const replace = () =>
		run('intent.submit', { intent, head, refresh_review: review, replacement_pr: 3 });
	const target = { branch, head },
		approved = { ...target, review: 'replacement' };
	await expect(run('intent.update', { intent, pr_number: 3 })).rejects.toThrow('revision_pinned');
	facts[3] = { approved };
	for (const previous of [
		facts[2],
		{},
		{ closed: { branch, head: changed } },
		{ closed: { branch: 'other', head } }
	]) {
		facts[2] = previous;
		await expect(replace()).rejects.toThrow('unreviewed_head');
	}
	facts[2] = { closed: target };
	for (const altered of [{ head: changed }, { branch: 'other' }]) {
		facts[3] = { approved: { ...approved, ...altered } };
		await expect(replace()).rejects.toThrow('unreviewed_head');
	}
	facts[3] = { approved: { ...approved, review: 'review-2' } };
	await expect(replace()).rejects.toThrow('refresh_unavailable');
	facts[3] = { approved };
	await expect(run('intent.submit', { intent, head, replacement_pr: 3 })).rejects.toThrow(
		'refresh_unavailable'
	);
	const detail = () => run('intent.get', { intent });
	expect((await detail()).revision_review).toBe(review);
	const fresh = await replace();
	expect(await detail()).toMatchObject({ revision_review: fresh.review, pr_number: 3 });

	expect(fresh).toMatchObject({ revision, head, revision_state: 'verified' });
	expect(fresh.review).not.toBe(review);
	facts[3] = { closed: target };
	facts[2] = { approved: { ...target, review: 'recycled' } };
	await expect(
		run('intent.submit', { intent, head, refresh_review: fresh.review, replacement_pr: 2 })
	).rejects.toThrow('refresh_unavailable');
	facts[4] = { approved: { ...target, review: 'another-approval' } };
	const next = await run('intent.submit', {
		intent,
		head,
		refresh_review: fresh.review,
		replacement_pr: 4
	});
	expect(await detail()).toMatchObject({ revision_review: next.review, pr_number: 4 });
	await finish([2, 3, 4]);
	expect(await detail()).toMatchObject({ revision_review: null, claim: null, pr_number: 4 });
	facts[4] = { closed: target };
	facts[5] = { approved: { ...target, review: 'too-late' } };
	await expect(
		run('intent.submit', { intent, head, refresh_review: next.review, replacement_pr: 5 })
	).rejects.toThrow('not_holder');
	await expect(run('intent.claim', { intent })).rejects.toThrow('not_claimable: live');
});

test('staging locks the intents it relies on before it reads their approvals and writes', async () => {
	const { intent } = await admit(98);
	const batch = await verifiedBatch({ sql, ctx }, 'e', recorder.dispatched);
	const { snapshot, candidate } = batch;
	expected.push({ snapshot, candidate, manifest });
	const { pool } = ctx.db;
	const connect = pool.connect.bind(pool);
	const seen: string[] = [];
	const watched = spyOn(pool, 'connect').mockImplementation((async (done?: never) => {
		// pool.query takes its own connection this way. Only the transaction is watched.
		if (done) return connect(done);
		const client = await connect();
		const query = client.query.bind(client) as (...a: unknown[]) => unknown;
		return {
			query: (q: string, p?: unknown[]) => {
				seen.push(`${q} ${JSON.stringify(p ?? [])}`);
				return query(q, p);
			},
			release: () => client.release()
		};
	}) as never);
	try {
		expect((await batch.submit(batch.report)).status).toBe(200);
	} finally {
		watched.mockRestore();
	}
	const lock = seen.findIndex(
		(q) => q.includes('FROM intent WHERE id') && q.includes('FOR UPDATE')
	);
	const write = seen.findIndex((q) => q.includes('insert into delivery.stage_evidence'));
	expect(seen[lock]).toContain(intent);
	expect(lock).toBeGreaterThan(seen.indexOf('BEGIN []'));
	expect(write).toBeGreaterThan(lock);
	expect(seen.slice(write)).toContain('COMMIT []');
});
