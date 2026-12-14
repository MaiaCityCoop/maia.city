// G (I-159) Citizen only through the whole onboarding. Decided with Samuel 2026-12-08: nobody is a
// citizen without a passkey account (level 1), a verified email (level 2) and an invite redeemed
// through billing.checkout while it held (level 3), and a running subscription. One rule, in
// api/ops/citizen.ts, decides it for every path that writes (each webhook, the reconcile, the
// backfill, the checkout) and every read (members, onboarding, membership, the game, the village,
// the session). A payment without the onboarding is kept and shown to admins as paid with the
// onboarding incomplete; it becomes citizenship when that person redeems an invite, without a
// second payment. Only api/ops/citizen.ts writes billing_citizen, and no op sets citizenship.
// Admins go through the same onboarding; only an admin may invite themselves (I-177). In the app a signed-in
// non-admin lands on the journey at their level, every "Become a citizen" leads there, and the
// membership shows the level and the next step; the checkout is offered only at level 3 while the
// invite holds (the browser test checks a fresh traveler).
import { beforeAll, expect, test } from 'bun:test';
import { createHmac } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { actions, nextStep } from '../src/lib/billing-view';
import { claims } from '../test/helpers/fixtures';
import { useLocal } from '../test/helpers/local';

const SECRET = 'polar_whs_matrix';
const PRODUCT = 'prod_citizen';
const ORIGIN = 'https://next.maia.city';
let app: any;
let ops: any;
const states: Record<string, any> = {};
const checkouts: unknown[] = [];

const person = (id: string, email: string | null) => ({
	id,
	name: id,
	role: 'traveler',
	liveRole: 'traveler',
	agent: false,
	email
});
const admin = { ...person('u-admin', 'admin@example.org'), role: 'admin', liveRole: 'admin' };
const local = useLocal('citizen', { as: admin as never });
const { provide } = local;
const { sql } = local;
const run = (name: string, input: object, user: object = admin) =>
	local.run(name, input, user as never);

/** The onboarding ladder: each user stops at one rung. */
const LADDER = {
	'u-none': 'no account',
	'u-l1': 'passkey only',
	'u-l2': 'verified email',
	'u-l3': 'invited, not redeemed',
	'u-full': 'invite redeemed'
} as const;
type User = keyof typeof LADDER;
const USERS = Object.keys(LADDER) as User[];
const email = (u: string) => (u === 'u-none' || u === 'u-l1' ? null : `${u}@example.org`);

const sign = (id: string, ts: number, body: string) =>
	`v1,${createHmac('sha256', Buffer.from(SECRET, 'utf8')).update(`${id}.${ts}.${body}`).digest('base64')}`;
let n = 0;
async function webhook(event: object) {
	const body = JSON.stringify(event);
	const id = `msg_${++n}`;
	const ts = Math.floor(Date.now() / 1000);
	const r = await app.request('/webhooks/polar', {
		method: 'POST',
		headers: {
			'content-type': 'application/json',
			'webhook-id': id,
			'webhook-timestamp': String(ts),
			'webhook-signature': sign(id, ts, body)
		},
		body
	});
	expect(r.status).toBe(200);
}
const paid = (u: string) => ({
	id: `cus_${u}`,
	external_id: u,
	active_subscriptions: [
		{
			id: `sub_${u}`,
			status: 'active',
			product_id: PRODUCT,
			current_period_end: new Date(Date.now() + 20 * 86_400_000).toISOString(),
			cancel_at_period_end: false
		}
	]
});
const unpaid = (u: string) => ({ id: `cus_${u}`, external_id: u, active_subscriptions: [] });

/** Every read of citizenship for one user, which must all agree. */
async function reads(u: User) {
	const members = (await run('members.list', {})).members as any[];
	const row = members.find((m) => m.id === u);
	const self = person(u, email(u));
	const game = await run('game.hello', {}, self).then(
		() => true,
		() => false
	);
	return {
		members: row ? row.citizen : false,
		status: (await run('onboarding.status', {}, self)).citizen,
		membership: (await run('billing.membership', {}, self)).citizen,
		game
	};
}
const all = (v: boolean) => ({ members: v, status: v, membership: v, game: v });
async function expectMatrix(paying: boolean) {
	for (const u of USERS)
		expect({ u, ...(await reads(u)) }).toEqual({ u, ...all(paying && u === 'u-full') });
}

