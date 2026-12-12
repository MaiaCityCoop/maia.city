import { sampleRuntime } from '../test/helpers/deploy-host';
// G (I-150) Billing 5: our database mirrors every Polar event and state, and the frontend reads
// from us. Against a fake Polar (no network): every webhook type Polar 2026-10 can send is
// registered by billing.sync and stored raw, once per webhook-id; customers, subscriptions,
// orders (with their invoice status), products and benefit grants are applied to mirror tables;
// a replayed or older event changes nothing; no billing read op touches Polar; the reconcile,
// re-reading Polar's lists, writes the same mirror as the webhooks did; billing.sync removes
// webhooks it does not own and backfills the mirror; next's sandbox org is the one Samuel chose.
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { useNetwork } from '../api/services/transport';
import { createHmac } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { ada } from '../test/helpers/brain';
import { claims } from '../test/helpers/fixtures';
import { useLocal } from '../test/helpers/local';

const SECRET = 'polar_whs_mirror';
const ORG = '838af8c7-f755-41e6-88e1-4a51d55c5293';
const LIVE_ORG = 'e1f13412-d5df-477a-8935-6c0abfaf46fb';
let app: any;
let setPolar: (p: unknown) => void;
const local = useLocal('billing-mirror', { as: ada });
const { sql } = local;
const runOp = (name: string, input: object, user: object) => local.run(name, input, user as never);
const runCiOp = (name: string, input: object, ci: object) => local.ci(name, input, ci as never);

/** Every event type Polar's 2026-10 API can send to a webhook endpoint. */
const ALL_TYPES = [
	'checkout.created',
	'checkout.updated',
	'checkout.expired',
	'customer.created',
	'customer.updated',
	'customer.deleted',
	'customer.state_changed',
	'customer_seat.assigned',
	'customer_seat.claimed',
	'customer_seat.revoked',
	'member.created',
	'member.updated',
	'member.deleted',
	'order.created',
	'order.updated',
	'order.paid',
	'order.refunded',
	'subscription.created',
	'subscription.updated',
	'subscription.active',
	'subscription.canceled',
	'subscription.uncanceled',
	'subscription.cycled',
	'subscription.revoked',
	'subscription.past_due',
	'subscription.paused',
	'subscription.resumed',
	'subscription.migrated',
	'refund.created',
	'refund.updated',
	'dispute.created',
	'dispute.updated',
	'product.created',
	'product.updated',
	'discount.created',
	'discount.updated',
	'discount.deleted',
	'benefit.created',
	'benefit.updated',
	'benefit_grant.created',
	'benefit_grant.cycled',
	'benefit_grant.updated',
	'benefit_grant.revoked',
	'organization.updated'
];

const T0 = '2026-12-08T10:00:00Z';
const T1 = '2026-12-08T11:00:00Z';
const customer = (u: string, at = T0) => ({
	id: `cus_${u}`,
	created_at: T0,
	modified_at: at,
	external_id: u,
	email: `${u}@example.org`,
	name: u.toUpperCase(),
	deleted_at: null
});
const subscription = (u: string, more: object = {}) => ({
	id: `sub_${u}`,
	created_at: T0,
	modified_at: T0,
	status: 'active',
	amount: 3000,
	currency: 'eur',
	recurring_interval: 'month',
	current_period_start: T0,
	current_period_end: '2027-01-08T10:00:00Z',
	cancel_at_period_end: false,
	canceled_at: null,
	ended_at: null,
	customer_id: `cus_${u}`,
	product_id: 'prod_citizen',
	customer: customer(u),
	...more
});
const order = (u: string, n: number, more: object = {}) => ({
	id: `ord_${u}_${n}`,
	created_at: `2026-12-0${n}T10:00:00Z`,
	modified_at: `2026-12-0${n}T10:00:00Z`,
	status: 'paid',
	paid: true,
	total_amount: 3000,
	refunded_amount: 0,
	currency: 'eur',
	billing_reason: 'subscription_create',
	invoice_number: `INV-${n}`,
	is_invoice_generated: false,
	customer_id: `cus_${u}`,
	product_id: 'prod_citizen',
	subscription_id: `sub_${u}`,
	description: 'Maia Citizen',
	product: { id: 'prod_citizen', name: 'Maia Citizen' },
	customer: customer(u),
	...more
});
const product = (more: object = {}) => ({
	id: 'prod_citizen',
	created_at: T0,
	modified_at: T0,
	name: 'Maia Citizen',
	description: 'Citizenship of Maia City, billed monthly.',
	is_archived: false,
	is_recurring: true,
	recurring_interval: 'month',
	metadata: { maia_key: 'maia-citizen' },
	prices: [
		{
			id: 'price_1',
			amount_type: 'fixed',
			price_amount: 3000,
			price_currency: 'eur',
			tax_behavior: 'inclusive'
		}
	],
	...more
});
const grant = (u: string, more: object = {}) => ({
	id: `grant_${u}`,
	created_at: T0,
	modified_at: T0,
	is_granted: true,
	granted_at: T0,
	is_revoked: false,
	revoked_at: null,
	customer_id: `cus_${u}`,
	benefit_id: 'ben_1',
	subscription_id: `sub_${u}`,
	order_id: null,
	customer: customer(u),
	...more
});

