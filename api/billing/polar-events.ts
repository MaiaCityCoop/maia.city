// Billing: what Polar tells us, checked and turned into citizenship. Pure: no database, no
// network, no clock of its own, so the signature check and the decision are tested directly.
//
// Polar signs webhooks the Standard Webhooks way: webhook-signature holds one or more
// "v1,<base64 HMAC-SHA256>" of `${webhook-id}.${webhook-timestamp}.${raw body}`, keyed with the
// endpoint secret's UTF-8 bytes (Polar's SDK base64-encodes the secret before handing it to the
// standard library, which decodes it again). A timestamp more than 5 minutes off is refused, so a
// captured request cannot be replayed later; the webhook-id makes each event apply once.
import { createHmac, timingSafeEqual } from 'node:crypto';

export const TOLERANCE_S = 5 * 60;

export type WebhookHeaders = {
	id: string | null;
	timestamp: string | null;
	signature: string | null;
};

/** True only for a request Polar signed with this secret, within five minutes of `nowS`. */
export function verifyWebhook(
	secret: string,
	h: WebhookHeaders,
	raw: string,
	nowS: number
): boolean {
	if (!secret || !h.id || !h.timestamp || !h.signature) return false;
	const ts = Number(h.timestamp);
	if (!Number.isInteger(ts) || Math.abs(nowS - ts) > TOLERANCE_S) return false;
	const key = Buffer.from(secret, 'utf8');
	const want = createHmac('sha256', key).update(`${h.id}.${h.timestamp}.${raw}`).digest();
	return h.signature.split(' ').some((part) => {
		const [version, sig] = part.split(',');
		if (version !== 'v1' || !sig) return false;
		const got = Buffer.from(sig, 'base64');
		return got.length === want.length && timingSafeEqual(got, want);
	});
}

/** One subscription in Polar's customer state (customer.state_changed, customers state reads). */
export type StateSubscription = {
	id: string;
	status: string;
	product_id: string;
	current_period_end: string | null;
	cancel_at_period_end: boolean;
};

/** Polar's customer state: the customer, our user id as external_id, its active subscriptions. */
export type CustomerState = {
	id: string;
	external_id: string | null;
	active_subscriptions: StateSubscription[];
};

export type Citizenship = {
	citizen: boolean;
	subscription_id: string | null;
	status: string;
	current_period_end: string | null;
	cancel_at_period_end: boolean;
};

const ACTIVE = new Set(['active', 'trialing']);

/**
 * Citizenship from a customer's state, never from the event's verb: an active (or trialing)
 * subscription to the citizen product grants it; one cancelled at period end keeps it until that
 * end; anything revoked, ended or past its end grants nothing. The latest-ending one decides.
 */
export function citizenshipOf(state: CustomerState, productId: string, now: Date): Citizenship {
	const live = state.active_subscriptions
		.filter((s) => s.product_id === productId && ACTIVE.has(s.status))
		.filter((s) => !s.current_period_end || new Date(s.current_period_end) > now)
		.sort((a, b) => (b.current_period_end ?? '').localeCompare(a.current_period_end ?? ''));
	const s = live[0];
	if (!s)
		return {
			citizen: false,
			subscription_id: null,
			status: 'none',
			current_period_end: null,
			cancel_at_period_end: false
		};
	return {
		citizen: true,
		subscription_id: s.id,
		status: s.status,
		current_period_end: s.current_period_end,
		cancel_at_period_end: s.cancel_at_period_end
	};
}

/** The events that can change citizenship; every other Polar event is acknowledged and ignored. */
export const RELEVANT =
	/^(customer\.state_changed|subscription\.(created|updated|active|canceled|uncanceled|revoked))$/;
