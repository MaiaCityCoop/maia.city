// Billing: what a Polar entity becomes in our mirror. Pure: one entity (as a webhook's
// data or a list's item, snake_case alike) in, one row for one table out, or null where the
// entity is not one we mirror or lacks what its row needs. The database side is
// api/ops/billing-mirror.ts; reads (membership, orders, citizen, admin) use only those tables.
type E = Record<string, unknown>;

/** The five things we mirror, named as the webhook types and the SDK's list services name them. */
export type Kind = 'customer' | 'subscription' | 'order' | 'product' | 'benefit_grant';

export type Row = {
	table: string;
	/** The primary key's column; its value is row[key]. */
	key: string;
	row: Record<string, unknown>;
};

const s = (v: unknown) => (typeof v === 'string' ? v : null);
const n = (v: unknown) => (typeof v === 'number' ? v : null);
const b = (v: unknown) => v === true;
const obj = (v: unknown) => (v && typeof v === 'object' ? (v as E) : {});

/** When Polar last changed it: a late event older than the row changes nothing. */
const modified = (e: E) => s(e.modified_at) ?? s(e.created_at);

/** Our user id: the customer's external id, as an entity carries it. */
const userOf = (e: E) => s(obj(e.customer).external_id) ?? s(e.external_customer_id);

/** The kind a webhook type is about, or null for the ones we only keep raw. */
export function kindOf(type: string): Kind | null {
	const [k] = type.split('.');
	return k === 'customer' ||
		k === 'subscription' ||
		k === 'order' ||
		k === 'product' ||
		k === 'benefit_grant'
		? k
		: null;
}

function customer(e: E, type?: string): Row['row'] {
	return {
		polar_id: e.id,
		external_id: s(e.external_id),
		email: s(e.email),
		name: s(e.name),
		deleted: type === 'customer.deleted' || !!e.deleted_at,
		created_at: s(e.created_at),
		modified_at: modified(e),
		data: e
	};
}

function subscription(e: E): Row['row'] | null {
	if (!s(e.customer_id)) return null;
	return {
		polar_id: e.id,
		polar_customer_id: e.customer_id,
		user_id: userOf(e),
		product_id: s(e.product_id),
		status: s(e.status),
		amount: n(e.amount),
		currency: s(e.currency),
		recurring_interval: s(e.recurring_interval),
		current_period_start: s(e.current_period_start),
		current_period_end: s(e.current_period_end),
		cancel_at_period_end: b(e.cancel_at_period_end),
		canceled_at: s(e.canceled_at),
		ended_at: s(e.ended_at),
		created_at: s(e.created_at),
		modified_at: modified(e),
		data: e
	};
}

function order(e: E): Row['row'] | null {
	if (!s(e.customer_id)) return null;
	return {
		polar_id: e.id,
		polar_customer_id: e.customer_id,
		user_id: userOf(e),
		subscription_id: s(e.subscription_id),
		product_id: s(e.product_id),
		product_name: s(obj(e.product).name) ?? s(e.description),
		status: s(e.status),
		paid: b(e.paid),
		total_amount: n(e.total_amount),
		refunded_amount: n(e.refunded_amount),
		currency: s(e.currency),
		billing_reason: s(e.billing_reason),
		invoice_number: s(e.invoice_number),
		is_invoice_generated: b(e.is_invoice_generated),
		created_at: s(e.created_at),
		modified_at: modified(e),
		data: e
	};
}

function grant(e: E): Row['row'] | null {
	if (!s(e.customer_id)) return null;
	return {
		polar_id: e.id,
		polar_customer_id: e.customer_id,
		user_id: userOf(e),
		benefit_id: s(e.benefit_id),
		subscription_id: s(e.subscription_id),
		order_id: s(e.order_id),
		is_granted: b(e.is_granted),
		is_revoked: b(e.is_revoked),
		granted_at: s(e.granted_at),
		revoked_at: s(e.revoked_at),
		created_at: s(e.created_at),
		modified_at: modified(e),
		data: e
	};
}

/** Only our own products (they carry metadata.maia_key) with a fixed price are mirrored. */
function product(e: E): Row['row'] | null {
	const key = s(obj(e.metadata).maia_key);
	const prices = Array.isArray(e.prices) ? (e.prices as E[]) : [];
	const price = prices.find((p) => !p.is_archived && n(p.price_amount) !== null);
	if (!key || !price) return null;
	return {
		key,
		polar_id: e.id,
		name: s(e.name),
		amount: n(price.price_amount),
		currency: s(price.price_currency),
		interval: s(e.recurring_interval),
		archived: b(e.is_archived),
		modified_at: modified(e),
		data: e
	};
}

/** One entity as its mirror row, or null where it is not mirrored. */
export function rowOf(kind: Kind, entity: unknown, type?: string): Row | null {
	const e = obj(entity);
	if (!s(e.id)) return null;
	const row =
		kind === 'customer'
			? customer(e, type)
			: kind === 'subscription'
				? subscription(e)
				: kind === 'order'
					? order(e)
					: kind === 'benefit_grant'
						? grant(e)
						: product(e);
	if (!row) return null;
	const table = kind === 'benefit_grant' ? 'billing_benefit_grant' : `billing_${kind}`;
	return { table, key: kind === 'product' ? 'key' : 'polar_id', row };
}
