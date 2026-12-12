// G (I-74) The harness measures itself. Split out of I-14 on 2026-12-07: how long an idea takes to
// reach live, how often merged work is handed back, how often gates fail, and how many claims ran
// out while held were nowhere to be read. harness.metrics computes all four for a window from the
// trace, the verdicts and the claims, nothing else.
import { beforeAll, expect, test } from 'bun:test';
import { useLocal } from '../test/helpers/local';
import type { CiClaims } from '../api/ci';
import { activeGate } from '../test/helpers/active-gate';
import type { User } from '../api/identity';

let run: (name: string, input?: object) => Promise<any>;
let ci: (name: string, input: object, claims: CiClaims) => Promise<any>;
let sql: (q: string, p?: unknown[]) => Promise<unknown>;
const fixture = useLocal('gate-harness');
const person: User = { id: 'u-ada', name: 'Ada', role: 'admin', liveRole: 'admin', agent: false };

beforeAll(async () => {
	sql = (q, p = []) => fixture.ctx.db.pool.query(q, p);
	const ops = await import('../api/ops');
	run = (name, input = {}) => ops.runOp(name, input, person);
	ci = (name, input, claims) => ops.runCiOp(name, input, claims);
});

/** A trace record about an intent, at a given time (the history the board already keeps). */
async function record(intent: string, kind: string, title: string, at: string) {
	const id = crypto.randomUUID();
	await sql(`INSERT INTO trace (id, kind, title, actor, at) VALUES ($1, $2, $3, 'test', $4)`, [
		id,
		kind,
		title,
		at
	]);
	await sql(`INSERT INTO ref (from_id, rel, to_id) VALUES ($1, 'about', $2)`, [id, intent]);
}
async function intent(title: string, created: string) {
	const i = await run('intent.create', { title });
	await sql('UPDATE intent SET created_at = $2 WHERE id = $1', [i.id, created]);
	return i.id as string;
}

test('idea to live and the revert rate, from the trace, within the window', async () => {
	const a = await intent('A', '2025-01-01T00:00:00Z');
	const b = await intent('B', '2025-01-02T00:00:00Z');
	const c = await intent('C', '2025-01-02T00:00:00Z');
	await record(a, 'state', 'proposal -> live', '2025-01-01T10:00:00Z');
	await record(b, 'state', 'proposal -> live', '2025-01-03T00:00:00Z');
	await record(c, 'state', 'testing -> live', '2025-01-02T02:00:00Z');
	// Outside the window: not counted.
	await record(c, 'state', 'proposal -> live', '2025-02-01T00:00:00Z');
	for (const i of [a, b, c, a])
		await record(i, 'state', 'working -> merged', '2025-01-04T00:00:00Z');
	await record(b, 'note', 'PR #9 cleared: back to a worker', '2025-01-05T00:00:00Z');
	const m = await run('harness.metrics', {
		from: '2025-01-01T00:00:00Z',
		to: '2025-01-08T00:00:00Z'
	});
	expect(m.idea_to_live).toEqual({ count: 3, median_hours: 10, p80_hours: 24 });
	expect(m.revert_rate).toEqual({ merged: 4, reverted: 1, rate: 0.25 });
});

test('gate failure rate on PRs and on main, from the judge verdicts', async () => {
	const g = await activeGate(person, {
		title: 'probe',
		runner: 'test',
		spec: { path: 'gates/probe.test.ts' },
		rule: '== 1',
		strength: 'tested',
		scope: 'global',
		source: { base64: Buffer.from('// probe').toString('base64') }
	});
	const pr: CiClaims = {
		sha: 'a'.repeat(40),
		ref: 'refs/pull/5/merge',
		pr: 5,
		event: 'pull_request',
		runId: 'r1'
	};
	const main: CiClaims = {
		sha: 'b'.repeat(40),
		ref: 'refs/heads/main',
		pr: null,
		event: 'push',
		branch: 'main',
		runId: 'r2'
	};
	const report = (claims: CiClaims, value: number) =>
		ci('gate.report', { gate_id: g.id, def_hash: g.def_hash, value }, claims);
	await report(pr, 1);
	await report(pr, 0);
	await report(main, 0);
	const now = Date.now();
	const m = await run('harness.metrics', {
		from: new Date(now - 3_600_000).toISOString(),
		to: new Date(now + 3_600_000).toISOString()
	});
	expect(m.gate_failure_rate).toEqual({
		pr: { verdicts: 2, failed: 1, rate: 0.5 },
		main: { verdicts: 1, failed: 1, rate: 1 }
	});
});

test('expired claims: leases that ran out while still held', async () => {
	const held = await intent('held', new Date().toISOString());
	const freed = await intent('freed', new Date().toISOString());
	for (const i of [held, freed]) {
		await sql(
			`INSERT INTO claim (intent_id, holder, agent, actor, token, claimed_at, expires_at)
			 VALUES ($1, $2, 'agent', 'Ada', 1, now() - interval '20 minutes', now() - interval '5 minutes')`,
			[i, i === held ? 'session-1' : null]
		);
	}
	const now = Date.now();
	const m = await run('harness.metrics', {
		from: new Date(now - 3_600_000).toISOString(),
		to: new Date(now + 3_600_000).toISOString()
	});
	expect(m.expired_claims).toBe(1);
});

test('the window defaults to the last 7 days', async () => {
	const m = await run('harness.metrics');
	expect(new Date(m.to).getTime() - new Date(m.from).getTime()).toBe(7 * 86_400_000);
});
