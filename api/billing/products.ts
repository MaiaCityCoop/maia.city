// What Maia City sells, as code. billing.sync makes Polar match this file; nothing is
// edited in Polar's dashboard. Each product carries metadata.maia_key = key.
import type { models } from '@polar-sh/sdk/2026-10';

export const CITIZEN = 'maia-citizen';

export const PRODUCTS = [
	{
		key: CITIZEN,
		name: 'Maia Citizen',
		description: 'Citizenship of Maia City, billed monthly.',
		/** In cents, tax included. */
		amount: 3000,
		currency: 'eur',
		interval: 'month'
	}
] as const;

/**
 * What Polar reports to next's /webhooks/polar: every event type of the 2026-10 API. Each
 * is kept raw in billing_event; customers, subscriptions, orders, products and benefit grants are
 * also mirrored (api/billing/mirror.ts).
 */
export const WEBHOOK_EVENTS = [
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
] as const satisfies readonly models.WebhookEventType[];

/** A citizen is someone whose subscription is running. */
export const CITIZEN_STATUSES = ['active', 'trialing'];
export const isCitizen = (status: string | null | undefined) =>
	CITIZEN_STATUSES.includes(status ?? '');
