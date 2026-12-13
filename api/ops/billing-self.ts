// I-135 Billing 3, I-136 Billing 4: a person's own membership, self-served in our UI. Any
// signed-in person (role traveler) acts only on their own user id: the Polar customer's
// external_id is our user id (I-133's contract). Who is a citizen comes from this environment's
// billing_citizen table, written only by api/ops/citizen.ts under the one rule (I-159). Polar is
// reached only through I-133's seam, so gates run against a fake and environments without a key
// answer billing_unavailable.
import * as z from 'zod';
import { config } from '../config';
import type { Q } from './brain-store';
import { citizenOf, redeem } from './citizen';
import { requireRedeemable } from './onboarding';
import { defineOp, OpError, type OpContext, one } from './registry';
import { may } from '../access';
import { offsetOf, paged, PAGING } from './page';

type Citizen = {
	onboarded: boolean;
	subscription_id: string | null;
	product_key: string | null;
	status: string;
	current_period_end: string | null;
	cancel_at_period_end: boolean;
};
type Product = {
	key: string;
	polar_id: string | null;
	name: string;
	amount: number;
	currency: string;
	interval: string;
};
/** What Polar says about a subscription, as much as the view shows. */
type Sub = {
	id: string;
	status: string;
	product_id: string;
	current_period_end: string;
	cancel_at_period_end: boolean;
};

const key = z.string().min(1).max(100);

const polar = (ctx: OpContext) => {
	const p = ctx.ports.polar;
	if (!p) throw new OpError(400, 'billing_unavailable');
	return p;
};

async function citizenRow(ctx: OpContext) {
	const [row] = await ctx.db.query<Citizen>(
		`SELECT subscription_id, product_key, status, current_period_end, cancel_at_period_end, onboarded
		 FROM billing_citizen WHERE user_id = $1`,
		[ctx.user.id]
	);
	return row ?? null;
}

const products = (ctx: OpContext) =>
	ctx.db.query<Product>(
		`SELECT key, polar_id, name, amount, currency, interval FROM billing_product
		 WHERE NOT archived ORDER BY amount, key`
	);

async function productOf(ctx: OpContext, key: string) {
	const found = (await products(ctx)).find((p) => p.key === key && p.polar_id);
	if (!found) throw new OpError(404, 'not_found');
	return found;
}

/** The person's membership: whether they are a citizen, their subscription, what they can buy. */
async function membership(ctx: OpContext, fresh?: Sub) {
	const [row, list] = await Promise.all([citizenRow(ctx), products(ctx)]);
	const byPolar = (id: string) => list.find((p) => p.polar_id === id);
	const product = fresh ? byPolar(fresh.product_id) : list.find((p) => p.key === row?.product_key);
	const sub = fresh
		? {
				id: fresh.id,
				status: fresh.status,
				current_period_end: fresh.current_period_end,
				cancel_at_period_end: fresh.cancel_at_period_end
			}
		: row?.subscription_id
			? { ...row, id: row.subscription_id }
			: null;
	return {
		// I-159: the one rule; a fresh status from Polar still needs the onboarding.
		citizen: citizenOf(sub && { status: sub.status, onboarded: row?.onboarded }),
		subscription: sub && {
			id: sub.id,
			product_id: product?.key ?? null,
			product: product?.name ?? null,
			status: sub.status,
			amount: product?.amount ?? null,
			currency: product?.currency ?? null,
			interval: product?.interval ?? null,
			current_period_end: sub.current_period_end,
			cancel_at_period_end: sub.cancel_at_period_end
		},
		products: list.map((p) => ({
			id: p.key,
			name: p.name,
			amount: p.amount,
			currency: p.currency,
			interval: p.interval
		}))
	};
}

/** The person's own subscription id; one they do not have cannot be changed. */
async function ownSubscription(ctx: OpContext) {
	const row = await citizenRow(ctx);
	if (!row?.subscription_id) throw new OpError(400, 'no_subscription');
	return row.subscription_id;
}

/** Polar answers 404 for a customer it has not seen yet: that person simply has nothing. */
async function orNothing<T>(call: Promise<T>, nothing: T): Promise<T> {
	try {
		return await call;
	} catch (e) {
		if ((e as { statusCode?: number }).statusCode === 404) return nothing;
		throw e;
	}
}

