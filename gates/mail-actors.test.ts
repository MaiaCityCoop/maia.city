// G (I-262) Mail runs on actors: every mail flow a mail actor, its delay a timer, Postmark's events
// as messages. Mail is the first real flow on the engine (I-261), so it proves it end to end:
//   - every flow of api/mail/flows.ts is an actor kind mail.<flow> the engine runs, declared as plain
//     data (states, transitions, messages, the postmark adapter) and shown by mail.flows;
//   - a flow's trigger is a request message checked by its guards (a valid address, the template's
//     values): a bad one is refused and nothing is sent;
//   - a flow's delay is a timer: the request waits as a due message to itself, then sends;
//   - sending is an effect through the postmark adapter of the one outbox, whose answer (sent, with
//     Postmark's id) comes back to the actor; each step is a record in the one trace;
//   - Postmark's events come back as messages and move the state forward only (a bounce is not undone
//     by an open), each once;
//   - the state lives only in the actor: mail_message keeps the copy, its status is inbound mail's;
//   - no mail is sent outside an actor: the callers trigger flows, and only the adapter sends.
import { expect, test } from 'bun:test';
import { readFileSync, readdirSync } from 'node:fs';
import { ada, useApp } from '../test/helpers/app';

const { run, sql } = useApp('mail-actors');
const root = new URL('../', import.meta.url).pathname;
const read = (path: string) => readFileSync(root + path, 'utf8');
const sam = { ...ada, id: 'u-sam', agent: false, client: undefined };
const TOKEN = 'server-token-for-the-mail-actors-gate';

const mail = () => import('../api/mail');
const actors = () => import('../api/mail/actors');

async function event(body: Record<string, unknown>) {
	const { postmarkWebhook } = await import('../api/routes/postmark');
	const { postmarkWebhookAuth } = await import('../api/postmark-webhook');
	const { Username, Password } = postmarkWebhookAuth(TOKEN);
	const before = process.env.POSTMARK_SERVER_TOKEN;
	process.env.POSTMARK_SERVER_TOKEN = TOKEN;
	try {
		const res = await postmarkWebhook.request('/', {
			method: 'POST',
			headers: {
				'content-type': 'application/json',
				authorization: `Basic ${Buffer.from(`${Username}:${Password}`).toString('base64')}`
			},
			body: JSON.stringify(body)
		});
		return res.json();
	} finally {
		if (before === undefined) delete process.env.POSTMARK_SERVER_TOKEN;
		else process.env.POSTMARK_SERVER_TOKEN = before;
	}
}

test('every flow is a mail actor the engine runs, declared as data and shown by mail.flows', async () => {
	const { FLOWS } = await import('../api/mail/flows');
	await actors();
	const kinds = await run('actor.kinds', {}, sam);
	for (const name of Object.keys(FLOWS)) {
		const d = kinds.find((k: { kind: string }) => k.kind === `mail.${name}`);
		expect(d, name).toBeDefined();
		expect(d.initial).toBe('idle');
		expect(d.effects).toEqual(['postmark']);
		expect(Object.keys(d.messages).sort()).toEqual(['due', 'postmark', 'request', 'sent']);
		for (const s of ['waiting', 'sending', 'sent', 'delivered', 'bounced', 'failed'])
			expect(d.states).toContain(s);
	}
	const { flows } = await run('mail.flows', {}, sam);
	for (const f of flows) expect(f.actor?.kind).toBe(`mail.${f.name}`);
});

test('a trigger runs the flow: guards, effect through the postmark adapter, its answer, one trace', async () => {
	const m = await mail();
	const { getAdapters } = await import('../api/adapters');
	const { contextFor } = await import('../api/ops');
	const ctx = contextFor(sam as never);
	const before = m.outbox().length;
	const id = await m.startMail(
		ctx,
		'level-2',
		'tom@example.org',
		{ name: 'Tom' },
		{ userId: 'u-tom' }
	);
	expect(m.outbox().length).toBe(before + 1);
	expect(m.outbox().at(-1)).toMatchObject({ to: 'tom@example.org', flow: 'level-2' });

	const got = await run('actor.get', { kind: 'mail.level-2', key: id }, sam);
	expect(got.state).toBe('sent');
	expect(got.steps.map((s: { type: string }) => s.type).reverse()).toEqual(['request', 'sent']);
	const [effect] = got.steps.at(-1).effects;
	expect(effect).toMatchObject({ adapter: 'postmark', kind: 'mail', key: `mail:${id}` });
	const sentRows = await sql(`SELECT adapter FROM forge_outbox WHERE key = $1`, [`mail:${id}`]);
	expect(sentRows).toEqual([{ adapter: 'postmark' }]);

	// The copy is kept under the mail's id; its status is the actor's state, not a column of its own.
	const [row] = await getAdapters().db.query<{ status: string | null }>(
		'SELECT status FROM mail_message WHERE id = $1',
		[id]
	);
	expect(row?.status).toBeNull();
	expect(await run('mail.get', { id }, sam)).toMatchObject({ status: 'sent', flow: 'level-2' });

	// A guard refuses a bad trigger: nothing is queued, nothing sent.
	await expect(
		run(
			'actor.send',
			{
				kind: 'mail.level-2',
				key: crypto.randomUUID(),
				type: 'request',
				payload: { to: 'nope', values: { name: 'X' } }
			},
			sam
		)
	).rejects.toMatchObject({ status: 400 });
	expect(m.outbox().length).toBe(before + 1);
});

