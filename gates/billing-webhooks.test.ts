// G (I-134) Polar's webhooks keep citizenship in sync, and a reconcile heals what they missed.
// Against a fake Polar (no network): a webhook counts only with a valid Standard Webhooks
// signature on the raw body, made with the secret billing.sync stored, within five minutes; each
// webhook-id applies once; citizenship is recomputed from Polar's customer state (an active or
// trialing subscription to the citizen product; one cancelled at period end until that end;
// revoked or ended, none), never from the event's name; other events change nothing; the hourly
// reconcile (I-267: the billing actor's tick) writes every customer from Polar's state, and a
// failed read takes nothing away.
import { beforeAll, expect, test } from 'bun:test';
import { createHmac } from 'node:crypto';
import { citizenshipOf, verifyWebhook } from '../api/billing/polar-events';
import { useLocal } from '../test/helpers/local';

const SECRET = 'polar_whs_test_secret';
const PRODUCT = 'prod_citizen';
let app: any;
const { provide, sql } = useLocal('billing');
const states: Record<string, any> = {};
let failing = new Set<string>();

const sign = (secret: string, id: string, ts: number, body: string) =>
	`v1,${createHmac('sha256', Buffer.from(secret, 'utf8')).update(`${id}.${ts}.${body}`).digest('base64')}`;
const now = () => Math.floor(Date.now() / 1000);
let n = 0;
async function post(
	event: object,
	o: { secret?: string; ts?: number; id?: string; body?: string } = {}
) {
	const body = JSON.stringify(event);
	const id = o.id ?? `msg_${++n}`;
	const ts = o.ts ?? now();
	return app.request('/webhooks/polar', {
		method: 'POST',
		headers: {
			'content-type': 'application/json',
			'webhook-id': id,
			'webhook-timestamp': String(ts),
			'webhook-signature': sign(o.secret ?? SECRET, id, ts, body)
		},
		body: o.body ?? body
	});
}
const sub = (id: string, more: object = {}) => ({
	id,
	status: 'active',
	product_id: PRODUCT,
	current_period_end: new Date(Date.now() + 20 * 86_400_000).toISOString(),
	cancel_at_period_end: false,
	...more
});
const stateEvent = (user: string, subs: object[]) => ({
	type: 'customer.state_changed',
	data: { id: `cus_${user}`, external_id: user, active_subscriptions: subs }
});
const citizen = async (user: string) =>
	(await sql('SELECT status FROM billing_citizen WHERE user_id = $1', [user]))[0]?.status ?? null;
const isCitizen = async (user: string) => ['active', 'trialing'].includes(await citizen(user));

beforeAll(async () => {
	app = (await import('../api/index')).app;

	// The fake answers as the 2026-10 SDK does: snake_case, the external id positional.
	const empty = (u: string) => ({ id: `cus_${u}`, external_id: u, active_subscriptions: [] });
	provide('polar', {
		customers: {
			getStateExternal: async (externalId: string) => {
				if (failing.has(externalId)) throw new Error('network down');
				return states[externalId] ?? empty(externalId);
			},
			iterList: async function* () {
				for (const s of Object.values(states)) yield { id: s.id, external_id: s.external_id };
			}
		}
	} as never);
	await sql(
		`INSERT INTO billing_product (key, polar_id, name, amount, currency, interval, archived, updated_at)
		 VALUES ('maia-citizen', $1, 'Maia Citizen', 3000, 'eur', 'month', false, now())`,
		[PRODUCT]
	);
	await sql(
		`INSERT INTO billing_webhook (url, polar_id, secret, events, updated_at)
		 VALUES ('http://localhost:0/webhooks/polar', 'wh_1', $1, '[]', now())`,
		[SECRET]
	);
});

test('the signature law: raw body, the stored secret, five minutes', () => {
	const body = '{"type":"x"}';
	const ts = now();
	const h = (sig: string, t = ts) => ({ id: 'm1', timestamp: String(t), signature: sig });
	expect(verifyWebhook(SECRET, h(sign(SECRET, 'm1', ts, body)), body, ts)).toBe(true);
	// Several signatures may be sent (rotation): any valid one counts.
	expect(verifyWebhook(SECRET, h(`v1,AAAA ${sign(SECRET, 'm1', ts, body)}`), body, ts)).toBe(true);
	expect(verifyWebhook(SECRET, h(sign('other', 'm1', ts, body)), body, ts)).toBe(false);
	expect(verifyWebhook(SECRET, h(sign(SECRET, 'm1', ts, body)), `${body} `, ts)).toBe(false);
	expect(verifyWebhook(SECRET, h(sign(SECRET, 'm1', ts - 400, body), ts - 400), body, ts)).toBe(
		false
	);
	expect(verifyWebhook('', h(sign('', 'm1', ts, body)), body, ts)).toBe(false);
});

