// G (I-249) Every GitHub write goes through one budgeted outbox in Neon.
// 2026-12-09, found on live: a loop of Reconcile dispatches ran the App into GitHub's limit for
// writes, and for ten minutes every 'maia judge' post and every delegation was refused with 403 and
// lost: nothing merged, and judges had to be re-run by hand. Now a write is a row first:
//   - unsent writes with the same key merge, the newest body winning (one judge per commit);
//   - a burst stops at the budget (60 a minute, 400 an hour) and the rest waits for the drain;
//   - a refused write (403, 429) waits with backoff, pauses the outbox, and is sent again later;
//   - the drain forgets sent rows after a day;
//   - the App's installation token is asked for once, not before every call.
import { afterEach, beforeAll, expect, test } from 'bun:test';
import { useLocal } from '../test/helpers/local';
import { useNetwork } from '../api/services/transport';
import { generateKeyPairSync } from 'node:crypto';
import type { Check, Forge } from '../api/forge';
import type { User } from '../api/identity';
import type { OpContext } from '../api/ops/registry';

const admin: User = { id: 'u-outbox', name: 'Ada', role: 'admin', liveRole: 'admin', agent: false };
let ctx: OpContext;
let sql: (q: string, p?: unknown[]) => Promise<any[]>;
useLocal('gate-outbox');
let setForge: (f: Forge | null) => void = () => {};
let outbox: typeof import('../api/ops/forge-outbox');

const posted: Check[] = [];
let refuse = false;
const recorder: Forge = {
	check: async (c) => {
		posted.push(c);
		if (refuse) throw new Error('github /repos/o/r/check-runs: 403');
	},
	pulls: async () => ({})
};
const check = (sha: string, title = 'ok'): Check => ({
	sha,
	name: 'maia judge',
	conclusion: 'success',
	title,
	summary: ''
});

beforeAll(async () => {
	ctx = (await import('../api/ops')).contextFor(admin);
	// One database for the whole file, even if another file's local live replaces the global one.
	sql = (q, p = []) => ctx.db.query(q, p);
	({ setForge } = await import('../api/forge'));
	// Another file may have left a forge installed in this process.
	setForge(null);
	outbox = await import('../api/ops/forge-outbox');
});
afterEach(async () => {
	posted.length = 0;
	refuse = false;
	setForge(null);
	await sql('DELETE FROM forge_outbox');
});

const unsent = () =>
	sql('SELECT key, body, attempts, error FROM forge_outbox WHERE sent_at IS NULL');
const dueNow = () => sql('UPDATE forge_outbox SET not_before = now() WHERE sent_at IS NULL');

test('without a forge nothing is written or kept', async () => {
	expect(await outbox.send(ctx, { kind: 'check', check: check('a1') })).toBe('none');
	expect(await sql('SELECT 1 FROM forge_outbox')).toHaveLength(0);
});

test('a write the budget allows is sent at once and kept as sent', async () => {
	setForge(recorder);
	expect(await outbox.send(ctx, { kind: 'check', check: check('b1') })).toBe('sent');
	expect(posted.map((c) => c.sha)).toEqual(['b1']);
	expect(await unsent()).toHaveLength(0);
});

test('a refused write waits with backoff, pauses the outbox, and is sent again later', async () => {
	setForge(recorder);
	refuse = true;
	expect(await outbox.send(ctx, { kind: 'check', check: check('c1') })).toBe('queued');
	expect(posted).toHaveLength(1);
	const [row] = await unsent();
	expect(row.attempts).toBe(1);
	expect(row.error).toContain('403');
	// GitHub said slow down: a new write waits too, without asking GitHub again.
	expect(await outbox.send(ctx, { kind: 'check', check: check('c2') })).toBe('queued');
	expect(posted).toHaveLength(1);
	// The backoff over and GitHub willing again: the drain sends both, oldest first.
	refuse = false;
	await dueNow();
	expect((await outbox.drain(ctx)).sent).toBe(2);
	expect(posted.slice(1).map((c) => c.sha)).toEqual(['c1', 'c2']);
	expect(await unsent()).toHaveLength(0);
});

test('unsent writes with the same key merge: one post, the newest', async () => {
	setForge(recorder);
	refuse = true;
	for (let i = 1; i <= 30; i++)
		await outbox.send(ctx, { kind: 'check', check: check('d1', `run ${i}`) });
	const rows = await unsent();
	expect(rows).toHaveLength(1);
	expect(rows[0].body.check.title).toBe('run 30');
	refuse = false;
	posted.length = 0;
	await dueNow();
	await outbox.drain(ctx);
	expect(posted.map((c) => c.title)).toEqual(['run 30']);
});

test('a burst stops at the minute budget; the rest waits for the drain', async () => {
	setForge(recorder);
	const n = outbox.BUDGET.perMinute + 10;
	for (let i = 0; i < n; i++) await outbox.send(ctx, { kind: 'check', check: check(`e${i}`) });
	expect(posted).toHaveLength(outbox.BUDGET.perMinute);
	expect(await unsent()).toHaveLength(10);
	expect((await outbox.drain(ctx)).sent).toBe(0);
	// A minute later the budget has room again.
	await sql(
		`UPDATE forge_outbox SET sent_at = sent_at - interval '61 seconds' WHERE sent_at IS NOT NULL`
	);
	expect((await outbox.drain(ctx)).sent).toBe(10);
	expect(await unsent()).toHaveLength(0);
});

test('dispatches merge by subject, and the scheduled drain forgets what was sent a day ago', async () => {
	const dispatched: string[] = [];
	setForge({ ...recorder, dispatch: async (event) => void dispatched.push(event) });
	await outbox.send(ctx, { kind: 'dispatch', event: 'go', payload: { n: 1 }, subject: 's' });
	expect(dispatched).toEqual(['go']);
	await sql(`UPDATE forge_outbox SET sent_at = now() - interval '2 days'`);
	await outbox.drainJob(ctx);
	expect(await sql('SELECT 1 FROM forge_outbox')).toHaveLength(0);
	expect(outbox.keyOf({ kind: 'dispatch', event: 'go', payload: { b: 1, a: 2 } })).toBe(
		outbox.keyOf({ kind: 'dispatch', event: 'go', payload: { a: 2, b: 1 } })
	);
});

test('the App asks GitHub for its installation token once, not before every call', async () => {
	const { appToken } = await import('../api/forge');
	const { privateKey } = generateKeyPairSync('rsa', {
		modulusLength: 2048,
		privateKeyEncoding: { type: 'pkcs1', format: 'pem' },
		publicKeyEncoding: { type: 'spki', format: 'pem' }
	});
	const asked: string[] = [];
	let expiresIn = 60 * 60_000;
	useNetwork(async (url: string | URL) => {
		const u = String(url);
		asked.push(u);
		const body = u.endsWith('/installation')
			? { id: 7 }
			: { token: `t${asked.length}`, expires_at: new Date(Date.now() + expiresIn).toISOString() };
		return new Response(JSON.stringify(body), { status: 200 });
	});
	try {
		const token = appToken('1', privateKey, 'o/r');
		const first = await token();
		expect(await token()).toBe(first);
		expect(await token()).toBe(first);
		expect(asked.filter((u) => u.endsWith('/access_tokens'))).toHaveLength(1);
		// Close to its expiry, a new one is asked for.
		expiresIn = 2 * 60_000;
		const fresh = appToken('1', privateKey, 'o/r');
		await fresh();
		await fresh();
		expect(asked.filter((u) => u.endsWith('/access_tokens'))).toHaveLength(3);
	} finally {
		useNetwork(null);
	}
});