/** A plausible payload for every type: the entity for the five mirrored ones, a stub otherwise. */
function payload(type: string) {
	const [kind] = type.split('.');
	if (type === 'customer.state_changed')
		return { ...customer('u-st'), active_subscriptions: [], granted_benefits: [] };
	if (type === 'customer.deleted') return customer('u-del');
	if (kind === 'customer') return customer('u-a');
	if (kind === 'subscription') return subscription('u-a');
	if (kind === 'order') return order('u-a', 1);
	if (kind === 'product') return product();
	if (kind === 'benefit_grant') return grant('u-a');
	return { id: `${kind}_1`, created_at: T0, modified_at: T0 };
}

const sign = (id: string, ts: number, body: string) =>
	`v1,${createHmac('sha256', Buffer.from(SECRET, 'utf8')).update(`${id}.${ts}.${body}`).digest('base64')}`;
let n = 0;
async function post(type: string, data: object, id = `msg_${++n}`) {
	const body = JSON.stringify({ type, timestamp: new Date().toISOString(), data });
	const ts = Math.floor(Date.now() / 1000);
	const r = await app.request('/webhooks/polar', {
		method: 'POST',
		headers: {
			'content-type': 'application/json',
			'webhook-id': id,
			'webhook-timestamp': String(ts),
			'webhook-signature': sign(id, ts, body)
		},
		body
	});
	expect(r.status).toBe(200);
	return r.json();
}

const TABLES = [
	['billing_customer', 'polar_id'],
	['billing_subscription', 'polar_id'],
	['billing_order', 'polar_id'],
	['billing_benefit_grant', 'polar_id'],
	['billing_product', 'key']
] as const;
/** The mirror as rows, without the time we wrote them. */
async function mirror() {
	const out: Record<string, unknown[]> = {};
	for (const [t, k] of TABLES)
		out[t] = (await sql(`SELECT * FROM ${t} ORDER BY ${k}`)).map(({ updated_at: _, ...r }) => r);
	return out;
}

const tom = {
	...ada,
	id: 'u-tom',
	name: 'Tom',
	role: 'traveler',
	liveRole: 'traveler',
	agent: false
};
const billingRun = claims.main('a'.repeat(40), { runId: '1', runner: 'billing' });

beforeAll(async () => {
	app = (await import('../api/index')).app;
	setPolar = (await import('../api/billing/polar')).setPolar as never;
	await sql(
		`INSERT INTO billing_webhook (url, polar_id, secret, events, updated_at)
		 VALUES ('http://localhost:0/webhooks/polar', 'wh_1', $1, '[]', now())`,
		[SECRET]
	);
});
afterAll(async () => {
	setPolar(null);
});

test('every 2026-10 event type is registered and stored raw, once per webhook-id', async () => {
	const { WEBHOOK_EVENTS } = await import('../api/billing/products');
	expect([...WEBHOOK_EVENTS].sort() as string[]).toEqual([...ALL_TYPES].sort());
	for (const type of ALL_TYPES) await post(type, payload(type), `all_${type}`);
	const rows = await sql(
		`SELECT webhook_id, type, payload FROM billing_event WHERE webhook_id LIKE 'all_%'`
	);
	expect(rows.map((r) => r.type).sort()).toEqual([...ALL_TYPES].sort());
	for (const r of rows) expect(r.payload.data).toEqual(payload(r.type));
	// Polar retries a delivery it is not sure of: the same webhook-id stores and applies nothing.
	const again = await post(
		'order.updated',
		order('u-a', 1, { status: 'refunded' }),
		'all_order.updated'
	);
	expect(again).toMatchObject({ duplicate: true });
	expect(
		(await sql(`SELECT status FROM billing_order WHERE polar_id = 'ord_u-a_1'`))[0].status
	).toBe('paid');
});