test('the citizenship law: active or trialing to the citizen product, until the period ends', () => {
	const at = new Date();
	const st = (subs: object[]) => ({
		id: 'c',
		external_id: 'u',
		active_subscriptions: subs as never
	});
	expect(citizenshipOf(st([sub('s1')]), PRODUCT, at).citizen).toBe(true);
	expect(citizenshipOf(st([sub('s1', { status: 'trialing' })]), PRODUCT, at).citizen).toBe(true);
	expect(citizenshipOf(st([sub('s1', { cancel_at_period_end: true })]), PRODUCT, at)).toMatchObject(
		{
			citizen: true,
			cancel_at_period_end: true
		}
	);
	const ended = new Date(Date.now() - 86_400_000).toISOString();
	expect(citizenshipOf(st([sub('s1', { current_period_end: ended })]), PRODUCT, at).citizen).toBe(
		false
	);
	expect(citizenshipOf(st([sub('s1', { product_id: 'prod_other' })]), PRODUCT, at).citizen).toBe(
		false
	);
	expect(citizenshipOf(st([sub('s1', { status: 'past_due' })]), PRODUCT, at).citizen).toBe(false);
	expect(citizenshipOf(st([]), PRODUCT, at).citizen).toBe(false);
});

test('a bad signature, a changed body or a stale timestamp is refused and writes nothing', async () => {
	const e = stateEvent('u-bad', [sub('s-bad')]);
	expect((await post(e, { secret: 'wrong' })).status).toBe(401);
	expect((await post(e, { body: JSON.stringify(stateEvent('u-bad', [])) })).status).toBe(401);
	expect((await post(e, { ts: now() - 3600 })).status).toBe(401);
	expect(await citizen('u-bad')).toBeNull();
	expect(
		(await sql(`SELECT count(*)::int AS n FROM billing_event WHERE user_id = 'u-bad'`))[0].n
	).toBe(0);
});

test('customer.state_changed grants citizenship, once per webhook-id', async () => {
	const e = stateEvent('u-1', [sub('s-1')]);
	const first = await post(e, { id: 'msg_dup' });
	expect(first.status).toBe(200);
	expect(await isCitizen('u-1')).toBe(true);
	// The same delivery again (Polar retries) changes nothing and says so.
	const again = await (await post(stateEvent('u-1', []), { id: 'msg_dup' })).json();
	expect(again).toMatchObject({ duplicate: true });
	expect(await isCitizen('u-1')).toBe(true);
});

test('cancelled at period end keeps citizenship until the end; revoked removes it', async () => {
	await post(stateEvent('u-2', [sub('s-2', { cancel_at_period_end: true })]));
	expect(await isCitizen('u-2')).toBe(true);
	const [row] = await sql('SELECT cancel_at_period_end FROM billing_citizen WHERE user_id = $1', [
		'u-2'
	]);
	expect(row.cancel_at_period_end).toBe(true);
	// A subscription event makes us ask Polar; Polar now holds no active subscription.
	states['u-2'] = { id: 'cus_u-2', external_id: 'u-2', active_subscriptions: [] };
	await post({
		type: 'subscription.revoked',
		data: { id: 's-2', customer: { external_id: 'u-2' } }
	});
	expect(await isCitizen('u-2')).toBe(false);
});

test('the event name never decides: an "active" event for a customer Polar holds nothing for grants nothing', async () => {
	states['u-3'] = { id: 'cus_u-3', external_id: 'u-3', active_subscriptions: [] };
	await post({
		type: 'subscription.active',
		data: { id: 's-3', customer: { external_id: 'u-3' } }
	});
	expect(await isCitizen('u-3')).toBe(false);
	// Another product's subscription is no citizenship either.
	await post(stateEvent('u-3', [sub('s-x', { product_id: 'prod_other' })]));
	expect(await isCitizen('u-3')).toBe(false);
	// Events that cannot change citizenship are acknowledged and change nothing.
	const r = await post({ type: 'order.created', data: { id: 'o1' } });
	expect(r.status).toBe(200);
	expect(await r.json()).toEqual({ applied: false });
});

test('the hourly reconcile heals missed events, and a failed read takes nothing away', async () => {
	// Missed: Polar holds u-4 as a citizen, we never heard; u-5 we think a citizen, Polar ended it.
	states['u-4'] = { id: 'cus_u-4', external_id: 'u-4', active_subscriptions: [sub('s-4')] };
	await post(stateEvent('u-5', [sub('s-5')]));
	states['u-5'] = { id: 'cus_u-5', external_id: 'u-5', active_subscriptions: [] };
	// u-1 cannot be read right now: it stays as it was.
	failing = new Set(['u-1']);
	// The engine's pass keeps the billing actor's tick; the next pass handles it.
	// I-308: each pass stands for a schedule minute later; the job's interval guard is cleared first.
	const pass = async () => {
		await sql('DELETE FROM job_slot');
		return app.request('/jobs/actors', { method: 'POST' });
	};
	await pass();
	await pass();
	expect(await isCitizen('u-4')).toBe(true);
	expect(await isCitizen('u-5')).toBe(false);
	expect(await isCitizen('u-1')).toBe(true);
	// Once an hour: the next tick waits, so a pass at once reconciles nothing again.
	await pass();
	const sent = await sql(
		`SELECT count(*)::int AS n FROM forge_outbox WHERE key = 'polar:reconcile' AND sent_at IS NOT NULL`
	);
	expect(sent[0].n).toBe(1);
	failing = new Set();
});
