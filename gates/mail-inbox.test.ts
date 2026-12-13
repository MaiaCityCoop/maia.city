// G (I-148) Every mail lands in Postgres: an admin-only inbox, Postmark events and inbound.
// Decided with Samuel 2026-12-08: every mail Maia City sends goes through the one mail module,
// which keeps it in mail_message (live redacts the one-time code in the stored copy; next keeps
// it, since its sandbox server never delivers); Postmark's webhooks (basic auth derived from the
// server token, I-147) add events, applied once, rolled up onto the message's status, and
// inbound mail as direction in. Only a person who is an admin reads mail: a traveler, a citizen
// and an agent token are refused every mail op. The Inbox view is admin only, read-only, its own
// chunk. Nothing leaves the process: without a token mail stays in the outbox. I-262: a mail is
// sent by its flow's actor, and its status is that actor's state, moved by Postmark's events.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { ada, useBrain } from '../test/helpers/brain';
import { mailOps } from '../api/ops/mail';

const { run, sql } = useBrain('mail-inbox');
const root = new URL('../', import.meta.url).pathname;
const read = (path: string) => readFileSync(root + path, 'utf8');

const person = (id: string, role: 'admin' | 'traveler') => ({
	...ada,
	id,
	name: id,
	role,
	liveRole: role,
	agent: false,
	client: undefined,
	email: null
});
const sam = person('u-sam', 'admin');
const tom = person('u-tom', 'traveler');
const cid = person('u-cid', 'traveler');
const agent = { ...ada, role: 'admin', agent: true };

const mail = () => import('../api/mail');
const TOKEN = 'server-token-for-the-gate';

/** Calls the webhook route with the given Authorization (and a server token set, unless none). */
async function hook(
	path: string,
	body: unknown,
	auth: string | null,
	token: string | null = TOKEN
) {
	const { postmarkWebhook } = await import('../api/routes/postmark');
	const before = process.env.POSTMARK_SERVER_TOKEN;
	if (token) process.env.POSTMARK_SERVER_TOKEN = token;
	else delete process.env.POSTMARK_SERVER_TOKEN;
	try {
		const res = await postmarkWebhook.request(path, {
			method: 'POST',
			headers: { 'content-type': 'application/json', ...(auth && { authorization: auth }) },
			body: JSON.stringify(body)
		});
		return { status: res.status, body: await res.json() };
	} finally {
		if (before === undefined) delete process.env.POSTMARK_SERVER_TOKEN;
		else process.env.POSTMARK_SERVER_TOKEN = before;
	}
}
async function basic(token = TOKEN) {
	const { postmarkWebhookAuth } = await import('../api/postmark-webhook');
	const { Username, Password } = postmarkWebhookAuth(token);
	return `Basic ${Buffer.from(`${Username}:${Password}`).toString('base64')}`;
}

test('every mail op is a person admin’s: travelers, citizens and agent tokens get 403', async () => {
	const names = mailOps.map((o) => o.name).sort();
	expect(names).toEqual(['mail.get', 'mail.list']);
	// I-173: each needs a human-only capability that only the admin group grants.
	const { declared, matrix } = await import('../api/access');
	const capabilities = declared();
	for (const o of mailOps) {
		const cap = o.capability ?? o.name;
		expect(capabilities[cap]!.humanOnly).toBe(true);
		const holders = Object.entries(matrix()).filter(([, cs]) => cs.includes(cap));
		expect(holders.map(([g]) => g)).toEqual(['admin']);
	}
	await sql(
		`INSERT INTO billing_citizen (user_id, subscription_id, product_key, status, current_period_end,
		   cancel_at_period_end) VALUES ('u-cid', 'sub-cid', 'maia-citizen', 'active', '2027-01-08', false)`
	);
	const id = '00000000-0000-4000-8000-000000000001';
	for (const who of [tom, cid, agent]) {
		await expect(run('mail.list', {}, who)).rejects.toMatchObject({ status: 403 });
		await expect(run('mail.get', { id }, who)).rejects.toMatchObject({ status: 403 });
	}
	expect(await run('mail.list', {}, sam)).toHaveProperty('mails');
});

test('a sent mail is kept with its flow and user; the stored code is redacted on live', async () => {
	const m = await mail();
	const { contextFor } = await import('../api/ops');
	await m.startMail(
		contextFor(sam as never),
		'level-2',
		'tom@example.org',
		{ name: 'Tom' },
		{
			userId: 'u-tom'
		}
	);
	const { mails } = await run('mail.list', { direction: 'out' }, sam);
	const kept = mails.find((x: { to: string }) => x.to === 'tom@example.org');
	expect(kept).toMatchObject({ direction: 'out', flow: 'level-2', status: 'sent' });
	const full = await run('mail.get', { id: kept.id }, sam);
	expect(full).toMatchObject({ user_id: 'u-tom', template: 'level2' });
	expect(full.text).toMatch(/level 2/);

	// Live stores the code mail without its code; next keeps it for testers (its sandbox never delivers).
	const live = m.storedCopy('otp', { otp: '424242' }, false);
	expect(live.subject + live.text).not.toContain('424242');
	expect(live.text).toContain('[code redacted]');
	expect(m.storedCopy('otp', { otp: '424242' }, true).text).toContain('424242');
	expect(read('api/config.ts')).toMatch(/keepCodes: env !== 'live'/);
	expect(read('api/mail/index.ts')).toMatch(/storedCopy\([^)]*config\.mail\.keepCodes\)/);
});

