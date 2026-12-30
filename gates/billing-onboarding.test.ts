// Onboarding: passkey traveler, email for level 2, invite, Polar, village. Decided with
// Samuel 2026-12-08: a passkey makes a traveler at level 1; a verified email (Better Auth's
// emailOTP change-email code, on the same live user, its code mailed by live) is level 2, and the
// environment sends its mock budget mail once, the first time it sees the verified email;
// level 3 is invite only, from a citizen or an admin, mailed to the invited person; the invite is
// redeemed through the Polar checkout within 24 h, with the Polar customer made by us from the
// verified email and external_id = user id; an expired invite cannot be redeemed; a citizen joins
// a village (one mock village). Levels are derived from that state, never stored. Mail goes
// through one module; without a Postmark token it lands in an in-process outbox, which this gate
// reads. Polar is a fake here; nothing leaves the process.
import { afterEach, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { ada, useApp } from '../test/helpers/app';
import { levelOf } from '../api/onboarding/levels';

const { provide, run, sql } = useApp('billing-onboarding');
const traveler = (id: string, name: string, email: string | null = null) => ({
	...ada,
	id,
	name,
	role: 'traveler',
	liveRole: 'traveler',
	agent: false,
	email
});
const tom = traveler('u-tom', 'Tom');
const tomMail = traveler('u-tom', 'Tom', 'tom@example.org');
const eve = traveler('u-eve', 'Eve', 'eve@example.org');
const ORIGIN = 'https://next.maia.city';
const NOW = new Date('2026-12-08T12:00:00Z');
const HOUR = 3_600_000;

const mail = () => import('../api/mail');

async function fakePolar(known: string[] = []) {
	const calls: [string, ...unknown[]][] = [];
	provide('polar', {
		customers: {
			getExternal: async (externalId: string) => {
				calls.push(['getExternal', externalId]);
				if (!known.includes(externalId))
					throw Object.assign(new Error('not found'), { statusCode: 404 });
				return { id: `c-${externalId}` };
			},
			create: async (body: object) => (calls.push(['customer', body]), { id: 'c-new' })
		},
		checkouts: {
			create: async (body: object) => (
				calls.push(['checkout', body]), { url: 'https://sandbox/co/1' }
			)
		}
	});
	return calls;
}
afterEach(() => provide('polar', null));

async function reset() {
	await sql(`DELETE FROM onboarding_invite`);
	await sql(`DELETE FROM village_member`);
	await sql(`UPDATE member SET email = NULL, level2_mailed_at = NULL`);
	await sql(`DELETE FROM billing_citizen`);
	await sql(`DELETE FROM billing_product`);
	await sql(
		`INSERT INTO billing_product (key, polar_id, name, amount, currency, interval, archived)
		 VALUES ('maia-citizen', 'polar-citizen', 'Maia Citizen', 3000, 'eur', 'month', false)`
	);
	(await mail()).outbox().length = 0;
}
const citizen = (user: string) =>
	sql(
		`INSERT INTO billing_citizen (user_id, polar_customer_id, subscription_id, product_key, status,
		 current_period_end, cancel_at_period_end) VALUES ($1, 'c-1', $2, 'maia-citizen', 'active', '2027-01-08', false)`,
		[user, `sub-${user}`]
	);

test('the level state machine: traveler, email, invite, citizen, village', () => {
	const none = { emailVerified: false, invite: null, citizen: false, village: null };
	const fresh = { expires_at: new Date(NOW.getTime() + HOUR).toISOString() };
	const stale = { expires_at: new Date(NOW.getTime() - HOUR).toISOString() };
	expect(levelOf(none, NOW)).toMatchObject({ level: 1, stage: 'traveler', next: 'email' });
	expect(levelOf({ ...none, invite: fresh }, NOW)).toMatchObject({ level: 1, stage: 'traveler' });
	const l2 = { ...none, emailVerified: true };
	expect(levelOf(l2, NOW)).toMatchObject({ level: 2, stage: 'verified', next: 'invite' });
	expect(levelOf({ ...l2, invite: stale }, NOW)).toMatchObject({ level: 2, stage: 'verified' });
	expect(levelOf({ ...l2, invite: fresh }, NOW)).toMatchObject({
		level: 3,
		stage: 'invited',
		next: 'pay'
	});
	expect(levelOf({ ...l2, citizen: true }, NOW)).toMatchObject({
		level: 3,
		stage: 'citizen',
		next: 'village'
	});
	expect(levelOf({ ...l2, citizen: true, village: 'v-1' }, NOW)).toMatchObject({
		level: 3,
		stage: 'villager',
		next: null
	});
});

test('a passkey traveler is at level 1; a verified email is level 2', async () => {
	await reset();
	const s = await run('onboarding.status', {}, tom);
	expect(s).toMatchObject({
		level: 1,
		stage: 'traveler',
		email: null,
		invite: null,
		village: null
	});
	expect(s.villages).toEqual([{ id: expect.any(String), name: 'Maia Prima' }]);
	expect(await run('onboarding.status', {}, tomMail)).toMatchObject({
		level: 2,
		stage: 'verified',
		email: 'tom@example.org'
	});
	// This environment's level 2 budget mail goes out once, the first time it sees the email.
	await run('onboarding.status', {}, tomMail);
	const sent = (await mail()).outbox();
	expect(sent.map((m) => [m.to, m.flow])).toEqual([['tom@example.org', 'level-2']]);
	expect(sent[0].text).toMatch(/your sign-up is done/);
	// What is parked is not promised.
	expect(sent[0].text).not.toMatch(/level|HEARTS|citizen/i);
});

test('only a citizen or an admin invites, and the invite is mailed for 24 hours', async () => {
	await reset();
	await expect(run('onboarding.invite', { email: 'eve@example.org' }, tomMail)).rejects.toThrow(
		/not_allowed/
	);
	await citizen('u-tom');
	const inv = await run('onboarding.invite', { email: 'Eve@Example.org' }, tomMail);
	const [row] = await sql(
		`SELECT invitee_email, inviter_id, EXTRACT(EPOCH FROM expires_at - created_at) AS secs
		 FROM onboarding_invite WHERE id = $1`,
		[inv.id]
	);
	expect(row).toMatchObject({ invitee_email: 'eve@example.org', inviter_id: 'u-tom' });
	expect(Number(row.secs)).toBe(86400);
	const sent = (await mail()).outbox();
	expect(sent).toHaveLength(1);
	expect(sent[0]).toMatchObject({ to: 'eve@example.org', template: 'invite' });
	expect(sent[0].text).toMatch(/Tom/);
	expect(sent[0].text).toMatch(/24 hours/);
	// The admin invites a person by their user id; their verified email must be known here.
	await expect(run('onboarding.invite', { user: 'u-nobody' }, ada)).rejects.toThrow(/no_email/);
	await expect(run('onboarding.invite', {}, ada)).rejects.toThrow();
	await run('onboarding.status', {}, eve); // Eve signs in here once: her email is known.
	await run('onboarding.invite', { user: 'u-eve' }, ada);
	const invites = (await mail()).outbox().filter((m) => m.flow === 'invite');
	expect(invites.map((m) => m.to)).toEqual(['eve@example.org', 'eve@example.org']);
	expect(await run('onboarding.status', {}, eve)).toMatchObject({ level: 3, stage: 'invited' });
});

test('redeeming: email and an invite younger than 24 h, the customer made by us', async () => {
	await reset();
	const calls = await fakePolar();
	await expect(
		run('billing.checkout', { product: 'maia-citizen', origin: ORIGIN }, tom)
	).rejects.toThrow(/email_required/);
	await expect(
		run('billing.checkout', { product: 'maia-citizen', origin: ORIGIN }, eve)
	).rejects.toThrow(/no_invite/);
	await sql(
		`INSERT INTO onboarding_invite (inviter_id, invitee_email, created_at, expires_at)
		 VALUES ('u-ada', 'eve@example.org', now() - interval '25 hours', now() - interval '1 hour')`
	);
	await expect(
		run('billing.checkout', { product: 'maia-citizen', origin: ORIGIN }, eve)
	).rejects.toThrow(/invite_expired/);
	expect(await run('onboarding.status', {}, eve)).toMatchObject({ level: 2, stage: 'verified' });
	await sql(
		`INSERT INTO onboarding_invite (inviter_id, invitee_email, created_at, expires_at)
		 VALUES ('u-ada', 'eve@example.org', now(), now() + interval '24 hours')`
	);
	expect(await run('billing.checkout', { product: 'maia-citizen', origin: ORIGIN }, eve)).toEqual({
		url: 'https://sandbox/co/1'
	});
	expect(calls).toEqual([
		['getExternal', 'u-eve'],
		['customer', { email: 'eve@example.org', external_id: 'u-eve', name: 'Eve' }],
		[
			'checkout',
			{
				products: ['polar-citizen'],
				external_customer_id: 'u-eve',
				customer_name: 'Eve',
				success_url: `${ORIGIN}/?v=game&checkout={CHECKOUT_ID}`
			}
		]
	]);
	// A customer Polar already knows is not made twice.
	const again = await fakePolar(['u-eve']);
	await run('billing.checkout', { product: 'maia-citizen', origin: ORIGIN }, eve);
	expect(again.map((c) => c[0])).toEqual(['getExternal', 'checkout']);
});

test('a citizen joins the village; no one else can', async () => {
	await reset();
	const [{ id }] = (await run('onboarding.status', {}, eve)).villages;
	await expect(run('village.join', { village: id }, eve)).rejects.toThrow(/not_citizen/);
	await citizen('u-eve');
	expect(await run('onboarding.status', {}, eve)).toMatchObject({ stage: 'citizen' });
	await run('village.join', { village: id }, eve);
	expect(await run('onboarding.status', {}, eve)).toMatchObject({
		stage: 'villager',
		village: { id, name: 'Maia Prima' }
	});
	await expect(run('village.join', { village: 'nope' }, eve)).rejects.toThrow();
});

test('the account side: verified email claims and the code mail', async () => {
	await reset();
	const a = await import('../api/onboarding/account');
	expect(a.emailClaims({ email: 'u1@passkey.invalid', emailVerified: false })).toEqual({});
	expect(a.emailClaims({ email: 'x@example.org', emailVerified: false })).toEqual({});
	expect(a.emailClaims({ email: 'x@example.org', emailVerified: true })).toEqual({
		email: 'x@example.org',
		email_verified: true
	});
	await a.sendCode({ email: 'x@example.org', otp: '123456', type: 'change-email' });
	const sent = (await mail()).outbox();
	expect(sent.map((m) => [m.to, m.flow, m.template])).toEqual([
		['x@example.org', 'email-code', 'otp']
	]);
	expect(sent[0].text).toMatch(/123456/);
	// api/auth.ts wires them: emailOTP's change-email flow on the signed-in passkey user.
	const auth = readFileSync('api/auth.ts', 'utf8');
	expect(auth).toMatch(/emailOTP\(\{[\s\S]*changeEmail: \{ enabled: true/);
	expect(auth).toMatch(/sendVerificationOTP: sendCode/);
	expect(auth).toMatch(/\.\.\.emailClaims\(user\)/);
	expect(auth).toMatch(/emailAndPassword: \{ enabled: false \}/);
	// next reads the verified email from the token.
	expect(readFileSync('api/identity.ts', 'utf8')).toMatch(/claims\.email_verified === true/);
});

test('one mail module; every mail through a named flow; Postmark only with a server token', async () => {
	const { FLOWS } = await import('../api/mail/flows');
	const { render } = await mail();
	for (const [name, f] of Object.entries(FLOWS)) {
		const r = render(f.template, f.sample as never);
		expect(r.subject.length, name).toBeGreaterThan(0);
		expect(r.text.length, name).toBeGreaterThan(0);
	}
	expect(Object.keys(FLOWS).sort()).toEqual(['email-code', 'invite', 'level-2']);
	const m = readFileSync('api/mail/index.ts', 'utf8');
	// One POST to Postmark's API through egress, never its SDK.
	expect(m).toMatch(/egress\('postmark', 'https:\/\/api\.postmarkapp\.com\/email'/);
	expect(m).not.toMatch(/from 'postmark'/);
	expect(m).toMatch(/POSTMARK_SERVER_TOKEN|config\.mail/);
	expect(readFileSync('api/mail/templates.ts', 'utf8')).toMatch(/otp[\s\S]*level2[\s\S]*invite/);
});

test('the journey view: buttons only, its own chunk; the email step is EmailLevel', () => {
	const view = readFileSync('src/lib/Journey.svelte', 'utf8');
	expect(view).not.toMatch(/<(input|textarea|select)\b|contenteditable/);
	const used = [...view.matchAll(/op<[^>]*>\(\s*'([a-z_.]+)'/g)].map((m) => m[1]);
	expect([...new Set(used)].sort()).toEqual([
		'billing.checkout',
		'onboarding.status',
		'village.join'
	]);
	expect(view).toMatch(/<EmailLevel\b/);
	const page = readFileSync('src/routes/+page.svelte', 'utf8');
	expect(page).toMatch(/import\('#lib\/Journey\.svelte'\)/);
	// The email and code fields: one component, shared by the profile and the journey.
	const level = readFileSync('src/lib/EmailLevel.svelte', 'utf8');
	expect(level).toMatch(/sendEmailCode\(email\)/);
	expect(level).toMatch(/confirmEmail\(email, code\)/);
	const api = readFileSync('src/lib/api.ts', 'utf8');
	expect(api).toMatch(/emailOtp\.requestEmailChange/);
	expect(api).toMatch(/emailOtp\.changeEmail/);
	expect(readFileSync('src/lib/Auth.svelte', 'utf8')).not.toMatch(/emailOtp/);
	expect(readFileSync('src/lib/api.ts', 'utf8')).toMatch(/emailOTPClient\(\)/);
});
