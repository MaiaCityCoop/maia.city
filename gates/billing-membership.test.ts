// G (I-135) Billing 3: membership is self-served in our UI, and only ever your own. Decided with
// Samuel on I-131: any signed-in person subscribes through a Polar checkout made for them (its
// customer's external id is their user id) and sees where their membership stands; a citizen
// cancels at the end of the period, keeps it after all or changes plan; what they paid for, with
// its invoice, comes through our ops, never Polar's portal: what they paid for is read from our
// mirror of Polar's orders and the invoice is served from our own storage (I-150). Cards are not managed in
// our UI at all (Samuel, 2026-12-08). Every op
// acts on the caller's own user id; another person's order is not found. Without Polar (live,
// PGlite) the Polar ops answer billing_unavailable while the membership still reads. The view has
// buttons only, is fetched when opened and reachable from the wait list. Polar is a fake here.
// I-146 tightens the checkout: citizenship is invite only, so it needs a verified email and an
// invite younger than 24 h, and the Polar customer is made by us from that email.
// I-159: the view offers subscribing only at level 3 while the invite holds, shows the level and
// the next step otherwise, and leads to the journey; nothing else leads to the checkout.
import { afterEach, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { ada, useBrain } from '../test/helpers/brain';
import * as b from '../src/lib/billing-view';

const { provide, run, sql } = useBrain('billing-membership');
const tom = {
	...ada,
	id: 'u-tom',
	name: 'Tom',
	role: 'traveler',
	liveRole: 'traveler',
	agent: false
};
const eve = { ...tom, id: 'u-eve', name: 'Eve' };
const ORIGIN = 'https://next.maia.city';

/** The seam reads config, so it loads after useBrain has started the local environment. */

/** A fake Polar that records what it was asked and answers like the sandbox. */
async function fakePolar() {
	const calls: [string, ...unknown[]][] = [];
	const sub = (id: string, body: Record<string, unknown>) => ({
		id,
		status: 'active',
		product_id: (body.product_id as string) ?? 'polar-citizen',
		current_period_end: '2027-01-08T00:00:00Z',
		cancel_at_period_end: (body.cancel_at_period_end as boolean) ?? false
	});
	const fake = {
		customers: {
			getExternal: async (id: string) => {
				calls.push(['getExternal', id]);
				throw Object.assign(new Error('not found'), { statusCode: 404 });
			},
			create: async (body: object) => (calls.push(['customer', body]), { id: 'c-new' })
		},
		checkouts: {
			create: async (body: object) => (
				calls.push(['checkout', body]), { url: 'https://sandbox/co/1' }
			)
		},
		subscriptions: {
			update: async (id: string, body: Record<string, unknown>) => (
				calls.push(['update', id, body]), sub(id, body)
			)
		}
	};
	provide('polar', fake);
	return calls;
}
afterEach(() => provide('polar', null));

const seed = async () => {
	await sql(`DELETE FROM billing_citizen`);
	await sql(`DELETE FROM billing_product`);
	await sql(
		`INSERT INTO billing_product (key, polar_id, name, amount, currency, interval, archived) VALUES
		 ('maia-citizen', 'polar-citizen', 'Maia Citizen', 3000, 'eur', 'month', false),
		 ('maia-patron', 'polar-patron', 'Maia Patron', 9000, 'eur', 'month', false),
		 ('old-plan', 'polar-old', 'Old plan', 100, 'eur', 'month', true)`
	);
};
const citizen = (user: string, status = 'active', cancel = false) =>
	sql(
		`INSERT INTO billing_citizen (user_id, polar_customer_id, subscription_id, product_key, status,
		 current_period_end, cancel_at_period_end) VALUES ($1, 'c-1', $2, 'maia-citizen', $3, '2027-01-08', $4)`,
		[user, `sub-${user}`, status, cancel]
	);

test('a traveler sees their membership and the plans, without Polar', async () => {
	await seed();
	const m = await run('billing.membership', {}, tom);
	expect(m).toEqual({
		citizen: false,
		subscription: null,
		products: [
			{
				id: 'maia-citizen',
				name: 'Maia Citizen',
				amount: 3000,
				currency: 'eur',
				interval: 'month'
			},
			{ id: 'maia-patron', name: 'Maia Patron', amount: 9000, currency: 'eur', interval: 'month' }
		]
	});
	expect(b.standing(m)).toBe('Not a citizen yet.');
	expect(b.actions(m, true).map((a) => a.kind)).toEqual(['subscribe', 'subscribe']);
	expect(b.actions(m, false)).toEqual([]);
	await expect(run('billing.cancel', {}, tom)).rejects.toThrow(/billing_unavailable/);
	// What you paid for is read from our mirror (I-150), so it answers without Polar too.
	expect(await run('billing.orders', {}, tom)).toEqual({ orders: [] });
});

test('subscribing makes a checkout for you alone, back to this app', async () => {
	await seed();
	const calls = await fakePolar();
	await expect(
		run('billing.checkout', { product: 'maia-citizen', origin: ORIGIN }, tom)
	).rejects.toThrow(/email_required/);
	const invitedTom = { ...tom, email: 'tom@example.org' };
	await expect(
		run('billing.checkout', { product: 'maia-citizen', origin: ORIGIN }, invitedTom)
	).rejects.toThrow(/no_invite/);
	await sql(`DELETE FROM onboarding_invite`);
	await sql(
		`INSERT INTO onboarding_invite (inviter_id, invitee_user_id) VALUES ('u-ada', 'u-tom')`
	);
	expect(
		await run('billing.checkout', { product: 'maia-citizen', origin: ORIGIN }, invitedTom)
	).toEqual({ url: 'https://sandbox/co/1' });
	expect(calls).toEqual([
		['getExternal', 'u-tom'],
		['customer', { email: 'tom@example.org', external_id: 'u-tom', name: 'Tom' }],
		[
			'checkout',
			{
				products: ['polar-citizen'],
				external_customer_id: 'u-tom',
				customer_name: 'Tom',
				success_url: `${ORIGIN}/?v=game&checkout={CHECKOUT_ID}`
			}
		]
	]);
	await expect(
		run('billing.checkout', { product: 'maia-citizen', origin: 'https://evil.example' }, invitedTom)
	).rejects.toThrow(/bad_origin/);
	await expect(
		run('billing.checkout', { product: 'old-plan', origin: ORIGIN }, invitedTom)
	).rejects.toThrow(/not_found/);
	await citizen('u-tom');
	await expect(
		run('billing.checkout', { product: 'maia-citizen', origin: ORIGIN }, invitedTom)
	).rejects.toThrow(/already_citizen/);
});

test('a citizen cancels at period end, keeps it, or changes plan: only their own', async () => {
	await seed();
	await citizen('u-tom');
	await citizen('u-eve');
	const calls = await fakePolar();
	const m = await run('billing.membership', {}, tom);
	expect(b.standing(m)).toBe('Citizen. Renews on 2027-01-08.');
	expect(b.actions(m, false).map((a) => a.kind)).toEqual(['cancel', 'change']);

	const cancelled = await run('billing.cancel', {}, tom);
	expect(cancelled.subscription.cancel_at_period_end).toBe(true);
	expect(b.standing(cancelled)).toBe('Citizen until 2027-01-08; it will not renew.');
	expect(b.actions(cancelled, false).map((a) => a.kind)).toEqual(['resume', 'change']);
	expect((await run('billing.resume', {}, tom)).subscription.cancel_at_period_end).toBe(false);
	const changed = await run('billing.change_plan', { product: 'maia-patron' }, tom);
	expect(changed.subscription.product).toBe('Maia Patron');
	expect(calls).toEqual([
		['update', 'sub-u-tom', { cancel_at_period_end: true }],
		['update', 'sub-u-tom', { cancel_at_period_end: false }],
		['update', 'sub-u-tom', { product_id: 'polar-patron' }]
	]);
	await sql(`DELETE FROM billing_citizen WHERE user_id = 'u-tom'`);
	await expect(run('billing.cancel', {}, tom)).rejects.toThrow(/no_subscription/);
});

test('payments and invoices are your own; another person’s order is not found', async () => {
	await seed();
	const calls = await fakePolar();
	await sql(
		`INSERT INTO billing_order (polar_id, polar_customer_id, user_id, product_name, status, paid,
		 total_amount, currency, is_invoice_generated, created_at, data) VALUES
		 ('o-tom', 'c-tom', 'u-tom', 'Maia Citizen', 'paid', true, 3000, 'eur', true, '2026-12-08T10:00:00Z', '{}'),
		 ('o-eve', 'c-eve', 'u-eve', 'Maia Citizen', 'paid', true, 3000, 'eur', false, '2026-12-08T11:00:00Z', '{}')`
	);
	// Tom's invoice is kept in our blob store (I-150); Eve's is not yet.
	await sql(`UPDATE billing_order SET invoice_blob = $1 WHERE polar_id = 'o-tom'`, [
		'b'.repeat(64)
	]);
	const { orders } = await run('billing.orders', {}, tom);
	expect(orders.map((o: { id: string }) => o.id)).toEqual(['o-tom']);
	expect(b.orderLine(orders[0])).toBe('2026-12-08 · Maia Citizen · 30.00 EUR · paid');
	expect(calls).toEqual([]);
	expect(decodeURIComponent((await run('billing.invoice', { order: 'o-tom' }, tom)).url)).toContain(
		`blobs/${'b'.repeat(64)}`
	);
	await expect(run('billing.invoice', { order: 'o-eve' }, eve)).rejects.toThrow(/invoice_pending/);
	await expect(run('billing.invoice', { order: 'o-eve' }, tom)).rejects.toThrow(/not_found/);
	await expect(run('billing.invoice', { order: 'o-none' }, tom)).rejects.toThrow(/not_found/);
	expect(calls).toEqual([]);
});

test('the view has buttons only, is its own chunk, and travelers reach it', () => {
	const view = readFileSync('src/lib/Membership.svelte', 'utf8');
	expect(view).not.toMatch(/<(input|textarea|select)\b|contenteditable|<iframe/);
	expect(view).not.toMatch(/customer_portal|polar\.sh/);
	// Samuel, 2026-12-08: no card management in our UI.
	expect(view).not.toMatch(/payment_method|card_session|Cards/);
	const used = [...view.matchAll(/op<[^>]*>\(\s*'([a-z_.]+)'/g)].map((m) => m[1]);
	expect([...new Set(used)].sort()).toEqual([
		'billing.cancel',
		'billing.change_plan',
		'billing.checkout',
		'billing.invoice',
		'billing.membership',
		'billing.orders',
		'billing.resume',
		'onboarding.status'
	]);
	const page = readFileSync('src/routes/+page.svelte', 'utf8');
	expect(page).toMatch(/import\('#lib\/Membership\.svelte'\)/);
	expect(page).not.toMatch(/import \w+ from '#lib\/Membership\.svelte'/);
	// I-159: travelers reach it from the journey; it leads back there until they may pay.
	expect(page).toMatch(
		/<Membership onGame=\{\(\) => go\(\{ v: 'game' \}\)\} onJourney=\{\(\) => go\(\{ v: 'journey' \}\)\} \/>/
	);
	expect(view).toMatch(/b\.actions\(m, !!step\?\.canPay\)/);
});
