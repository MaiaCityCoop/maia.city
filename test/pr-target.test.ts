import { afterEach, test, expect } from 'bun:test';
import { rejects } from 'node:assert/strict';
import { githubPrCall, openOrUpdatePr, PrTargetMismatch } from '../api/forge-pr';
import { currentApprovals } from '../api/ops/admission';
import { useNetwork } from '../api/services/transport';

// Forge reads the API URL at import time, before any database fixture starts.
const localUrl = process.env.API_URL === undefined;
if (localUrl) process.env.API_URL = 'http://localhost:0';
const { readPulls } = await import('../api/forge').finally(() => {
	if (localUrl) delete process.env.API_URL;
});

afterEach(() => useNetwork(null));
const repo = 'owner/repo',
	branch = 'fix/my-branch';
test('the App selects only the exact main target and never patches a mismatched or ambiguous PR', async () => {
	const ref = (name: string, full_name = repo) => ({ ref: name, repo: { full_name } });
	const pr = {
		number: 5,
		node_id: 'node',
		draft: false,
		state: 'open',
		head: ref(branch),
		base: ref('main')
	};
	const calls: string[] = [];
	let result: unknown;
	const call = githubPrCall(async (method, path) => {
		if (method === 'GET') {
			expect(path).toBe('/repos/owner/repo/pulls?head=owner:fix%2Fmy-branch&state=open&base=main');
			return result;
		}
		calls.push(method + ' ' + path);
		return method === 'POST' ? { ...pr, number: 6 } : pr;
	});
	const write = (expectPr: number | null | undefined) =>
		openOrUpdatePr(call, repo, { branch, title: 'T', body: '', draft: false, expectPr });
	for (const bad of [
		{ state: 'closed' },
		{ base: ref('next') },
		{ base: undefined },
		{ head: ref('other') },
		{ head: ref(branch, 'fork/repo') },
		{ head: undefined },
		{ base: ref('main', 'owner/other') }
	]) {
		result = [{ ...pr, ...bad }];
		await rejects(write(5));
	}
	result = [pr, pr];
	await rejects(write(5));
	expect(calls).toEqual([]);
	result = [pr];
	for (const expected of [undefined, null, 6]) await rejects(write(expected), PrTargetMismatch);
	expect(calls).toEqual([]);
	expect(await write(5)).toBe(5);
	result = [];
	for (const expected of [undefined, 5]) await rejects(write(expected), PrTargetMismatch);
	expect(await write(null)).toBe(6);
	expect(calls).toEqual(['PATCH /repos/owner/repo/pulls/5', 'POST /repos/owner/repo/pulls']);

	const promote = {
		id: pr.node_id,
		number: 5,
		isDraft: false,
		state: 'OPEN',
		isCrossRepository: false,
		headRefName: branch,
		baseRefName: 'main'
	};
	const ready = (p: object) => ({ data: { markPullRequestReadyForReview: { pullRequest: p } } });
	const send = (existing: typeof pr | null, response: unknown, promotion?: unknown) =>
		openOrUpdatePr(
			githubPrCall(async (method, path) =>
				method === 'GET' ? (existing ? [existing] : []) : path === '/graphql' ? promotion : response
			),
			repo,
			{ branch, title: 'T', body: '', draft: false, expectPr: existing?.number ?? null }
		);
	const draft = { ...pr, draft: true };
	for (const bad of [
		{ number: 5 },
		{ ...pr, state: 'closed' },
		{ ...pr, head: ref(branch, 'fork/repo') },
		draft
	]) {
		await rejects(send(null, bad));
		await rejects(send(pr, bad));
	}
	await rejects(send(pr, { ...pr, number: 6 }));
	await rejects(send(pr, { ...pr, node_id: 'other' }));
	for (const bad of [
		{},
		ready({ ...promote, isDraft: true }),
		ready({ ...promote, id: 'other' }),
		ready({ ...promote, baseRefName: 'next' }),
		{ ...ready(promote), errors: [{}] }
	])
		await rejects(send(draft, draft, bad));
	expect(await send(draft, draft, ready(promote))).toBe(5);
});
test('release rechecks require explicit queue and auto-merge facts for the approved head', async () => {
	const head = 'a'.repeat(40);
	const pr = {
		state: 'OPEN',
		baseRefName: 'main',
		isCrossRepository: false,
		isDraft: false,
		isInMergeQueue: false,
		autoMergeRequest: null,
		headRefName: branch,
		headRefOid: head,
		reviewDecision: 'APPROVED',
		reviews: { nodes: [{ id: 'review', state: 'APPROVED', commit: { oid: head } }] },
		commits: { nodes: [] }
	};
	let change: object = {};
	useNetwork(async (_, init) => {
		const { query } = JSON.parse(String(init.body));
		expect(query).toContain('isInMergeQueue');
		expect(query).toContain('autoMergeRequest');
		expect(query).toContain('latestOpinionatedReviews(first:100,writersOnly:true)');
		return Response.json({ data: { repository: { p5: { ...pr, ...change } } } });
	});
	const pulls = (ids: number[], review?: boolean) => readPulls(repo, 'stub', ids, review);
	const members = [{ intent: 'intent', pr: 5, branch, head, review: 'review', deps: [] }];
	expect(await currentApprovals({ pulls }, members)).toHaveLength(1);
	const facts = (await pulls([5], true))[5];
	for (const queued of [true, undefined]) {
		const stale = { ...facts, queued } as typeof facts;
		await rejects(
			currentApprovals({ pulls: async () => ({ 5: stale }) }, members),
			/unreviewed_head/
		);
	}
	for (change of [
		{ isInMergeQueue: true },
		{ isInMergeQueue: undefined },
		{ autoMergeRequest: { enabledAt: 'now' } },
		{ autoMergeRequest: undefined }
	])
		await rejects(currentApprovals({ pulls }, members), /unreviewed_head/);
});

test('only a fresh review lookup proves a same-repo PR was closed without merging', async () => {
	const head = 'a'.repeat(40);
	const pr = {
		state: 'CLOSED',
		merged: false,
		baseRefName: 'main',
		isCrossRepository: false,
		isInMergeQueue: false,
		autoMergeRequest: null,
		headRefName: branch,
		headRefOid: head,
		commits: { nodes: [] }
	};
	let change: object = {};
	let partial = false;
	let query = '';
	useNetwork(async (_, init) => {
		query = JSON.parse(String(init.body)).query;
		return Response.json({
			data: { repository: { p5: { ...pr, ...change } } },
			...(partial ? { errors: [{}] } : {})
		});
	});
	const read = async (review = true) => (await readPulls(repo, 'stub', [5], review))[5]!;
	expect((await read(false)).closed).toBeUndefined();
	expect(query).not.toContain('merged');
	const facts = await read();
	for (const field of Object.keys(pr)) expect(query).toContain(field);
	expect(facts.closed).toEqual({ branch, head });
	expect(facts.approved).toBeUndefined();
	for (change of [
		{ state: 'OPEN' },
		{ state: 'MERGED' },
		{ merged: true },
		{ baseRefName: 'next' },
		{ isCrossRepository: true },
		{ isInMergeQueue: true },
		{ autoMergeRequest: { enabledAt: 'now' } },
		{ headRefName: '' },
		{ headRefOid: '' },
		...Object.keys(pr)
			.filter((k) => k !== 'commits')
			.map((k) => ({ [k]: undefined }))
	])
		expect((await read()).closed).toBeUndefined();
	change = {};
	partial = true;
	await rejects(read(), /Incomplete GitHub review response/);
});
