// G (I-249) Every GitHub write goes through one budgeted outbox in Neon.
// 2026-12-09, found on live: a loop of Reconcile dispatches ran the App into GitHub's limit for
// writes, and for ten minutes every 'maia judge' post and every delegation was refused with 403 and
// lost: nothing merged, and judges had to be re-run by hand. Now a write is a row first:
//   - mutable writes merge, committed PR payloads are frozen;
//   - a burst stops at the budget (60 a minute, 400 an hour) and the rest waits for the drain;
//   - a refused write (403, 429) waits with backoff, pauses the outbox, and is sent again later;
//   - the drain forgets sent rows after a day;
//   - the App's installation token is asked for once, not before every call.
import { recordingForge, claimedPr, scorePr } from '../test/helpers/fixtures';
import { afterEach, beforeAll, expect, test } from 'bun:test';
import { useLocal } from '../test/helpers/local';
import { useNetwork } from '../api/services/transport';
import { generateKeyPairSync } from 'node:crypto';

import type { User } from '../api/identity';

const admin: User = {
	id: 'u-outbox',
	name: 'Ada',
	role: 'admin',
	liveRole: 'admin',
	agent: false
};
const { provide, ctx, sql, run } = useLocal('gate-outbox', { as: admin });

let outbox: typeof import('../api/ops/forge-outbox');

let number = 0;
const { forge: recorder, refuse, attempted } = recordingForge({ openPr: async () => ++number });
const request = (branch: string) => claimedPr({ run, ctx }, branch);

beforeAll(async () => {
	// Another file may have left a forge installed in this process.
	provide('forge', null);
	outbox = await import('../api/ops/forge-outbox');
});
afterEach(async () => {
	attempted.length = 0;
	refuse(null);
	provide('forge', null);
	await sql('DELETE FROM forge_outbox');
});

const unsent = () =>
	sql('SELECT key, body, attempts, error FROM forge_outbox WHERE sent_at IS NULL');
const dueNow = () => sql('UPDATE forge_outbox SET not_before = now() WHERE sent_at IS NULL');

test('without a forge nothing is written or kept', async () => {
	expect(await outbox.send(ctx, await request('a1'))).toBe('none');
	expect(await sql('SELECT 1 FROM forge_outbox')).toHaveLength(0);
});

test('a write the budget allows is sent at once and kept as sent', async () => {
	provide('forge', recorder);
	expect(await outbox.send(ctx, await request('b1'))).toBe('sent');
	expect(attempted.map((c) => c.branch)).toEqual(['b1']);
	expect(await unsent()).toHaveLength(0);
});

test('a refused write waits with backoff, pauses the outbox, and is sent again later', async () => {
	provide('forge', recorder);
	refuse('github /repos/o/r/pulls: 403');
	expect(await outbox.send(ctx, await request('c1'))).toBe('queued');
	expect(attempted).toHaveLength(1);
	const [row] = await unsent();
	expect(row.attempts).toBe(1);
	expect(row.error).toContain('403');
	// GitHub said slow down: a new write waits too, without asking GitHub again.
	expect(await outbox.send(ctx, await request('c2'))).toBe('queued');
	expect(attempted).toHaveLength(1);
	// The backoff over and GitHub willing again: the drain sends both, oldest first.
	refuse(null);
	await dueNow();
	expect((await outbox.drain(ctx)).sent).toBe(2);
	expect(attempted.slice(1).map((c) => c.branch)).toEqual(['c1', 'c2']);
	expect(await unsent()).toHaveLength(0);
});

test('one committed request per key, with the original payload preserved', async () => {
	provide('forge', recorder);
	refuse('github /repos/o/r/pulls: 403');
	const first = scorePr('original');
	expect(await outbox.send(ctx, first)).toBe('queued');
	for (let i = 1; i <= 30; i++) expect(await outbox.send(ctx, scorePr(`edit ${i}`))).toBe('none');
	const rows = await unsent();
	expect(rows).toHaveLength(1);
	expect(rows[0].body).toEqual(first);
	refuse(null);
	attempted.length = 0;
	await dueNow();
	await outbox.drain(ctx);
	expect(attempted).toEqual([first]);
});

test('mutable unsent writes with the same key merge: one delivery, the newest', async () => {
	const id = crypto.randomUUID();
	for (let i = 1; i <= 30; i++)
		await outbox.queue(ctx, {
			kind: 'mail',
			mail: {
				id,
				flow: 'level-2',
				to: 'test@example.invalid',
				values: { name: `run ${i}` },
				user_id: null
			}
		});
	const rows = await unsent();
	expect(rows).toHaveLength(1);
	expect(rows[0].body.mail.values.name).toBe('run 30');
	const mail = await import('../api/mail');
	const start = mail.outbox().length;
	expect((await outbox.drain(ctx)).sent).toBe(1);
	expect(
		mail
			.outbox()
			.slice(start)
			.map((m) => m.text)
	).toEqual([expect.stringContaining('run 30')]);
});

test('a burst stops at the minute budget; the rest waits for the drain', async () => {
	provide('forge', recorder);
	const n = outbox.BUDGET.perMinute + 10;
	for (let i = 0; i < n; i++) await outbox.send(ctx, await request(`e${i}`));
	expect(attempted).toHaveLength(outbox.BUDGET.perMinute);
	expect(await unsent()).toHaveLength(10);
	expect((await outbox.drain(ctx)).sent).toBe(0);
	// A minute later the budget has room again.
	await sql(
		`UPDATE forge_outbox SET sent_at = sent_at - interval '61 seconds' WHERE sent_at IS NOT NULL`
	);
	expect((await outbox.drain(ctx)).sent).toBe(10);
	expect(await unsent()).toHaveLength(0);
});

test('one dispatch key per snapshot and the drain forgets completed writes after a day', async () => {
	provide('forge', recorder);
	const key = (snapshot: string) => outbox.keyOf({ kind: 'dispatch', snapshot });
	expect(key('7')).toBe('snapshot:7');
	expect(key('7')).not.toBe(key('8'));
	await outbox.send(ctx, await request('cleanup'));
	expect(await sql('SELECT 1 FROM forge_outbox WHERE sent_at IS NOT NULL')).toHaveLength(1);
	await sql("UPDATE forge_outbox SET sent_at=now()-interval '2 days'");
	await outbox.drainJob(ctx);
	expect(await sql('SELECT 1 FROM forge_outbox')).toHaveLength(0);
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
			: {
					token: `t${asked.length}`,
					expires_at: new Date(Date.now() + expiresIn).toISOString()
				};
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