test('Postmark webhooks without its basic auth are refused, and nothing is stored', async () => {
	const event = { RecordType: 'Delivery', MessageID: 'pm-x', DeliveredAt: '2026-12-08T12:00:00Z' };
	expect((await hook('/', event, null)).status).toBe(401);
	expect((await hook('/', event, await basic('another-token'))).status).toBe(401);
	expect((await hook('/', event, await basic(), null)).status).toBe(401);
	expect((await hook('/inbound', { MessageID: 'in-x' }, null)).status).toBe(401);
	expect(await sql(`SELECT 1 FROM mail_event WHERE postmark_id = 'pm-x'`)).toEqual([]);
	expect(await sql(`SELECT 1 FROM mail_message WHERE postmark_id = 'in-x'`)).toEqual([]);
});

test('an event applies once and rolls its status up; a bounce is not undone by an open', async () => {
	const { contextFor } = await import('../api/ops');
	const id = await (await mail()).startMail(contextFor(sam as never), 'invite', 'ada@example.org', {
		inviter: 'Sam',
		expiresAt: '2026-12-09 12:00 UTC',
		url: 'https://next.maia.city/?v=journey'
	});
	await sql(`UPDATE mail_message SET postmark_id = 'pm-1' WHERE id = $1`, [id]);
	const status = async () => (await run('mail.get', { id }, sam)).status;
	const auth = await basic();
	const delivery = {
		RecordType: 'Delivery',
		MessageID: 'pm-1',
		DeliveredAt: '2026-12-08T12:00:00Z'
	};
	expect((await hook('/', delivery, auth)).body).toEqual({ applied: true });
	expect((await hook('/', delivery, auth)).body).toEqual({ applied: false });
	expect(await sql(`SELECT 1 FROM mail_event WHERE postmark_id = 'pm-1'`)).toHaveLength(1);
	expect(await status()).toBe('delivered');

	const bounce = {
		RecordType: 'Bounce',
		ID: 7,
		MessageID: 'pm-1',
		Type: 'HardBounce',
		BouncedAt: '2026-12-08T12:01:00Z'
	};
	await hook('/', bounce, auth);
	await hook(
		'/',
		{ RecordType: 'Open', MessageID: 'pm-1', ReceivedAt: '2026-12-08T12:02:00Z' },
		auth
	);
	expect(await status()).toBe('bounced');
	const full = await run('mail.get', { id }, sam);
	expect(full.events.map((e: { type: string }) => e.type)).toEqual(['Delivery', 'Bounce', 'Open']);
});

test('inbound mail is stored once as direction in, attachments as metadata only', async () => {
	const inbound = {
		MessageID: 'in-1',
		From: 'eve@example.org',
		To: 'hello@maia.city',
		OriginalRecipient: 'hello@maia.city',
		Subject: 'Hello',
		TextBody: 'Hi Maia City',
		HtmlBody: '<p>Hi Maia City</p>',
		MessageStream: 'inbound',
		Attachments: [
			{ Name: 'a.pdf', ContentType: 'application/pdf', ContentLength: 9, Content: 'QUJD' }
		]
	};
	const auth = await basic();
	expect((await hook('/inbound', inbound, auth)).body).toEqual({ stored: true });
	expect((await hook('/inbound', inbound, auth)).body).toEqual({ stored: false });
	const { mails } = await run('mail.list', { direction: 'in' }, sam);
	expect(mails).toHaveLength(1);
	expect(mails[0]).toMatchObject({ from: 'eve@example.org', subject: 'Hello', status: 'received' });
	const full = await run('mail.get', { id: mails[0].id }, sam);
	expect(full.text).toBe('Hi Maia City');
	expect(full.attachments).toEqual([{ name: 'a.pdf', type: 'application/pdf', size: 9 }]);
	expect(JSON.stringify(full)).not.toContain('QUJD');
});

test('the Inbox is the admins’ alone, read-only and its own chunk', async () => {
	const page = read('src/routes/+page.svelte');
	// I-154: no tab bar; the Inbox is an admins' app in the registry, opened from its Dashboard tile.
	const { appsFor } = await import('../src/lib/apps');
	expect(appsFor('admin').find((a) => a.view === 'inbox')?.title).toBe('Inbox');
	expect(appsFor('traveler').map((a) => a.view)).not.toContain('inbox');
	const traveler = page.slice(
		page.indexOf('{:else if me && !isAdmin}'),
		page.indexOf('{:else if me}')
	);
	expect(traveler).not.toMatch(/inbox/i);
	expect(page).toMatch(/import\('#lib\/Inbox\.svelte'\)/);
	expect(page).not.toMatch(/import \w+ from '#lib\/Inbox\.svelte'/);
	const inbox = read('src/lib/Inbox.svelte');
	const ops = [...inbox.matchAll(/op<[^>]*>\(\s*'([a-z_.]+)'/g)].map((m) => m[1]);
	expect([...new Set(ops)].sort()).toEqual(['mail.get', 'mail.list']);
	expect(inbox).not.toMatch(/<(input|textarea|select|form)\b|contenteditable|\{@html/);
	expect(read('src/lib/Dashboard.svelte')).toContain('onGo(app.view)');
});