beforeAll(async () => {
	app = (await import('../api/index')).app;
	ops = await import('../api/ops');

	provide('polar', {
		customers: {
			getStateExternal: async (u: string) => states[u] ?? unpaid(u),
			iterList: async function* () {
				for (const s of Object.values(states)) yield { id: s.id, external_id: s.external_id };
			},
			getExternal: async (u: string) => ({ id: `cus_${u}` }),
			create: async () => ({ id: 'cus_new' })
		},
		checkouts: { create: async (b: object) => (checkouts.push(b), { url: 'https://sandbox/co' }) }
	} as never);
	await sql(
		`INSERT INTO billing_product (key, polar_id, name, amount, currency, interval, archived, updated_at)
		 VALUES ('maia-citizen', $1, 'Maia Citizen', 3000, 'eur', 'month', false, now())`,
		[PRODUCT]
	);
	await sql(
		`INSERT INTO billing_webhook (url, polar_id, secret, events, updated_at)
		 VALUES ('http://localhost:0/webhooks/polar', 'wh_1', $1, '[]', now())`,
		[SECRET]
	);
	// The ladder: an account (passkey), its verified email, an invite, the invite redeemed.
	for (const u of USERS.filter((u) => u !== 'u-none'))
		await sql(
			`INSERT INTO member (user_id, name, live_role, email) VALUES ($1, $1, 'traveler', $2)`,
			[u, email(u)]
		);
	for (const u of ['u-l3', 'u-full']) await run('onboarding.invite', { email: email(u) });
	await run(
		'billing.checkout',
		{ product: 'maia-citizen', origin: ORIGIN },
		person('u-full', email('u-full'))
	);
	expect(checkouts).toHaveLength(1);
}, 30_000);

test('the matrix: before anyone pays, nobody is a citizen on any read', async () => {
	await expectMatrix(false);
});

test('customer.state_changed: paid makes a citizen only with all three levels', async () => {
	for (const u of USERS) await webhook({ type: 'customer.state_changed', data: paid(u) });
	await expectMatrix(true);
	// A payment without the onboarding is kept and shown to admins, never as citizenship.
	const members = (await run('members.list', {})).members as any[];
	const incomplete = members
		.filter((m) => m.paid_incomplete)
		.map((m) => m.id)
		.sort();
	expect(incomplete).toEqual(['u-l1', 'u-l2', 'u-l3']);
	for (const u of USERS) await webhook({ type: 'customer.state_changed', data: unpaid(u) });
	await expectMatrix(false);
});

test('a subscription event asks Polar again, under the same rule', async () => {
	for (const u of USERS) {
		states[u] = paid(u);
		await webhook({
			type: 'subscription.active',
			data: { id: `sub_${u}`, customer: { external_id: u } }
		});
	}
	await expectMatrix(true);
});

test('the reconcile and the backfill write under the same rule', async () => {
	// The webhooks were missed: our rows say nothing is paid; Polar says everyone paid.
	await sql(`UPDATE billing_citizen SET status = 'canceled'`);
	await expectMatrix(false);
	await run('billing.reconcile', {});
	await expectMatrix(true);
	await sql(`UPDATE billing_citizen SET status = 'canceled'`);
	await local.ci(
		'billing.backfill',
		{},
		claims.main('a'.repeat(40), { runId: 'b', runner: 'billing' })
	);
	await expectMatrix(true);
});

test('a payment made before the onboarding becomes citizenship when the invite is redeemed', async () => {
	const l3 = person('u-l3', email('u-l3'));
	expect((await reads('u-l3')).game).toBe(false);
	// Already paid: redeeming needs no second payment, and goes straight to the game.
	const r = await run('billing.checkout', { product: 'maia-citizen', origin: ORIGIN }, l3);
	expect(r).toEqual({ url: `${ORIGIN}/?v=game` });
	expect(checkouts).toHaveLength(1);
	expect(await reads('u-l3')).toEqual(all(true));
	// Without an invite (level 2) the checkout still refuses, paid or not.
	await expect(
		run(
			'billing.checkout',
			{ product: 'maia-citizen', origin: ORIGIN },
			person('u-l2', email('u-l2'))
		)
	).rejects.toThrow(/no_invite/);
	expect(await reads('u-l2')).toEqual(all(false));
});

