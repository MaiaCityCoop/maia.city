// G (I-402) A failure in the outbox stops only its own write.
// 2026-12-10, found on live: the avenmaia-agent App has no Actions permission, so GitHub answered
// every 'heal:dispatch:ci@main' with 403 'Resource not accessible by integration'. The engine read
// every 403 as 'slow down': the whole GitHub lane paused, and 44 writes (the judge's checks, a
// release's promotion) waited behind one write that could never be sent. Now:
//   - GitHub's 403 says which it is: a rate limit (throttled) or a refusal (refused);
//   - a refused write parks: it is tried again only after an hour, and nothing waits behind it;
//   - a rate limit still pauses the lane, as GitHub asks;
//   - the merge path (checks, auto-merge, intent PRs) goes before upkeep (heal, dispatch);
//   - a parked write crosses the watch's outbox_parked signal at once, naming its key and error,
//     and is not counted as a write that waits.
import { afterEach, beforeAll, expect, test } from 'bun:test';
import { useLocal } from '../test/helpers/local';
import type { Check, Forge } from '../api/forge';
import type { User } from '../api/identity';
import type { OpContext } from '../api/ops/registry';

const admin: User = {
	id: 'u-isolate',
	name: 'Ada',
	role: 'admin',
	liveRole: 'admin',
	agent: false
};
let ctx: OpContext;
let sql: (q: string, p?: unknown[]) => Promise<any[]>;
useLocal('gate-isolation');
let setForge: (f: Forge | null) => void = () => {};
let outbox: typeof import('../api/ops/forge-outbox');

const order: string[] = [];
let healError: Error | null = null;
let checkError: Error | null = null;
const forge: Forge = {
	check: async (c) => {
		order.push(`check:${c.sha}`);
		if (checkError) throw checkError;
	},
	pulls: async () => ({}),
	heal: async (a) => {
		order.push(`heal:${a.do}`);
		if (healError) throw healError;
	}
};
const check = (sha: string): Check => ({
	sha,
	name: 'maia judge',
	conclusion: 'success',
	title: 'ok',
	summary: ''
});
const healCi = { kind: 'heal', action: { do: 'dispatch', workflow: 'ci', ref: 'main' } } as const;

beforeAll(async () => {
	ctx = (await import('../api/ops')).contextFor(admin);
	sql = (q, p = []) => ctx.db.query(q, p);
	({ setForge } = await import('../api/forge'));
	setForge(null);
	outbox = await import('../api/ops/forge-outbox');
});
afterEach(async () => {
	order.length = 0;
	healError = null;
	checkError = null;
	setForge(null);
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
		const e = await githubError('/repos/o/r/check-runs', r);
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
	setForge(forge);
	healError = new Error('github /dispatches: 403 refused: Resource not accessible by integration');
	await outbox.sendAll(ctx, [healCi]);
	expect(order).toEqual(['heal:dispatch']);
	const [parked] = await sql(
		`SELECT attempts, error, parked_at IS NOT NULL AS parked,
		        not_before > now() + interval '50 minutes' AS later
		 FROM forge_outbox WHERE sent_at IS NULL`
	);
	expect(parked).toMatchObject({ attempts: 1, parked: true, later: true });
	expect(parked.error).toContain('403 refused');
	// Nothing waits behind it: a judge's check goes out at once.
	expect(await outbox.send(ctx, { kind: 'check', check: check('k1') })).toBe('sent');
	expect(order).toEqual(['heal:dispatch', 'check:k1']);
	// The heal pass asks again: the parked row keeps its key and its park; GitHub is not asked.
	await outbox.sendAll(ctx, [healCi]);
	expect(order).toEqual(['heal:dispatch', 'check:k1']);
	expect(await sql('SELECT 1 FROM forge_outbox WHERE sent_at IS NULL')).toHaveLength(1);
	// An hour later (a permission granted meanwhile) it is tried again and sent.
	healError = null;
	await sql(`UPDATE forge_outbox SET not_before = now() WHERE sent_at IS NULL`);
	expect((await outbox.drain(ctx)).sent).toBe(1);
	expect(await sql('SELECT 1 FROM forge_outbox WHERE sent_at IS NULL')).toHaveLength(0);
});

test('a rate limit still pauses the lane, as GitHub asks', async () => {
	setForge(forge);
	checkError = new Error('github /repos/o/r/check-runs: 403 rate limited');
	expect(await outbox.send(ctx, { kind: 'check', check: check('t1') })).toBe('queued');
	expect(await outbox.send(ctx, { kind: 'check', check: check('t2') })).toBe('queued');
	expect(order).toEqual(['check:t1']);
	const rows = await sql('SELECT parked_at FROM forge_outbox WHERE sent_at IS NULL');
	expect(rows.every((r) => r.parked_at === null)).toBe(true);
});

test('the merge path goes before upkeep that waited longer', async () => {
	setForge(forge);
	checkError = new Error('github /repos/o/r/check-runs: 403 rate limited');
	// GitHub said slow down: the lane pauses, and what comes next waits, oldest first by age.
	await outbox.send(ctx, { kind: 'check', check: check('m0') });
	await outbox.sendAll(ctx, [healCi]);
	await outbox.send(ctx, { kind: 'check', check: check('m1') });
	expect(order).toEqual(['check:m0']);
	// GitHub is willing again; all are due. The check m1 is younger than the heal, yet goes first.
	checkError = null;
	order.length = 0;
	await sql(`UPDATE forge_outbox SET not_before = now() WHERE sent_at IS NULL`);
	await outbox.drain(ctx);
	expect(order).toEqual(['check:m0', 'check:m1', 'heal:dispatch']);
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
				key: 'heal:dispatch:ci@main',
				parked: true,
				error: 'github /dispatches: 403 refused: Resource not accessible by integration'
			}
		],
		ceilings: [],
		revert_rate: null,
		gate_failure_rate: null,
		main_gate_failure_rate: null
	});
	const parked = signals.find((s) => s.name === 'outbox_parked')!;
	expect(parked.crossed).toBe(true);
	expect(parked.evidence).toContain('heal:dispatch:ci@main');
	expect(parked.evidence).toContain('Resource not accessible by integration');
	expect(signals.find((s) => s.name === 'outbox_waiting:github')!.value).toBe(0);
});
