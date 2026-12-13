// I-134 Billing 2: Polar's webhooks keep citizenship in sync, and a reconcile heals what they
// missed. Citizenship is always recomputed from Polar's customer state, never from an event's
// verb: an event only says which customer to look at again. Contract: billing-contract.md (I-133).
// I-159: whether that payment is citizenship is decided by api/ops/citizen.ts (the onboarding).
// I-150: every event is also kept raw in billing_event and mirrored (billing-mirror.ts), and the
// reconcile re-reads Polar's lists so the mirror heals as citizenship does.
// I-267: what needs Polar again after a webhook (a customer's state, an order's invoice) is a
// message to the billing actor, whose effects go through the outbox's polar adapter; the reconcile
// is that actor's hourly tick.
import { RELEVANT, type CustomerState } from '../billing';
import type { Inbound } from '../inbound';
import { sync } from './billing';
import { backfill, keepInvoices, mirrorEvent } from './billing-mirror';
import { writeCitizen } from './citizen';
import { tx, type Q } from './brain-store';
import { defineOp, OpError, type OpContext } from './registry';
import { run as runActors, send } from './actors';
import * as z from 'zod';

/** The fields citizenship needs, from Polar's customer state (SDK and webhook alike, snake_case). */
const polarState = z.object({
	id: z.string(),
	external_id: z.string().nullish(),
	active_subscriptions: z
		.array(
			z.object({
				id: z.string(),
				status: z.string(),
				product_id: z.string(),
				current_period_end: z.string().nullish(),
				cancel_at_period_end: z.boolean().optional()
			})
		)
		.optional()
});
type PolarState = z.infer<typeof polarState>;

export const toState = (s: PolarState): CustomerState => ({
	id: s.id,
	external_id: s.external_id ?? null,
	active_subscriptions: (s.active_subscriptions ?? []).map((a) => ({
		id: a.id,
		status: a.status,
		product_id: a.product_id,
		current_period_end: a.current_period_end ?? null,
		cancel_at_period_end: a.cancel_at_period_end ?? false
	}))
});

/** The customer's state now: Polar is asked, so a late or out-of-order event cannot mislead. */
export async function stateOf(ctx: OpContext, externalId: string): Promise<CustomerState | null> {
	const polar = ctx.ports.polar;
	if (!polar) return null;
	try {
		return toState((await polar.customers.getStateExternal(externalId)) as PolarState);
	} catch (e) {
		// A customer this organisation does not know holds nothing (I-150: a new sandbox org).
		if ((e as { statusCode?: number }).statusCode !== 404) throw e;
		return { id: '', external_id: externalId, active_subscriptions: [] };
	}
}

/** I-244: a webhook's body, checked before it is read; data is kept whole for the mirror. */
const eventSchema = z.object({
	type: z.string().optional(),
	data: z.record(z.string(), z.unknown()).optional()
});
type Event = z.infer<typeof eventSchema>;

/** Which user an event is about: the state's external_id, or the subscription's customer's. */
const userOf = (e: Event) => {
	const d = e.data ?? {};
	if (e.type === 'customer.state_changed') return (d.external_id as string | null) ?? null;
	return ((d.customer as { external_id?: string | null } | undefined)?.external_id ?? null) as
		| string
		| null;
};

/**
 * One webhook, already verified and claimed once by the route (I-308, api/inbound.ts): kept raw
 * and mirrored (I-150). For citizenship, customer.state_changed carries the state
 * itself; a subscription event makes the billing actor ask Polar for the customer's state, and an
 * order event makes it keep the order's invoice (I-267: messages, their Polar calls effects through
 * the outbox, handled at once as far as Polar answers). Every other event leaves citizenship as it is.
 */
export async function handleWebhook(ctx: OpContext, inbound: Inbound, now = new Date()) {
	const raw = inbound.body;
	const parsed = eventSchema.safeParse(JSON.parse(raw));
	if (!parsed.success) return { status: 400 as const, body: { error: 'bad_payload' } };
	const event = parsed.data;
	const type = event.type ?? 'unknown';
	const relevant = RELEVANT.test(type);
	const user = userOf(event);
	// A state_changed event carries the state itself; one that does not parse is asked of Polar.
	const carried = type === 'customer.state_changed' ? polarState.safeParse(event.data) : null;
	const state = relevant && carried?.success ? toState(carried.data) : null;
	const body = await tx(ctx, async (q) => {
		await q(
			`INSERT INTO billing_event (webhook_id, type, user_id, payload) VALUES ($1, $2, $3, $4)
			 ON CONFLICT DO NOTHING`,
			[inbound.id, type, user, raw]
		);
		await mirrorEvent(q, type, event.data);
		if (!relevant) return { applied: false };
		const citizen = state ? await writeCitizen(q, state, now) : null;
		return { applied: state !== null, citizen };
	});
	if (!ctx.ports.polar) return { status: 200 as const, body };
	const order = event.data?.id;
	const asks = [
		...(relevant && !state && user ? [{ type: 'customer', payload: { user } }] : []),
		...(type.startsWith('order.') && typeof order === 'string'
			? [{ type: 'order', payload: { order } }]
			: [])
	];
	for (const m of asks) await send(ctx, { kind: 'billing', key: 'main', ...m });
	if (asks.length)
		await runActors(ctx, { budgetMs: 10_000, only: { kind: 'billing', key: 'main' } });
	return { status: 200 as const, body };
}

