// G (I-267) Billing and brain upkeep run on actors. Their reconciles and upkeep are ticks the engine
// keeps on its one schedule (/jobs/actors); every write to Polar and every upkeep cycle is an effect
// through the one outbox (adapters polar and brain, each with its own budget and backoff). Polar's
// verified webhook events that need Polar again are messages to the billing actor. Their own Neon
// schedules, routes and the billing-sync workflow are gone; a deploy of a new commit makes the
// billing actor sync products and the webhook once.
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { createHmac } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import neon from '../neon';
import { useLocal } from '../test/helpers/local';

const SECRET = 'polar_whs_upkeep_secret';
const PRODUCT = 'prod_citizen_upkeep';
let app: any;
const { sql } = useLocal('upkeep-actors', { env: { MAIA_COMMIT: 'a'.repeat(40) } });
const states: Record<string, any> = {};
const failing = new Set<string>();
const asked: string[] = [];

const sub = (id: string) => ({
	id,
	status: 'active',
	product_id: PRODUCT,
	current_period_end: new Date(Date.now() + 20 * 86_400_000).toISOString(),
	cancel_at_period_end: false
});
const isCitizen = async (user: string) =>
	['active', 'trialing'].includes(
		(await sql('SELECT status FROM billing_citizen WHERE user_id = $1', [user]))[0]?.status
	);
// I-308: each pass stands for a schedule minute later; the job's interval guard is cleared first.
const pass = async () => {
	await sql('DELETE FROM job_slot');
	return (await app.request('/jobs/actors', { method: 'POST' })).json();
};
let n = 0;
async function post(event: object) {
	const body = JSON.stringify(event);
	const id = `msg_up_${++n}`;
	const ts = Math.floor(Date.now() / 1000);
	const sig = createHmac('sha256', Buffer.from(SECRET, 'utf8'))
		.update(`${id}.${ts}.${body}`)
		.digest('base64');
	return app.request('/webhooks/polar', {
		method: 'POST',
		headers: {
			'content-type': 'application/json',
			'webhook-id': id,
			'webhook-timestamp': String(ts),
			'webhook-signature': `v1,${sig}`
		},
		body
	});
}
const gen = (xs: any[]) =>
	async function* () {
		for (const x of xs) yield x;
	};

beforeAll(async () => {
	app = (await import('../api/index')).app;
	const hooks: any[] = [];
	const { setPolar } = await import('../api/billing/polar');
	setPolar({
		customers: {
			getStateExternal: async (u: string) => {
				asked.push(`state ${u}`);
				if (failing.has(u)) throw new Error('network down');
				return states[u] ?? { id: `cus_${u}`, external_id: u, active_subscriptions: [] };
			},
			iterList: async function* () {
				for (const s of Object.values(states)) yield { id: s.id, external_id: s.external_id };
			}
		},
		subscriptions: { iterList: gen([]) },
		orders: { iterList: gen([]) },
		benefitGrants: { iterList: gen([]) },
		products: {
			iterList: gen([]),
			list: async () => {
				asked.push('products');
				return { items: [] };
			},
			create: async () => ({ id: PRODUCT }),
			update: async () => ({})
		},
		webhooks: {
			listWebhookEndpoints: async () => ({ items: hooks }),
			createWebhookEndpoint: async (b: any) => {
				const h = { id: 'wh_up', enabled: true, secret: SECRET, ...b };
				hooks.push(h);
				return h;
			},
			updateWebhookEndpoint: async () => ({}),
			deleteWebhookEndpoint: async () => {}
		}
	} as never);
});
afterAll(async () => {
	(await import('../api/billing/polar')).setPolar(null as never);
});

test('billing and brain are actor kinds with a tick, writing through the polar and brain adapters', async () => {
	const { declarations } = await import('../api/actors');
	const kinds = Object.fromEntries(declarations().map((d) => [d.kind, d]));
	expect(kinds.billing?.effects).toEqual(['polar']);
	expect(kinds.brain?.effects).toEqual(['brain']);
	for (const k of ['billing', 'brain']) expect(Object.keys(kinds[k]!.messages)).toContain('tick');
	expect(Object.keys(kinds.billing!.messages)).toEqual(
		expect.arrayContaining(['tick', 'customer', 'order'])
	);
});