test('a flow with a delay waits on a timer, then sends', async () => {
	const { mailActor } = await actors();
	const { decide } = await import('../api/actors');
	const { FLOWS } = await import('../api/mail/flows');
	const later = mailActor('invite', { ...FLOWS.invite, delay: 3600 } as never);
	const payload = { to: 'a@example.org', values: FLOWS.invite.sample, user_id: null };
	const s = { kind: later.kind, key: 'k-1', state: 'idle', data: { postmark_id: null } };
	const waited = decide(later as never, s, { type: 'request', payload, attempt: 1, seq: 1 });
	expect(waited.state).toBe('waiting');
	expect(waited.effects).toEqual([]);
	expect(waited.send).toEqual([
		{ kind: later.kind, key: 'k-1', type: 'due', payload, delay_s: 3600 }
	]);
	const due = decide(
		later as never,
		{ ...s, state: 'waiting' },
		{
			type: 'due',
			payload,
			attempt: 1,
			seq: 2
		}
	);
	expect(due.state).toBe('sending');
	expect(due.effects.map((e) => [e.adapter, e.write.kind, e.reply])).toEqual([
		['postmark', 'mail', 'sent']
	]);
	// A refusal for good comes back as sent with rejected: the mail failed.
	const failed = decide(
		later as never,
		{ ...s, state: 'sending' },
		{
			type: 'sent',
			payload: { ok: true, rejected: 'inactive recipient' },
			attempt: 1,
			seq: 3
		}
	);
	expect(failed.state).toBe('failed');
});

test("Postmark's events come back as messages, once each, and move the state forward only", async () => {
	const m = await mail();
	const { contextFor } = await import('../api/ops');
	const id = await m.startMail(contextFor(sam as never), 'invite', 'ada@example.org', {
		inviter: 'Sam',
		expiresAt: '2026-12-11 10:00 UTC',
		url: 'https://next.maia.city/?v=journey'
	});
	await sql(`UPDATE mail_message SET postmark_id = 'pm-actor-1' WHERE id = $1`, [id]);
	const state = async () => (await run('actor.get', { kind: 'mail.invite', key: id }, sam)).state;

	const delivery = {
		RecordType: 'Delivery',
		MessageID: 'pm-actor-1',
		DeliveredAt: '2026-12-10T12:00:00Z'
	};
	expect(await event(delivery)).toEqual({ applied: true });
	expect(await event(delivery)).toEqual({ applied: false });
	expect(await state()).toBe('delivered');
	await event({
		RecordType: 'Bounce',
		ID: 3,
		MessageID: 'pm-actor-1',
		BouncedAt: '2026-12-10T12:01:00Z'
	});
	await event({ RecordType: 'Open', MessageID: 'pm-actor-1', ReceivedAt: '2026-12-10T12:02:00Z' });
	expect(await state()).toBe('bounced');

	const got = await run('actor.get', { kind: 'mail.invite', key: id }, sam);
	const postmark = got.steps.filter((s: { type: string }) => s.type === 'postmark');
	expect(postmark.map((s: { to: string }) => s.to).reverse()).toEqual([
		'delivered',
		'bounced',
		'bounced'
	]);
	const { flows } = await run('mail.flows', {}, sam);
	expect(flows.find((f: { name: string }) => f.name === 'invite').numbers).toMatchObject({
		total: 1,
		bounced: 1
	});
});

test('no mail is sent outside an actor: callers trigger flows, only the adapter sends', () => {
	const files = (dir: string): string[] =>
		readdirSync(root + dir, { withFileTypes: true }).flatMap((e) =>
			e.isDirectory()
				? files(`${dir}/${e.name}`)
				: e.name.endsWith('.ts')
					? [`${dir}/${e.name}`]
					: []
		);
	for (const f of files('api')) {
		const src = read(f);
		if (f !== 'api/mail/index.ts') expect(src, f).not.toMatch(/\.sendEmail\(|new ServerClient\(/);
		// I-325: the outbox's postmark adapter is the one place a mail is delivered.
		if (f !== 'api/outbox/postmark.ts') expect(src, f).not.toMatch(/(?<!function )\bdeliverMail\(/);
		expect(src, f).not.toMatch(/\bsendMail\(/);
	}
	expect(read('api/ops/onboarding.ts')).toMatch(/startMail\(\s*ctx,\s*'level-2'/);
	expect(read('api/ops/onboarding.ts')).toMatch(/startMail\(\s*ctx,\s*'invite'/);
	// I-335: the account system asks for the code mail through the op mail.code.
	expect(read('api/onboarding/account.ts')).toMatch(/runSystem\('accounts', 'mail\.code'/);
	expect(read('api/ops/mail-flows.ts')).toMatch(/startMail\([^;]*'email-code'/);
});