export const billingSelfOps = [
	defineOp({
		name: 'billing.membership',
		kind: 'query',
		description:
			'Your membership in this environment: whether you are a citizen, your subscription (status, renewal date, cancelling at period end) and the plans you can choose.',
		input: z.object({}),
		run: (ctx) => membership(ctx)
	}),
	defineOp({
		name: 'billing.orders',
		kind: 'query',
		description:
			'What you have paid for, newest first, and whether its invoice can be downloaded (kept by us).' +
			PAGING(100),
		input: z.object(paged(100, 100)),
		// I-150: from our mirror of Polar's orders, never from Polar itself.
		run: async (ctx, i) => ({
			orders: await ctx.db.query<{
				id: string;
				created_at: string;
				product: string | null;
				amount: number;
				currency: string;
				status: string;
				invoice: boolean;
			}>(
				`SELECT polar_id AS id, created_at, product_name AS product, total_amount AS amount,
					   currency, status, invoice_blob IS NOT NULL AS invoice
					 FROM billing_order WHERE user_id = $1 ORDER BY created_at DESC, polar_id DESC LIMIT $2 OFFSET $3`,
				[ctx.user.id, i.limit, offsetOf(i.cursor)]
			)
		})
	}),
	defineOp({
		name: 'billing.checkout',
		kind: 'mutation',
		description:
			"Become a citizen (I-146: invite only): with a verified email and an invite younger than 24 h, a Polar checkout for you, returning to this app's game screen when paid. Refused while you are a citizen (change plan instead).",
		input: z.object({ product: key, origin: z.url() }),
		run: async (ctx, i) => {
			if (!config.isAllowedOrigin(i.origin, '/api/op/')) throw new OpError(400, 'bad_origin');
			const p = polar(ctx);
			const row = await citizenRow(ctx);
			if (citizenOf(row)) throw new OpError(400, 'already_citizen');
			// I-146: citizenship is invite only. A verified email and an invite younger than 24 h,
			// then the Polar customer is ours: that email, external_id = user id.
			const { email, invite } = await requireRedeemable(ctx);
			const product = await productOf(ctx, i.product);
			// I-159: the invite is redeemed now, while it holds. A payment we already hold (made
			// before the onboarding) becomes citizenship at once, without paying twice.
			const q: Q = (sql, params) => ctx.db.query(sql, params) as never;
			if (await redeem(q, ctx.user.id, invite)) return { url: `${i.origin}/?v=game` };
			await orNothing(p.customers.getExternal(ctx.user.id), null).then(
				(known) =>
					known ?? p.customers.create({ email, external_id: ctx.user.id, name: ctx.user.name })
			);
			const checkout = await p.checkouts.create({
				products: [product.polar_id!],
				external_customer_id: ctx.user.id,
				customer_name: ctx.user.name,
				success_url: `${i.origin}/?v=game&checkout={CHECKOUT_ID}`
			});
			return { url: checkout.url };
		}
	}),
	defineOp({
		name: 'billing.cancel',
		kind: 'mutation',
		description:
			'Cancel your subscription at the end of the period you paid for; you stay a citizen until then.',
		input: z.object({}),
		run: async (ctx) => {
			const sub = await polar(ctx).subscriptions.update(await ownSubscription(ctx), {
				cancel_at_period_end: true
			});
			return membership(ctx, sub);
		}
	}),
	defineOp({
		name: 'billing.resume',
		kind: 'mutation',
		description: 'Keep your subscription after all: undo a cancel before the period ends.',
		input: z.object({}),
		run: async (ctx) => {
			const sub = await polar(ctx).subscriptions.update(await ownSubscription(ctx), {
				cancel_at_period_end: false
			});
			return membership(ctx, sub);
		}
	}),
	defineOp({
		name: 'billing.change_plan',
		kind: 'mutation',
		description: 'Move your subscription to another plan.',
		input: z.object({ product: key }),
		run: async (ctx, i) => {
			const id = await ownSubscription(ctx);
			const product = await productOf(ctx, i.product);
			const sub = await polar(ctx).subscriptions.update(id, { product_id: product.polar_id! });
			return membership(ctx, sub);
		}
	}),
	defineOp({
		name: 'billing.invoice',
		kind: 'mutation',
		description:
			'A short-lived download link for the invoice of one of your orders (an admin: any order), served from our own storage (I-150). invoice_pending until it has been kept.',
		input: z.object({ order: z.string().min(1).max(100) }),
		run: async (ctx, i) => {
			// Your own order; an admin may fetch anyone's (I-150).
			const order = await one(
				ctx.db.query<{ blob: string | null }>(
					`SELECT invoice_blob AS blob FROM billing_order
				 WHERE polar_id = $1 AND (user_id = $2 OR $3)`,
					[i.order, ctx.user.id, may(ctx.user, 'billing.order.any')]
				)
			);
			if (!order.blob) throw new OpError(404, 'invoice_pending');
			return { url: await ctx.files.downloadUrl(`blobs/${order.blob}`, 60) };
		}
	}),
	defineOp({
		name: 'game.hello',
		kind: 'query',
		description:
			"The citizens' game screen (I-136). Refused with not_citizen for anyone whose membership is not active or trialing.",
		input: z.object({}),
		run: async (ctx) => {
			if (!citizenOf(await citizenRow(ctx))) throw new OpError(403, 'not_citizen');
			return { hello: 'Hello Maia City', name: ctx.user.name };
		}
	})
];
