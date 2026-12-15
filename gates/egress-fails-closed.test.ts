// I-398 (a slice of I-382): the transport fails closed. No host passes an allow-list by its TLD
// (.invalid) and no data: URL passes one; a test answers egress by injecting a network
// (useNetwork), never by swapping globalThis.fetch, which the transport does not read; and the
// service SDKs send through egress(): Postmark's HTTP API is called directly, Polar's client's
// requests are carried by egress('polar', ...).
import { afterEach, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { useLocal } from '../test/helpers/local';
import { allowed, egress, SERVICES, useNetwork } from '../api/services/transport';

const { sql } = useLocal('gate-egress-fails-closed');

type Seen = { url: string; method: string; headers: Headers; body: string | null };

/** A network that records every request and answers with reply. */
function network(reply: (url: URL) => Response = () => Response.json({})) {
	const seen: Seen[] = [];
	useNetwork(async (url, init) => {
		seen.push({
			url: url.href,
			method: (init.method ?? 'GET').toUpperCase(),
			headers: new Headers(init.headers),
			body: typeof init.body === 'string' ? init.body : null
		});
		return reply(url);
	});
	return seen;
}

const realFetch = globalThis.fetch;
afterEach(() => {
	useNetwork(null);
	globalThis.fetch = realFetch;
	delete process.env.POSTMARK_SERVER_TOKEN;
	delete process.env.POLAR_API_KEY;
});

test('no declared service lets a .invalid host through, and no service a data: URL', async () => {
	for (const name of Object.keys(SERVICES) as (keyof typeof SERVICES)[]) {
		expect(allowed(name, new URL('data:application/pdf;base64,JVBERg==')), name).toBe(false);
		// A 'public' service takes any name and checks the address it resolves to as it dials.
		if (SERVICES[name].hosts === 'public') continue;
		expect(allowed(name, new URL('https://zernio.invalid/v2/posts')), name).toBe(false);
		expect(allowed(name, new URL(`https://${SERVICES[name].hosts[0]}.invalid/`)), name).toBe(false);
	}
	const seen = network();
	await expect(egress('zernio', 'https://zernio.invalid/v2/posts')).rejects.toThrow('may not call');
	await expect(egress('polarFiles', 'data:application/pdf;base64,JVBERg==')).rejects.toThrow(
		'may not call'
	);
	expect(seen).toEqual([]);
});

test('the transport never reads globalThis.fetch: a test injects a network', async () => {
	let swapped = 0;
	globalThis.fetch = (async () => {
		swapped++;
		return new Response('swapped');
	}) as unknown as typeof fetch;
	const seen = network(() => new Response('injected'));
	const res = await egress('postmark', 'https://api.postmarkapp.com/repos/a/b');
	expect(await res.text()).toBe('injected');
	expect(seen.map((s) => s.url)).toEqual(['https://api.postmarkapp.com/repos/a/b']);
	expect(swapped).toBe(0);
	expect(readFileSync('api/services/transport.ts', 'utf8')).not.toMatch(/globalThis\.fetch/);
});

test("Postmark: a mail is one POST to Postmark's API through egress, never its SDK", async () => {
	process.env.POSTMARK_SERVER_TOKEN = 'made-up-server-token';
	const seen = network(() => Response.json({ MessageID: 'pm-1', ErrorCode: 0 }));
	const { deliverMail } = await import('../api/mail');
	const id = crypto.randomUUID();
	const sent = await deliverMail({
		id,
		flow: 'email-code',
		to: 'someone@example.org',
		values: { otp: '123456' },
		user_id: null
	});
	expect(sent).toEqual({ postmark_id: 'pm-1' });
	expect(seen).toHaveLength(1);
	expect(seen[0].url).toBe('https://api.postmarkapp.com/email');
	expect(seen[0].method).toBe('POST');
	expect(seen[0].headers.get('x-postmark-server-token')).toBe('made-up-server-token');
	expect(JSON.parse(seen[0].body ?? '{}')).toMatchObject({
		To: 'someone@example.org',
		Tag: 'email-code',
		TrackOpens: false
	});
	expect(await sql('SELECT postmark_id FROM mail_message WHERE id = $1', [id])).toEqual([
		{ postmark_id: 'pm-1' }
	]);

	// An address Postmark refuses for good is answered, not retried; a failure it may get over throws.
	network(() => Response.json({ ErrorCode: 406, Message: 'Inactive recipient' }, { status: 422 }));
	const refused = await deliverMail({
		id: crypto.randomUUID(),
		flow: 'email-code',
		to: 'gone@example.org',
		values: { otp: '123456' },
		user_id: null
	});
	expect(refused).toEqual({ postmark_id: null, rejected: 'Inactive recipient' });
	network(() => new Response('busy', { status: 500 }));
	await expect(
		deliverMail({
			id: crypto.randomUUID(),
			flow: 'email-code',
			to: 'later@example.org',
			values: { otp: '123456' },
			user_id: null
		})
	).rejects.toThrow('postmark 500');

	for (const path of ['api/mail/index.ts', 'api/mail/actors.ts'])
		expect(readFileSync(path, 'utf8'), path).not.toMatch(/from 'postmark'/);
});

test("Polar: the client's requests are carried by egress('polar', ...)", async () => {
	process.env.POLAR_API_KEY = 'made-up-polar-key';
	const seen = network(() =>
		Response.json({ items: [], pagination: { total_count: 0, max_page: 1 } })
	);
	const { getPolar } = await import('../api/billing/polar');
	const polar = getPolar();
	expect(polar).not.toBeNull();
	await polar!.products.list({});
	expect(seen).toHaveLength(1);
	expect(new URL(seen[0].url).hostname).toMatch(/^(sandbox-)?api\.polar\.sh$/);
	expect(seen[0].headers.get('authorization')).toBe('Bearer made-up-polar-key');
});