test('customers, subscriptions, orders with invoice status, products and grants are mirrored', async () => {
	await post('order.updated', order('u-a', 1, { is_invoice_generated: true, modified_at: T1 }));
	const m = await mirror();
	expect(m.billing_customer).toContainEqual(
		expect.objectContaining({
			polar_id: 'cus_u-a',
			external_id: 'u-a',
			email: 'u-a@example.org',
			deleted: false
		})
	);
	expect(m.billing_subscription).toContainEqual(
		expect.objectContaining({
			polar_id: 'sub_u-a',
			polar_customer_id: 'cus_u-a',
			user_id: 'u-a',
			product_id: 'prod_citizen',
			status: 'active',
			cancel_at_period_end: false
		})
	);
	expect(m.billing_order).toContainEqual(
		expect.objectContaining({
			polar_id: 'ord_u-a_1',
			user_id: 'u-a',
			status: 'paid',
			total_amount: 3000,
			currency: 'eur',
			product_name: 'Maia Citizen',
			invoice_number: 'INV-1',
			is_invoice_generated: true
		})
	);
	expect(m.billing_product).toContainEqual(
		expect.objectContaining({
			key: 'maia-citizen',
			polar_id: 'prod_citizen',
			name: 'Maia Citizen',
			archived: false
		})
	);
	expect(m.billing_benefit_grant).toContainEqual(
		expect.objectContaining({
			polar_id: 'grant_u-a',
			user_id: 'u-a',
			benefit_id: 'ben_1',
			is_granted: true
		})
	);
	// customer.deleted marks the customer, it does not forget it.
	await post('customer.deleted', customer('u-gone', T1));
	expect(
		(await sql(`SELECT deleted FROM billing_customer WHERE polar_id = 'cus_u-gone'`))[0].deleted
	).toBe(true);
});

test('an older event arriving late changes nothing', async () => {
	await post(
		'subscription.canceled',
		subscription('u-b', { modified_at: T1, cancel_at_period_end: true })
	);
	await post(
		'subscription.updated',
		subscription('u-b', { modified_at: T0, cancel_at_period_end: false })
	);
	const [s] = await sql(
		`SELECT cancel_at_period_end FROM billing_subscription WHERE polar_id = 'sub_u-b'`
	);
	expect(s.cancel_at_period_end).toBe(true);
});

