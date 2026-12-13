// A permanent refusal parks one write. Throttling still applies to the whole adapter.
import { recordingForge, claimedPr, scorePr } from '../test/helpers/fixtures';
import { afterEach, beforeAll, expect, test } from 'bun:test';
import { useLocal } from '../test/helpers/local';

import type { User } from '../api/identity';

const admin: User = {
	id: 'u-isolate',
	name: 'Ada',
	role: 'admin',
	liveRole: 'admin',
	agent: false
};
let outbox: typeof import('../api/ops/forge-outbox');

const order: string[] = [];
let prError: Error | null = null;
let throttle: Error | null = null;
const { forge } = recordingForge({
	openPr: async (pr) => {
		order.push(pr.title);
		if (throttle) throw throttle;
		if (pr.branch === 'codex/isolated' && prError) throw prError;
		return pr.branch === 'codex/isolated' ? 123 : 124;
	}
});
const local = useLocal('gate-isolation', { as: admin, forge });
const { ctx, sql } = local;
let request: Awaited<ReturnType<typeof claimedPr>>;
beforeAll(async () => {
	request = await claimedPr(local, 'codex/isolated');
	outbox = await import('../api/ops/forge-outbox');
});
afterEach(async () => {
	order.length = 0;
	prError = null;
	throttle = null;
	await sql('DELETE FROM forge_outbox');
});

const reply = (status: number, body: unknown, headers: Record<string, string> = {}) =>
	new Response(JSON.stringify(body), { status, headers });

test("GitHub's 403 says whether it is a rate limit or a refusal", async () => {
	const { githubError } = await import('../api/forge-http');
	const { failureOf } = await import('../api/outbox/failure');
	const refused = await githubError(
		'/repos/o/r/actions/workflows/ci.yml/dispatches',
		reply(403, { message: 'Resource not accessible by integration' })
	);
	expect(refused.message).toContain('403 refused');
	expect(refused.message).toContain('Resource not accessible by integration');
	expect(failureOf(refused, 1)).toBe('refused');
	const limited = [
		reply(403, { message: 'You have exceeded a secondary rate limit.' }),
		reply(403, { message: 'API rate limit exceeded' }, { 'x-ratelimit-remaining': '0' }),
		reply(403, { message: 'slow' }, { 'retry-after': '60' }),
		reply(429, { message: 'Too many requests' })
	];
	for (const r of limited) {
		const e = await githubError('/repos/o/r/pulls', r);
		expect(failureOf(e, 1)).toBe('throttled');
	}
	// A bare 403 from before this change still pauses the lane: never less careful than it was.
	expect(failureOf(new Error('github /x: 403'), 1)).toBe('throttled');
	// A 500 or a network error is tried again with backoff; a 404 or 422 parks after three tries.
	expect(failureOf(await githubError('/x', reply(500, {})), 1)).toBe('retry');
	expect(failureOf(await githubError('/x', reply(422, { message: 'No commit' })), 1)).toBe('retry');
	expect(failureOf(await githubError('/x', reply(422, { message: 'No commit' })), 3)).toBe(
		'refused'
	);
});

test('a refused write parks, and the next write is sent in the same drain', async () => {
	prError = new Error('github /pulls: 403 refused: Resource not accessible by integration');
	await outbox.send(ctx, request);
	expect(order).toEqual(['codex/isolated']);
	const [parked] = await sql(
		`SELECT attempts, error, parked_at IS NOT NULL AS parked,
		        not_before > now() + interval '50 minutes' AS later
		 FROM forge_outbox WHERE sent_at IS NULL`
	);
	expect(parked).toMatchObject({ attempts: 1, parked: true, later: true });
	expect(parked.error).toContain('403 refused');
	// Nothing waits behind it: a separate PR goes out at once.
	expect(await outbox.send(ctx, scorePr('k1'))).toBe('sent');
	expect(order).toEqual(['codex/isolated', 'k1']);
	// The same branch asks again: the parked row keeps its key and its park; GitHub is not asked.
	await outbox.send(ctx, request);
	expect(order).toEqual(['codex/isolated', 'k1']);
	expect(await sql('SELECT 1 FROM forge_outbox WHERE sent_at IS NULL')).toHaveLength(1);
	// An hour later (a permission granted meanwhile) it is tried again and sent.
	prError = null;
	await sql(`UPDATE forge_outbox SET not_before = now() WHERE sent_at IS NULL`);
	expect((await outbox.drain(ctx)).sent).toBe(1);
	expect(await sql('SELECT 1 FROM forge_outbox WHERE sent_at IS NULL')).toHaveLength(0);
});

test('a rate limit still pauses the lane, as GitHub asks', async () => {
	throttle = new Error('github /repos/o/r/pulls: 403 rate limited');
	expect(await outbox.send(ctx, scorePr('t1'))).toBe('queued');
	expect(await outbox.send(ctx, request)).toBe('queued');
	expect(order).toEqual(['t1']);
	const rows = await sql('SELECT parked_at FROM forge_outbox WHERE sent_at IS NULL');
	expect(rows.every((r) => r.parked_at === null)).toBe(true);
});

test('after throttling, manual and scores PRs resume in arrival order', async () => {
	throttle = new Error('github /repos/o/r/pulls: 403 rate limited');
	// GitHub said slow down: the lane pauses, and what comes next waits, oldest first by age.
	await outbox.send(ctx, scorePr('m0'));
	await outbox.send(ctx, request);
	await outbox.send(ctx, await claimedPr(local, 'm1'));
	expect(order).toEqual(['m0']);
	// GitHub is willing again; all are due. All supported writes share the same priority.
	throttle = null;
	order.length = 0;
	await sql(`UPDATE forge_outbox SET not_before = now() WHERE sent_at IS NULL`);
	await outbox.drain(ctx);
	expect(order).toEqual(['m0', 'codex/isolated', 'm1']);
});

test('a parked write crosses outbox_parked at once and does not count as waiting', async () => {
	const { signalsOf } = await import('../api/watch');
	const now = Date.parse('2026-12-10T14:00:00Z');
	const signals = signalsOf({
		now,
		prs: [],
		lost_claims: [],
		outbox: [
			{
				adapter: 'github',
				created_at: now - 3 * 3_600_000,
				key: 'pr:codex/isolated',
				parked: true,
				error: 'github /pulls: 403 refused: Resource not accessible by integration'
			}
		],
		ceilings: [],
		quality: {
			failed: null,
			conflicts: null,
			expired: null,
			missing: null,
			before: { failed: null, conflicts: null, expired: null }
		}
	});
	const parked = signals.find((s) => s.name === 'outbox_parked')!;
	expect(parked.crossed).toBe(true);
	expect(parked.evidence).toContain('pr:codex/isolated');
	expect(parked.evidence).toContain('Resource not accessible by integration');
	expect(signals.find((s) => s.name === 'outbox_waiting:github')!.value).toBe(0);
});
