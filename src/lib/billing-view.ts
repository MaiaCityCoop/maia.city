// What the Membership view shows and offers, apart from how it is drawn. The answers come
// from the billing.* self-serve ops; nothing here talks to Polar.
import { day } from './format';

export type Plan = { id: string; name: string; amount: number; currency: string; interval: string };
export type Subscription = {
	id: string;
	product_id: string | null;
	product: string | null;
	status: string;
	amount: number | null;
	currency: string | null;
	interval: string | null;
	current_period_end: string | null;
	cancel_at_period_end: boolean;
};
export type Membership = {
	citizen: boolean;
	subscription: Subscription | null;
	products: Plan[];
};
export type Order = {
	id: string;
	created_at: string;
	product: string;
	amount: number;
	currency: string;
	status: string;
	invoice: boolean;
};

/** 3000 eur -> "30.00 EUR"; with an interval, "30.00 EUR a month". */
export function money(cents: number, currency: string, interval?: string | null) {
	const price = `${(cents / 100).toFixed(2)} ${currency.toUpperCase()}`;
	return interval ? `${price} a ${interval}` : price;
}

/** One line on where the membership stands. */
export function standing(m: Membership): string {
	const s = m.subscription;
	if (!s) return 'Not a citizen yet.';
	const end = s.current_period_end ? day(s.current_period_end) : null;
	if (m.citizen && s.cancel_at_period_end)
		return end ? `Citizen until ${end}; it will not renew.` : 'Citizen; it will not renew.';
	if (m.citizen) return end ? `Citizen. Renews on ${end}.` : 'Citizen.';
	if (s.status === 'past_due') return 'Payment failed: your card needs attention.';
	return `Not a citizen (subscription ${s.status.replace(/_/g, ' ')}).`;
}

/** The buttons the membership offers now, in the order they are drawn. */
export type Action =
	| { kind: 'subscribe'; plan: Plan }
	| { kind: 'cancel' }
	| { kind: 'resume' }
	| { kind: 'change'; plan: Plan };
/** Subscribing is offered only at level 3, while an invite holds (Step.canPay). */
export function actions(m: Membership, canPay: boolean): Action[] {
	const s = m.subscription;
	if (!m.citizen)
		return canPay ? m.products.map((plan) => ({ kind: 'subscribe' as const, plan })) : [];
	const others = m.products
		.filter((p) => p.id !== s?.product_id)
		.map((plan) => ({ kind: 'change' as const, plan }));
	return [
		s?.cancel_at_period_end ? { kind: 'resume' as const } : { kind: 'cancel' as const },
		...others
	];
}

/** "2026-12-08 · Maia Citizen · 30.00 EUR · paid". */
export const orderLine = (o: Order) =>
	`${day(o.created_at)} · ${o.product} · ${money(o.amount, o.currency)} · ${o.status.replace(/_/g, ' ')}`;

/** Where a person stands in the onboarding, as onboarding.status answers. */
export type Onboarding = {
	level: 1 | 2 | 3;
	stage: 'traveler' | 'verified' | 'invited' | 'citizen' | 'villager';
	invite: { by: string; expires_at: string; valid: boolean } | null;
};
export type Step = { level: 1 | 2 | 3; text: string; canPay: boolean };

/**
 * The one next step for someone who is not a citizen yet, and whether they may pay now:
 * only at level 3 with an invite that still holds. Null for a citizen.
 */
export function nextStep(o: Onboarding, now: Date): Step | null {
	if (o.stage === 'citizen' || o.stage === 'villager') return null;
	if (o.stage === 'traveler')
		return { level: 1, text: 'Add your email to reach level 2.', canPay: false };
	const left = o.invite ? new Date(o.invite.expires_at).getTime() - now.getTime() : 0;
	if (o.stage === 'invited' && o.invite?.valid && left > 0) {
		const hours = Math.floor(left / 3_600_000);
		const minutes = Math.floor((left % 3_600_000) / 60_000);
		return {
			level: 3,
			text: `${o.invite.by} invited you. Become a citizen within ${hours} h ${minutes} min.`,
			canPay: true
		};
	}
	return {
		level: 2,
		text: 'Level 3 is by invitation: a citizen invites you, then you have 24 hours.',
		canPay: false
	};
}