/** I-267: the billing actor's customer effect. A read that fails throws: the outbox tries again. */
export async function writeCustomer(ctx: OpContext, user: string, now = new Date()) {
	const state = await stateOf(ctx, user);
	if (!state) throw new Error('no_polar');
	return tx(ctx, (q) => writeCitizen(q, state, now));
}

/**
 * Heals missed events: Polar's lists are read again into the mirror (I-150), then every customer
 * Polar knows, and every user we hold a row for, is read again and written from Polar's state.
 * Without Polar (live, CI) it does nothing.
 */
export async function reconcile(ctx: OpContext, now = new Date()) {
	const polar = ctx.ports.polar;
	if (!polar) return { checked: 0, citizens: 0, skipped: 'no_polar' };
	const q: Q = (sql, p) => ctx.db.query(sql, p) as never;
	const mirrored = await backfill(q, polar);
	const invoices = await keepInvoices(ctx, polar);
	const users = new Set(
		(
			await ctx.db.query<{ user_id: string }>(
				`SELECT user_id FROM billing_citizen
				 UNION SELECT external_id FROM billing_customer WHERE external_id IS NOT NULL`
			)
		).map((r) => r.user_id)
	);
	let citizens = 0;
	let failed = 0;
	for (const user of users) {
		// A read that fails changes nothing: a network error must never take citizenship away.
		const state = await stateOf(ctx, user).catch(() => null);
		if (!state) {
			failed++;
			continue;
		}
		if (await tx(ctx, (q) => writeCitizen(q, state, now))) citizens++;
	}
	return { checked: users.size, citizens, failed, mirrored, invoices };
}

/**
 * I-267: the outbox's polar adapter. Every write the billing actor makes to Polar is one of these,
 * recorded in the one outbox first (its key merges unsent duplicates) and sent under Polar's budget;
 * one that fails waits with backoff and is sent again, so an outage never takes citizenship away.
 */
export type PolarWrite =
	/** Products, our one webhook and the mirror, for a deployed commit (what billing-sync.yml did). */
	| { kind: 'polar'; op: 'sync'; commit: string | null }
	/** The hourly reconcile: the mirror, invoices and every customer's citizenship read again. */
	| { kind: 'polar'; op: 'reconcile' }
	/** One customer's state read again and written as citizenship (after a subscription event). */
	| { kind: 'polar'; op: 'customer'; user: string }
	/** One order's invoice generated or kept (after an order event). */
	| { kind: 'polar'; op: 'invoices'; order: string };

export async function polarWrite(ctx: OpContext, w: PolarWrite) {
	const polar = ctx.ports.polar;
	if (!polar) throw new Error('no_polar');
	if (w.op === 'sync') {
		const done = await sync(ctx, polar);
		const q: Q = (sql, p) => ctx.db.query(sql, p) as never;
		return { ...done, mirrored: await backfill(q, polar) };
	}
	if (w.op === 'reconcile') return reconcile(ctx);
	if (w.op === 'customer') return writeCustomer(ctx, w.user);
	return keepInvoices(ctx, polar, [w.order]);
}

export const billingEventOps = [
	defineOp({
		name: 'billing.reconcile',
		kind: 'mutation',
		description:
			"Read every Polar customer's state again and write citizenship from it, healing missed webhooks. Citizen means an active or trialing subscription to the citizen product (kept until the end of a period cancelled at its end) held by someone who finished the onboarding (I-159). Next only; elsewhere it does nothing. Returns { checked, citizens }.",
		input: z.object({}),
		run: (ctx) => reconcile(ctx)
	}),
	defineOp({
		name: 'billing.backfill',
		kind: 'mutation',
		description:
			"After billing.sync (I-150): read Polar's customers, products, subscriptions, orders and benefit grants into the mirror and write citizenship from Polar's state. Counts only.",
		input: z.object({}),
		run: (ctx) => {
			if (!ctx.ports.polar) throw new OpError(400, 'billing_unavailable');
			return reconcile(ctx);
		}
	})
];