test('their own schedules, routes and the billing-sync workflow are gone', async () => {
	const paths = Object.values(neon.triggers ?? {}).map((t: any) => t.functionPath);
	expect(paths).not.toContain('/jobs/billing-reconcile');
	expect(paths).not.toContain('/jobs/brain-upkeep');
	expect(paths).toContain('/jobs/actors');
	expect(existsSync('.github/workflows/billing-sync.yml')).toBe(false);
	expect(readFileSync('api/routes/jobs.ts', 'utf8')).not.toMatch(/brain-upkeep|billing-reconcile/);
	for (const p of ['/jobs/brain-upkeep', '/jobs/billing-reconcile'])
		expect((await app.request(p, { method: 'POST' })).status).toBe(404);
});

test('a pass of the engine ticks both: one upkeep cycle and one sync per deployed commit', async () => {
	states['u-heal'] = {
		id: 'cus_u-heal',
		external_id: 'u-heal',
		active_subscriptions: [sub('s-h')]
	};
	const cycles = async () => (await sql('SELECT count(*)::int AS n FROM brain_cycle'))[0].n;
	// A pass keeps the next ticks after handling what was due: the first ticks come on the second.
	const scheduled = ['billing', 'brain', 'rule-evals', 'thumbnails'];
	expect((await pass()).ticks).toBe(scheduled.length);
	expect(
		await sql(
			"SELECT kind FROM actor_message WHERE type='tick' AND key='main' AND handled_at IS NULL ORDER BY kind"
		)
	).toEqual(scheduled.map((kind) => ({ kind })));
	expect(await cycles()).toBe(0);
	await pass();
	expect(await cycles()).toBe(1);
	// The deployed commit is synced: products and our webhook; the reconcile healed u-heal.
	expect(asked.filter((a) => a === 'products')).toHaveLength(1);
	expect((await sql('SELECT polar_id FROM billing_webhook'))[0]?.polar_id).toBe('wh_up');
	// Ticks are timers: a second pass at once runs neither again.
	await pass();
	expect(await cycles()).toBe(1);
	expect(asked.filter((a) => a === 'products')).toHaveLength(1);
	// A new deploy: the billing tick comes at once and syncs the new commit, once.
	process.env.MAIA_COMMIT = 'b'.repeat(40);
	await pass();
	await pass();
	expect(asked.filter((a) => a === 'products')).toHaveLength(2);
	expect(await isCitizen('u-heal')).toBe(true);
	const steps = await sql(
		`SELECT subject, data->>'type' AS type FROM trace WHERE kind = 'step' AND subject IN ('billing:main', 'brain:main')`
	);
	expect(steps.filter((s) => s.subject === 'brain:main' && s.type === 'tick').length).toBe(1);
	expect(steps.filter((s) => s.subject === 'billing:main' && s.type === 'tick').length).toBe(2);
});

test('a subscription event is a message: the actor asks Polar through the outbox, and a failed read takes nothing away', async () => {
	states['u-w'] = { id: 'cus_u-w', external_id: 'u-w', active_subscriptions: [sub('s-w')] };
	const r = await post({
		type: 'subscription.active',
		data: { id: 's-w', customer: { external_id: 'u-w' } }
	});
	expect(r.status).toBe(200);
	expect(await isCitizen('u-w')).toBe(true);
	const [step] = await sql(
		`SELECT data->>'type' AS type, data->'effects'->0->>'adapter' AS adapter FROM trace
		 WHERE kind = 'step' AND subject = 'billing:main' ORDER BY seq DESC LIMIT 1`
	);
	expect(step).toEqual({ type: 'customer', adapter: 'polar' });
	// Polar cannot be read: citizenship stays, the write waits in the outbox with backoff.
	failing.add('u-w');
	states['u-w'] = { id: 'cus_u-w', external_id: 'u-w', active_subscriptions: [] };
	expect(
		(
			await post({
				type: 'subscription.revoked',
				data: { id: 's-w', customer: { external_id: 'u-w' } }
			})
		).status
	).toBe(200);
	expect(await isCitizen('u-w')).toBe(true);
	const [row] = await sql(
		`SELECT adapter, attempts, not_before > now() AS waits FROM forge_outbox WHERE key = 'polar:customer:u-w' AND sent_at IS NULL`
	);
	expect(row).toEqual({ adapter: 'polar', attempts: 1, waits: true });
	// Polar answers again: the retry writes Polar's state.
	failing.delete('u-w');
	await sql(`UPDATE forge_outbox SET not_before = now() WHERE key = 'polar:customer:u-w'`);
	await pass();
	expect(await isCitizen('u-w')).toBe(false);
});