test('only api/ops/citizen.ts writes citizenship, every read uses its rule, no op sets it', () => {
	const files = (dir: string): string[] =>
		readdirSync(dir).flatMap((f) =>
			statSync(join(dir, f)).isDirectory() ? files(join(dir, f)) : [join(dir, f)]
		);
	const api = files('api').filter((f) => f.endsWith('.ts'));
	const writers = api.filter((f) =>
		/(INSERT INTO|UPDATE|DELETE FROM)\s+billing_citizen\b/i.test(readFileSync(f, 'utf8'))
	);
	expect(writers).toEqual(['api/ops/citizen.ts']);
	// Reads: no file but citizen.ts spells the status rule out.
	const spelled = api.filter(
		(f) =>
			f !== 'api/ops/citizen.ts' &&
			/billing_citizen[\s\S]{0,200}status\s+IN\s*\(/i.test(readFileSync(f, 'utf8'))
	);
	expect(spelled).toEqual([]);
	// No op takes citizenship or the onboarding flag as input.
	const { toJSONSchema } = require('zod');
	for (const op of ops.ops)
		expect(Object.keys(toJSONSchema(op.input).properties ?? {})).not.toContainEqual(
			expect.stringMatching(/citizen|onboarded/)
		);
});

test('admins go through the same onboarding: no admin is a citizen by role; only an admin invites themselves', async () => {
	expect(await reads('u-l1')).toEqual(all(false));
	// I-177 (decided with Samuel 2026-12-09): with one admin and no citizen nobody could invite
	// him, so an admin may invite themselves (onboarding.invite.self); a citizen may not.
	await expect(
		run('onboarding.invite', { user: 'u-full' }, person('u-full', email('u-full')))
	).rejects.toThrow(/not_yourself/);
	const self = { ...admin, email: 'admin@example.org' };
	await sql(
		`INSERT INTO member (user_id, name, live_role, email) VALUES ('u-admin', 'u-admin', 'admin', $1)
		 ON CONFLICT (user_id) DO UPDATE SET email = $1`,
		[self.email]
	);
	expect(await run('onboarding.invite', { user: 'u-admin' }, self)).toMatchObject({
		expires_at: expect.any(String)
	});
	// Invited is not a citizen: the same checkout and subscription as anyone come next.
	expect((await run('onboarding.status', {}, self)).citizen).toBe(false);
	await expect(run('game.hello', {}, self)).rejects.toThrow(/not_citizen/);
});

test('the membership says your level and next step; paying waits for level 3 with a live invite', () => {
	const now = new Date('2026-12-08T12:00:00Z');
	const invite = (h: number, valid = h > 0) => ({
		by: 'Ada',
		expires_at: new Date(now.getTime() + h * 3_600_000).toISOString(),
		valid
	});
	expect(nextStep({ level: 1, stage: 'traveler', invite: null }, now)).toEqual({
		level: 1,
		text: 'Add your email to reach level 2.',
		canPay: false
	});
	expect(nextStep({ level: 2, stage: 'verified', invite: null }, now)).toMatchObject({
		level: 2,
		canPay: false
	});
	expect(nextStep({ level: 2, stage: 'verified', invite: invite(-1) }, now)?.canPay).toBe(false);
	expect(nextStep({ level: 3, stage: 'invited', invite: invite(5.5) }, now)).toEqual({
		level: 3,
		text: 'Ada invited you. Become a citizen within 5 h 30 min.',
		canPay: true
	});
	expect(nextStep({ level: 3, stage: 'citizen', invite: null }, now)).toBeNull();
	const plan = {
		id: 'maia-citizen',
		name: 'Maia Citizen',
		amount: 3000,
		currency: 'eur',
		interval: 'month'
	};
	const m = { citizen: false, subscription: null, products: [plan] };
	expect(actions(m as never, false)).toEqual([]);
	expect(actions(m as never, true)).toEqual([{ kind: 'subscribe', plan }]);
});

test('every way to citizenship goes through the journey', () => {
	const page = readFileSync('src/routes/+page.svelte', 'utf8');
	// A signed-in non-admin's home is the journey at their level.
	expect(page).toMatch(
		/<Waitlist>\s*<LazyView load=\{\(\) => import\('#lib\/Journey\.svelte'\)\}>\s*\{#snippet children\(Journey\)\}/
	);
	// The game's "Become a citizen" leads to the journey, never to the membership's checkout.
	expect(
		page.match(/<GameScreen onMembership=\{\(\) => go\(\{ v: 'journey' \}\)\} \/>/g)
	).toHaveLength(2);
	expect(page).not.toMatch(/go\(\{ v: 'membership' \}\)/);
	const membership = readFileSync('src/lib/Membership.svelte', 'utf8');
	expect(membership).toMatch(/b\.actions\(m, !!step\?\.canPay\)/);
	expect(membership).toMatch(/onclick=\{onJourney\}>Your journey</);
	expect(readFileSync('src/lib/Waitlist.svelte', 'utf8')).not.toMatch(/checkout|Become a citizen/);
	// The browser test: a fresh traveler sees level 1 and never a checkout before level 3.
	const e2e = readFileSync('e2e/journey.spec.ts', 'utf8');
	expect(e2e).toContain("test('fresh traveler never sees a checkout before level 3'");
	expect(e2e).toContain("name: 'Level 1 · Traveler'");
	expect(e2e).toContain('toHaveCount(0)');
});