test('no billing read touches Polar: every query op reads our database', async () => {
	const touched: string[] = [];
	const spy: any = new Proxy({}, { get: (_, k) => (touched.push(String(k)), spy) });
	await sql(
		`INSERT INTO billing_citizen (user_id, status) VALUES ('u-tom', 'active') ON CONFLICT DO NOTHING`
	);
	await post('order.paid', order('u-tom', 2, { is_invoice_generated: true }));
	await post('order.paid', order('u-tom', 3));
	await post('order.paid', order('u-eve', 4));
	setPolar(spy);
	const { ops } = await import('../api/ops');
	const reads = ops.filter(
		(o: any) => o.kind === 'query' && /^(billing|game)\./.test(o.name) && o.role !== 'ci'
	);
	expect(reads.map((o: any) => o.name)).toContain('billing.orders');
	for (const o of reads) await runOp(o.name, {}, tom);
	expect(touched).toEqual([]);
	const { orders } = await runOp('billing.orders', {}, tom);
	expect(orders.map((o: any) => [o.id, o.invoice])).toEqual([
		['ord_u-tom_3', false],
		['ord_u-tom_2', false]
	]);
	expect(orders[0]).toMatchObject({
		product: 'Maia Citizen',
		amount: 3000,
		currency: 'eur',
		status: 'paid'
	});
	setPolar(null);
	// Without Polar at all, the reads still answer from the mirror.
	expect((await runOp('billing.orders', {}, tom)).orders).toHaveLength(2);
	expect(readFileSync('api/ops/billing-self.ts', 'utf8')).not.toMatch(/orders\.list\(/);
});

test('an invoice is generated, fetched once into our store, and served only from us', async () => {
	const PDF = Buffer.from('%PDF-1.4 maia invoice');
	const LINK = 'https://files.polar.example/invoices/ord_u-inv_8.pdf';
	// Polar's link answered by a network the test injects: egress refuses data: URLs (I-398).
	const downloads: string[] = [];
	useNetwork(async (url) => {
		downloads.push(url.href);
		return new Response(PDF, { headers: { 'content-type': 'application/pdf' } });
	});
	const asked: string[] = [];
	const invoicing = {
		orders: {
			generateInvoice: async (id: string) => void asked.push(`generate ${id}`),
			invoice: async (id: string) => (asked.push(`invoice ${id}`), { url: LINK }),
			iterList: async function* () {
				yield order('u-inv', 8, { is_invoice_generated: true, modified_at: T1 });
			}
		}
	};
	setPolar(invoicing);
	await post('order.paid', order('u-inv', 8));
	expect(asked).toEqual(['generate ord_u-inv_8']);
	await post('order.updated', order('u-inv', 8, { is_invoice_generated: true, modified_at: T1 }));
	await post('order.updated', order('u-inv', 8, { is_invoice_generated: true, modified_at: T1 }));
	expect(asked).toEqual(['generate ord_u-inv_8', 'invoice ord_u-inv_8']);
	const { blake3 } = await import('@noble/hashes/blake3.js');
	const hash = Buffer.from(blake3(PDF)).toString('hex');
	const [row] = await sql(`SELECT invoice_blob FROM billing_order WHERE polar_id = 'ord_u-inv_8'`);
	expect(row.invoice_blob).toBe(hash);
	// Downloads come from our storage; Polar is not asked.
	const touched: string[] = [];
	const spy: any = new Proxy({}, { get: (_, k) => (touched.push(String(k)), spy) });
	setPolar(spy);
	const inv = { ...tom, id: 'u-inv', name: 'Inv' };
	const { url } = await runOp('billing.invoice', { order: 'ord_u-inv_8' }, inv);
	expect(decodeURIComponent(url)).toContain(`blobs/${hash}`);
	expect((await runOp('billing.orders', {}, inv)).orders[0].invoice).toBe(true);
	await expect(runOp('billing.invoice', { order: 'ord_u-inv_8' }, tom)).rejects.toThrow(
		/not_found/
	);
	// An admin may fetch anyone's invoice, from our storage too.
	expect(
		decodeURIComponent((await runOp('billing.invoice', { order: 'ord_u-inv_8' }, ada)).url)
	).toContain(`blobs/${hash}`);
	await expect(runOp('billing.invoice', { order: 'ord_u-tom_3' }, tom)).rejects.toThrow(
		/invoice_pending/
	);
	expect(touched).toEqual([]);
	// A lost link is healed by the reconcile, never by a fetch on read.
	await sql(`UPDATE billing_order SET invoice_blob = NULL WHERE polar_id = 'ord_u-inv_8'`);
	setPolar(invoicing);
	const r = await runOp('billing.reconcile', {}, ada);
	expect(r.invoices.failed).toBe(0);
	const [healed] = await sql(
		`SELECT invoice_blob FROM billing_order WHERE polar_id = 'ord_u-inv_8'`
	);
	expect(healed.invoice_blob).toBe(hash);
	expect(downloads.length).toBeGreaterThan(0);
	expect(downloads.every((u) => u === LINK)).toBe(true);
	useNetwork(null);
	setPolar(null);
});

/** A Polar holding exactly what the webhooks told us, listable as the reconcile reads it. */
function polarHolding(entities: Record<string, any[]>, hooks: any[] = []) {
	const gen = (xs: any[]) =>
		async function* () {
			for (const x of xs) yield x;
		};
	const state = { hooks, deleted: [] as string[] };
	return {
		state,
		customers: {
			iterList: gen(entities.customers ?? []),
			getStateExternal: async (u: string) => ({
				id: `cus_${u}`,
				external_id: u,
				active_subscriptions: []
			})
		},
		subscriptions: { iterList: gen(entities.subscriptions ?? []) },
		orders: { iterList: gen(entities.orders ?? []) },
		benefitGrants: { iterList: gen(entities.grants ?? []) },
		products: {
			iterList: gen(entities.products ?? []),
			list: async () => ({ items: entities.products ?? [] }),
			create: async () => {
				throw new Error('unexpected create');
			},
			update: async () => {
				throw new Error('unexpected update');
			}
		},
		webhooks: {
			listWebhookEndpoints: async () => ({ items: state.hooks }),
			createWebhookEndpoint: async (b: any) => {
				const h = { id: 'wh_ours', enabled: true, secret: SECRET, ...b };
				state.hooks.push(h);
				return h;
			},
			updateWebhookEndpoint: async (id: string, b: any) =>
				Object.assign(
					state.hooks.find((h) => h.id === id),
					b
				),
			deleteWebhookEndpoint: async (id: string) => {
				state.deleted.push(id);
				state.hooks = state.hooks.filter((h) => h.id !== id);
			}
		}
	};
}

test('the reconcile, re-reading Polar, writes the same mirror the webhooks did', async () => {
	const fixtures = {
		customers: [customer('u-r1'), customer('u-r2', T1)],
		subscriptions: [
			subscription('u-r1'),
			subscription('u-r2', { status: 'canceled', ended_at: T1 })
		],
		orders: [
			order('u-r1', 5, { is_invoice_generated: true }),
			order('u-r2', 6, { status: 'refunded', refunded_amount: 3000 })
		],
		grants: [grant('u-r1'), grant('u-r2', { is_granted: false, is_revoked: true, revoked_at: T1 })],
		products: [product()]
	};
	for (const c of fixtures.customers) await post('customer.updated', c);
	for (const s of fixtures.subscriptions) await post('subscription.updated', s);
	for (const o of fixtures.orders) await post('order.updated', o);
	for (const g of fixtures.grants) await post('benefit_grant.updated', g);
	for (const p of fixtures.products) await post('product.updated', p);
	const fromWebhooks = await mirror();
	// The reconcile's own customers (u-r1, u-r2), and our product.
	const keep = (rows: any[]) => rows.filter((r) => r.key || /"u-r\d"/.test(JSON.stringify(r)));
	for (const [t] of TABLES) await sql(`DELETE FROM ${t}`);
	setPolar(polarHolding(fixtures));
	await runOp('billing.reconcile', {}, ada);
	const healed = await mirror();
	for (const [t] of TABLES) expect(keep(healed[t])).toEqual(keep(fromWebhooks[t]));
	setPolar(null);
});

test('billing.sync owns one webhook for every event and removes the rest; billing.backfill fills the mirror', async () => {
	const fixtures = {
		customers: [customer('u-s1')],
		orders: [order('u-s1', 7)],
		products: [product()]
	};
	const foreign = {
		id: 'wh_old',
		url: 'https://elsewhere.example/hook',
		enabled: true,
		events: ['order.paid']
	};
	const polar = polarHolding(fixtures, [foreign]);
	setPolar(polar);
	expect(await runCiOp('billing.sync', {}, billingRun)).toMatchObject({ webhook: 'created' });
	expect(polar.state.deleted).toEqual(['wh_old']);
	expect(polar.state.hooks).toHaveLength(1);
	expect([...polar.state.hooks[0].events].sort()).toEqual([...ALL_TYPES].sort());
	// A second sync changes nothing in Polar.
	expect(await runCiOp('billing.sync', {}, billingRun)).toMatchObject({ webhook: 'unchanged' });
	expect(polar.state.deleted).toEqual(['wh_old']);
	const r = await runCiOp('billing.backfill', {}, billingRun);
	expect(r.mirrored).toMatchObject({ customers: 1, orders: 1, products: 1, failed: [] });
	expect((await sql(`SELECT 1 FROM billing_order WHERE polar_id = 'ord_u-s1_7'`)).length).toBe(1);
	// Only the billing workflow may ask for it.
	await expect(runCiOp('billing.backfill', {}, { ...billingRun, runner: 'ci' })).rejects.toThrow(
		'forbidden'
	);
	setPolar(null);
});

test('each environment syncs its own Polar org: next the sandbox, live production', async () => {
	expect(sampleRuntime('live').POLAR_ORGANIZATION_ID).toBe(LIVE_ORG);
	expect(sampleRuntime('next').POLAR_ORGANIZATION_ID).toBe(ORG);
	// I-267: each environment syncs itself with the key it holds: its billing actor's first tick
	// after a deploy syncs products and the webhook and backfills the mirror, once per commit.
	expect(existsSync('.github/workflows/billing-sync.yml')).toBe(false);
	const { billingActor } = await import('../api/ops/billing-actor');
	const tick = (synced: string | null, commit: string) =>
		(billingActor.handle(
			{ kind: 'billing', key: 'main', state: 'running', data: { synced } },
			{ type: 'tick', payload: { commit }, attempt: 1, seq: 1 }
		) ?? {}) as any;
	expect(tick(null, 'c1').effects.map((e: any) => e.write.op)).toEqual(['sync', 'reconcile']);
	expect(tick(null, 'c1').data).toEqual({ synced: 'c1' });
	expect(tick('c1', 'c1').effects.map((e: any) => e.write.op)).toEqual(['reconcile']);
});
