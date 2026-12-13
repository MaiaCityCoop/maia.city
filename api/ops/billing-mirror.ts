// I-150 Billing 5: the mirror's writes. One upsert per entity, guarded by modified_at so an
// older event arriving late changes nothing; the webhook applies what it is told, and the
// backfill (billing.sync, the reconcile) re-reads Polar's lists and heals what was missed.
import type { Polar } from '@polar-sh/sdk/2026-10';
import { kindOf, rowOf, type Kind } from '../billing';
import type { Q } from './brain-store';
import { storeBlob } from './blob-store';
import { egress } from '../services';
import type { OpContext } from './registry';

/** A table or column name from the mirror's code, checked so it can only ever be a name. */
const IDENT = (name: string) => {
	if (!/^[a-z_][a-z0-9_]*$/.test(name)) throw new Error(`not an identifier: ${name}`);
	return name;
};
const NAMES = (names: string[]) => names.map(IDENT).join(', ');
const PARAMS = (n: number) => Array.from({ length: n }, (_, i) => `$${i + 1}`).join(', ');
const UPDATES = (names: string[]) =>
	names.map((c) => `${IDENT(c)} = EXCLUDED.${IDENT(c)}`).join(', ');

/** Writes one entity's row, unless the row already holds a newer state. Returns whether it wrote. */
export async function mirrorEntity(q: Q, kind: Kind, entity: unknown, type?: string) {
	const r = rowOf(kind, entity, type);
	if (!r) return false;
	const cols = Object.keys(r.row);
	const values = cols.map((c) => (c === 'data' ? JSON.stringify(r.row[c]) : r.row[c]));
	const written = await q(
		`INSERT INTO ${IDENT(r.table)} (${NAMES(cols)}, updated_at)
		 VALUES (${PARAMS(cols.length)}, now())
		 ON CONFLICT (${IDENT(r.key)}) DO UPDATE SET ${UPDATES(cols.filter((c) => c !== r.key))},
		   updated_at = now()
		 WHERE ${IDENT(r.table)}.modified_at IS NULL OR EXCLUDED.modified_at IS NULL
		    OR EXCLUDED.modified_at >= ${IDENT(r.table)}.modified_at
		 RETURNING 1`,
		values
	);
	return written.length > 0;
}

/** A webhook's data, mirrored where its type is about something we mirror. */
export async function mirrorEvent(q: Q, type: string, data: unknown) {
	const kind = kindOf(type);
	return kind ? mirrorEntity(q, kind, data, type) : false;
}

/** Polar's list for each kind, customers first so later rows can name their user. */
const LISTS: [Kind, (p: Polar) => AsyncIterable<unknown>][] = [
	['customer', (p) => p.customers.iterList({ limit: 100 })],
	['product', (p) => p.products.iterList({ limit: 100 })],
	['subscription', (p) => p.subscriptions.iterList({ limit: 100 })],
	['order', (p) => p.orders.iterList({ limit: 100 })],
	['benefit_grant', (p) => p.benefitGrants.iterList({ limit: 100 })]
];

export type Mirrored = Record<
	'customers' | 'products' | 'subscriptions' | 'orders' | 'grants',
	number
> & {
	failed: Kind[];
};
const COUNT: Record<Kind, Exclude<keyof Mirrored, 'failed'>> = {
	customer: 'customers',
	product: 'products',
	subscription: 'subscriptions',
	order: 'orders',
	benefit_grant: 'grants'
};

/** One list written into the mirror; how many rows it wrote. */
async function mirrorList(q: Q, kind: Kind, entities: () => AsyncIterable<unknown>) {
	let written = 0;
	for await (const entity of entities()) if (await mirrorEntity(q, kind, entity)) written++;
	return written;
}

/**
 * Re-reads every list from Polar and writes the mirror from it. A list that cannot be read is
 * named in failed and changes nothing: a network error never takes anything away.
 */
export async function backfill(q: Q, polar: Polar): Promise<Mirrored> {
	const done: Mirrored = {
		customers: 0,
		products: 0,
		subscriptions: 0,
		orders: 0,
		grants: 0,
		failed: []
	};
	for (const [kind, list] of LISTS) {
		// A kind that fails is reported in done.failed; the next sync tries it again.
		const written = await mirrorList(q, kind, () => list(polar)).catch(() => null);
		if (written === null) done.failed.push(kind);
		else done[COUNT[kind]] += written;
	}
	return done;
}

/**
 * Invoices are ours to serve (Samuel, 2026-12-08): a paid order without one gets it generated in
 * Polar, and a generated one is fetched once and kept in our blob store, linked on the order. Only
 * the orders named (a webhook's), or every one still missing (the reconcile). Each failure is
 * counted and changes nothing; the next reconcile tries again.
 */
export async function keepInvoices(ctx: OpContext, polar: Polar, ids?: string[]) {
	const done = { generated: 0, stored: 0, failed: 0 };
	const kept: { id: string; hash: string }[] = [];
	const orders = await ctx.db.query<{ id: string; ready: boolean }>(
		`SELECT polar_id AS id, is_invoice_generated AS ready FROM billing_order
		 WHERE invoice_blob IS NULL AND (is_invoice_generated OR paid)
		   AND ($1::text[] IS NULL OR polar_id = ANY($1))`,
		[ids ?? null]
	);
	for (const o of orders) {
		try {
			if (!o.ready) {
				await polar.orders.generateInvoice(o.id);
				done.generated++;
				continue;
			}
			const { url } = await polar.orders.invoice(o.id);
			const res = await egress('polarFiles', url);
			if (!res.ok) throw new Error(`invoice download ${res.status}`);
			const hash = await storeBlob(ctx, new Uint8Array(await res.arrayBuffer()), 'application/pdf');
			kept.push({ id: o.id, hash });
		} catch {
			done.failed++; // counted and healed by the next reconcile; one order never fails the rest
		}
	}
	// I-244: every stored invoice is linked to its order in one statement.
	if (kept.length)
		await ctx.db.query(
			`UPDATE billing_order o SET invoice_blob = u.hash
			 FROM unnest($1::text[], $2::text[]) AS u(id, hash) WHERE o.polar_id = u.id`,
			[kept.map((k) => k.id), kept.map((k) => k.hash)]
		);
	done.stored += kept.length;
	return done;
}
