// I-451: security gates seen failing. Each case plants what a gate must catch: the key formats this
// city holds (G-210), RedPill serving whose attestation does not verify (G-154), and a link into
// the private network for every service there is, so a new service is covered without an edit here.
import { afterAll, beforeEach, expect, mock, test } from 'bun:test';
import { on } from './helpers/measure';

process.env.API_URL ??= 'http://localhost:0';

const uuid = ['0f1e2d3c', '1a2b', '4c3d', '8e9f', '0a1b2c3d4e5f'].join('-');
const KEYS: Record<string, string> = {
	'polar-org': `const k = 'polar_oat_${'Ab3'.repeat(12)}';`,
	'polar-person': `const k = 'polar_pat_${'Ab3'.repeat(12)}';`,
	webhook: `const s = 'whsec_${'Zm9v'.repeat(8)}';`,
	'neon-api': `const k = 'napi_${'a1b2'.repeat(16)}';`,
	'neon-role': `const k = 'npg_${'a1B2'.repeat(4)}';`,
	'neon-realtime': `const k = 'nrt_live_1${'A'.repeat(43)}';`,
	'postmark-header': `h['X-Postmark-Server-Token'] = '${uuid}';`,
	'postmark-env': `POSTMARK_MAIL_KEY=${uuid}`,
	'github-app': `const k = '-----BEGIN RSA ${'PRIVATE KEY'}-----';`,
	'github-token': `const k = 'ghs_${'a1'.repeat(18)}';`
};

test('every key format this city holds is found in code and refused by the brain', async () => {
	const { holdsSecret } = await import('../api/brain/secrets');
	const files = Object.entries(KEYS).map(([name, line]) => [`api/${name}.ts`, `${line}\n`]);
	const plain = `const intent = '${uuid}'; // the postmark intent\n`;
	const r = on(
		{ ...Object.fromEntries(files), 'api/plain.ts': plain },
		'secrets-in-code',
		(cwd) => {
			Bun.spawnSync(['git', 'init', '-q'], { cwd });
			Bun.spawnSync(['git', 'add', '.'], { cwd });
		}
	);
	for (const [name, line] of Object.entries(KEYS)) {
		expect(r.log).toContain(`api/${name}.ts:1 looks like a credential`);
		expect(holdsSecret({ text: [line] }), name).toBe(true);
	}
	expect(r.count).toBe(files.length);
	expect(holdsSecret(plain)).toBe(false);
});

const sent: string[] = [];
let closed = 0;
mock.module('@phala/aci-verifier/runtime', () => ({
	connectAci: async () => ({
		baseURL: 'https://tee.test/v1',
		identity: {
			expiresAt: Date.now() + 60_000,
			transcript: { verdict: { verified: false, line: 'NOT VERIFIED' } }
		},
		fetch: async (url: string) => {
			sent.push(url);
			return Response.json({});
		},
		verifyReceipt: async () => ({ receiptId: 'r', transcript: { verdict: { verified: true } } }),
		refresh: async () => {},
		close: async () => void closed++
	})
}));

test('serving that does not attest is sent no memory, chat or speech', async () => {
	const { attestedEmbeddings, attestedTranscribe, getAiGateway } = await import('../api/ai');
	const was = process.env.REDPILL_API_KEY;
	process.env.REDPILL_API_KEY = 'made-up';
	try {
		const uses = [
			() => attestedEmbeddings('made-up', 'model', 2)(['memory']),
			() => getAiGateway()!.chat({ messages: [{ role: 'user', content: 'hello' }], tools: [] }),
			() => attestedTranscribe('made-up')(new Blob(['hello']), 'voice.webm')
		];
		for (const use of uses) await expect(use()).rejects.toThrow('attestation not verified');
		expect(sent).toEqual([]);
		expect(closed).toBe(uses.length);
	} finally {
		if (was === undefined) delete process.env.REDPILL_API_KEY;
		else process.env.REDPILL_API_KEY = was;
	}
});

// The same private places, in the spellings a URL parser still turns into them.
const PRIVATE = [
	'127.0.0.1',
	'2130706433',
	'0x7f.1',
	'0177.0.0.1',
	'0.0.0.0',
	'10.1.2.3',
	'100.64.0.1',
	'169.254.169.254',
	'172.31.0.1',
	'192.168.1.1',
	'[::1]',
	'[fd00:ec2::254]',
	'[fe80::1]',
	'[::ffff:169.254.169.254]',
	'[64:ff9b::a9fe:a9fe]'
];
const asked: string[] = [];
// A POST is tried once, so a refusal is not waited out.
const once = { method: 'POST' };
const transport = () => import('../api/services/transport');
beforeEach(async () => {
	asked.length = 0;
	(await transport()).useNetwork(null);
});
afterAll(async () => (await transport()).useNetwork(null));

test('no service dials a private address it is given', async () => {
	const { SERVICES, egress, useNetwork } = await transport();
	useNetwork(async (u) => {
		asked.push(u.href);
		return new Response('inside');
	});
	for (const service of Object.keys(SERVICES) as (keyof typeof SERVICES)[])
		for (const host of PRIVATE)
			for (const scheme of ['http', 'https'])
				await expect(
					egress(service, `${scheme}://${host}/`, once),
					`${service} ${host}`
				).rejects.toThrow(/not_public|may not call/);
	expect(asked).toEqual([]);
});

test('no service that follows links is led to a private address by a redirect or a name', async () => {
	const { SERVICES, egress, useNetwork } = await transport();
	const services = Object.keys(SERVICES) as (keyof typeof SERVICES)[];
	const open = services.filter((s) => SERVICES[s].hosts === 'public');
	expect(open.length).toBeGreaterThan(0);
	let reached = 0;
	const server = Bun.serve({ port: 0, fetch: () => new Response(`inside ${++reached}`) });
	try {
		for (const service of open) {
			await expect(egress(service, `http://localhost:${server.port}/`, once)).rejects.toThrow(
				'not_public'
			);
			for (const host of PRIVATE) {
				useNetwork(async (u) => {
					asked.push(u.hostname);
					return new Response(null, { status: 307, headers: { location: `http://${host}/` } });
				});
				await expect(egress(service, 'https://example.org/', once)).rejects.toThrow('not_public');
			}
			useNetwork(null);
		}
	} finally {
		await server.stop(true);
	}
	expect(new Set(asked)).toEqual(new Set(['example.org']));
	expect(reached).toBe(0);
});

test('names that only look like a Polar key are not secrets', async () => {
	const { holdsSecret } = await import('../api/brain/secrets');
	expect(holdsSecret('polar_sync_billing_products_and_webhooks')).toBe(false);
	expect(holdsSecret('polar_api_key_is_not_set_on_next')).toBe(false);
	expect(holdsSecret(`polar_oat_${'Ab3'.repeat(12)}`)).toBe(true);
});
