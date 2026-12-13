// I-133 Billing 1: products and the webhook as code. billing.sync runs in next, with the key next
// holds, when CI asks: Polar's products are made to match api/billing/products.ts, and the
// webhook is registered. The secret Polar returns stays in this database; no op returns it.
import type { Polar } from '@polar-sh/sdk/2026-10';
import * as z from 'zod';
import { PRODUCTS, WEBHOOK_EVENTS } from '../billing';
import { config } from '../config';
import { defineOp, OpError, type OpContext } from './registry';

type Wanted = (typeof PRODUCTS)[number];
type Existing = Awaited<ReturnType<Polar['products']['list']>>['items'][number];

const price = (w: Wanted) => ({
	amount_type: 'fixed' as const,
	price_amount: w.amount,
	price_currency: w.currency,
	tax_behavior: 'inclusive' as const
});

function matches(have: Existing, w: Wanted) {
	const current = have.prices.find((p) => !('is_archived' in p && p.is_archived)) as
		| Partial<ReturnType<typeof price>>
		| undefined;
	const wanted = price(w);
	return (
		!have.is_archived &&
		have.name === w.name &&
		have.description === w.description &&
		current?.price_amount === wanted.price_amount &&
		current.price_currency === wanted.price_currency &&
		current.tax_behavior === wanted.tax_behavior
	);
}

const keyOf = (p: Existing) => p.metadata?.maia_key as string | undefined;

/** Creates or updates one product; returns its Polar id and what was done. */
async function put(polar: Polar, have: Existing | undefined, w: Wanted) {
	const body = { name: w.name, description: w.description, prices: [price(w)] };
	if (have && matches(have, w)) return { id: have.id, did: null };
	if (have) {
		await polar.products.update(have.id, { ...body, is_archived: false });
		return { id: have.id, did: 'updated' as const };
	}
	const made = await polar.products.create({
		...body,
		recurring_interval: w.interval,
		metadata: { maia_key: w.key }
	});
	return { id: made.id, did: 'created' as const };
}

async function syncProducts(ctx: OpContext, polar: Polar) {
	const done = { created: 0, updated: 0, archived: 0 };
	const { organizationId } = config.polar;
	const { items } = await polar.products.list({
		...(organizationId ? { organization_id: organizationId } : {}),
		limit: 100
	});
	const kept: {
		key: string;
		polar_id: string;
		name: string;
		amount: number;
		currency: string;
		interval: string;
	}[] = [];
	for (const w of PRODUCTS) {
		const { id, did } = await put(
			polar,
			items.find((p) => keyOf(p) === w.key),
			w
		);
		if (did) done[did]++;
		kept.push({
			key: w.key,
			polar_id: id,
			name: w.name,
			amount: w.amount,
			currency: w.currency,
			interval: w.interval
		});
	}
	// I-244: every product's mirror row in one statement.
	await ctx.db.query(
		`INSERT INTO billing_product (key, polar_id, name, amount, currency, interval)
		 SELECT key, polar_id, name, amount, currency, interval FROM jsonb_to_recordset($1::jsonb)
		   AS u(key text, polar_id text, name text, amount int, currency text, interval text)
		 ON CONFLICT (key) DO UPDATE SET polar_id = EXCLUDED.polar_id, name = EXCLUDED.name,
		 amount = EXCLUDED.amount, currency = EXCLUDED.currency, interval = EXCLUDED.interval,
		 archived = false, updated_at = now()`,
		[JSON.stringify(kept)]
	);
	// Ours (they carry a key) but no longer in the file. Anything else is not touched.
	const wanted: string[] = PRODUCTS.map((w) => w.key);
	for (const p of items) {
		const key = keyOf(p);
		if (!key || wanted.includes(key) || p.is_archived) continue;
		await polar.products.update(p.id, { is_archived: true });
		done.archived++;
	}
	await ctx.db.query(
		'UPDATE billing_product SET archived = true, updated_at = now() WHERE NOT key = ANY($1)',
		[wanted]
	);
	return done;
}

/** Our one endpoint, for every event type; any other endpoint in the org is not ours and goes (I-150). */
async function syncWebhook(ctx: OpContext, polar: Polar) {
	const url = `${config.apiUrl}/webhooks/polar`;
	const events = [...WEBHOOK_EVENTS];
	const { organizationId } = config.polar;
	const { items } = await polar.webhooks.listWebhookEndpoints({
		...(organizationId ? { organization_id: organizationId } : {}),
		limit: 100
	});
	let hook = items.find((h) => h.url === url);
	let did: 'created' | 'updated' | 'unchanged' = 'unchanged';
	for (const other of items.filter((h) => h.url !== url)) {
		await polar.webhooks.deleteWebhookEndpoint(other.id);
		did = 'updated';
	}
	if (!hook) {
		hook = await polar.webhooks.createWebhookEndpoint({ url, format: 'raw', events });
		did = 'created';
	} else if (!hook.enabled || [...hook.events].sort().join() !== [...events].sort().join()) {
		await polar.webhooks.updateWebhookEndpoint(hook.id, { events, enabled: true });
		did = 'updated';
	}
	// Kept even when unchanged, so a reset database gets the secret back.
	await ctx.db.query(
		`INSERT INTO billing_webhook (url, polar_id, secret, events) VALUES ($1, $2, $3, $4)
		 ON CONFLICT (url) DO UPDATE SET polar_id = $2, secret = $3, events = $4, updated_at = now()`,
		[url, hook.id, hook.secret, JSON.stringify(events)]
	);
	return did;
}

/** For the webhook route (I-134): the secret to check a signature with, never to be shown. */
export async function webhookSecret(ctx: OpContext): Promise<string | null> {
	const [row] = await ctx.db.query<{ secret: string }>(
		'SELECT secret FROM billing_webhook WHERE url = $1',
		[`${config.apiUrl}/webhooks/polar`]
	);
	return row?.secret ?? null;
}

/** Products and our one webhook, made to match the files; counts only (I-267: the billing actor's sync). */
export async function sync(ctx: OpContext, polar: Polar) {
	const products = await syncProducts(ctx, polar);
	return { ...products, webhook: await syncWebhook(ctx, polar) };
}

export const billingOps = [
	defineOp({
		name: 'billing.sync',
		kind: 'mutation',
		description:
			"Make Polar's products match the products file and register our one webhook for every event type, removing any other. Counts only.",
		input: z.object({}),
		run: async (ctx) => {
			const polar = ctx.ports.polar;
			if (!polar) throw new OpError(400, 'billing_unavailable');
			return sync(ctx, polar);
		}
	})
];
