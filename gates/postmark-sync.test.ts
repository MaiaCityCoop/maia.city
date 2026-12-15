// G (I-147) Postmark as code, applied by CI, never by hand. Against fakes (no network): each
// environment's server (the one its own POSTMARK_MAIL_KEY belongs to; CI never creates one) gets
// tracking off, named streams and one authenticated webhook to its own environment's API; live also
// gets inbound (domain, hook with basic auth) and keeps the sending domain and the Hetzner DNS
// (DKIM TXT in quoted strings of at most 255 characters, Return-Path CNAME, MX for inbound) and
// verifies it, while other records stay. A second run changes nothing; a dry run reports the drift
// and writes nothing; duplicates of our webhook are removed; without its secrets a job skips and
// names them; no secret reaches the log. The deploy hands each environment's POSTMARK_MAIL_KEY to
// its API as POSTMARK_SERVER_TOKEN. The workflow runs only in the environment of its own branch
// (next or live; a dispatch may run dry); live writes the DNS before the inbound settings and, while Postmark
// cannot see the MX yet, sets the rest and leaves inbound to the next run. A push's sync first waits
// until its environment serves the pushed commit, since Postmark checks a webhook by calling it.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { postmarkWebhookAuth } from '../api/postmark-webhook';
import { LIVE_API_URL, NEXT_API_URL } from '../api/urls';
import { hookUrl } from '../scripts/postmark-state';
import {
	hetznerValue,
	missingSecrets,
	servedBy,
	sync,
	type Dns,
	type DnsRecord,
	type Hook,
	type Postmark,
	type ServerSettings
} from '../scripts/postmark-sync';
import { runtime, TARGETS } from '../scripts/deploy';
/** What the deploy hands the function, each secret set to <env>-test-<its name on the function>. */
const sampleRuntime = (env: 'live' | 'next') =>
	runtime(
		env,
		Object.fromEntries(
			Object.entries(TARGETS[env].secrets).map(([n, s]) => [s, `${env}-test-${n}`])
		)
	);

const MAIL_KEY = 'server-token-not-real';
const DKIM = `k=rsa;p=${'A'.repeat(400)}`;
const AUTH = postmarkWebhookAuth(MAIL_KEY);

function fakes(opts: { domain?: boolean; hooks?: Hook[] } = {}) {
	const server: ServerSettings = {
		trackOpens: true,
		trackLinks: 'HtmlAndText',
		inboundDomain: '',
		inboundHookUrl: ''
	};
	const streams = [
		{ id: 'outbound', type: 'Transactional', name: 'Default Transactional Stream' },
		{ id: 'inbound', type: 'Inbound', name: 'Default Inbound Stream' }
	];
	let hooks: Hook[] = [...(opts.hooks ?? [])];
	let next = 100;
	const made = () => ({
		id: 7,
		dkimHost: '2026abc._domainkey.maia.city',
		dkimValue: DKIM,
		returnPathCname: 'pm.mtasv.net',
		dkimVerified: false,
		returnPathVerified: false
	});
	let domain = opts.domain ? made() : null;
	const writes: string[] = [];
	const postmark: Postmark = {
		server: async () => ({ ...server, id: 42, name: 'maia.city' }),
		editServer: async (p) => (writes.push('server'), void Object.assign(server, p)),
		streams: async () => streams.map((s) => ({ ...s })),
		renameStream: async (id, name) => (
			writes.push(`stream ${id}`), void (streams.find((s) => s.id === id)!.name = name)
		),
		hooks: async () => hooks.map((h) => ({ ...h })),
		createHook: async (h) => (writes.push('hook+'), void hooks.push({ ...h, id: next++ })),
		editHook: async (id, h) => (
			writes.push('hook~'), void (hooks = hooks.map((x) => (x.id === id ? { ...h, id } : x)))
		),
		deleteHook: async (id) => (
			writes.push('hook-'), void (hooks = hooks.filter((h) => h.id !== id))
		),
		findDomain: async () => domain,
		createDomain: async () => (writes.push('domain'), (domain = made())),
		verify: async () => ({ dkim: true, returnPath: true })
	};
	const records: DnsRecord[] = [{ name: 'www', type: 'CNAME', value: 'maiacitycoop.github.io.' }];
	const dns: Dns = {
		api: 'cloud',
		list: async () => records.map((r) => ({ ...r })),
		set: async (r) => {
			writes.push(`dns ${r.name} ${r.type}`);
			const i = records.findIndex((x) => x.name === r.name && x.type === r.type);
			const row = { ...r, value: hetznerValue(r) };
			if (i >= 0) records[i] = row;
			else records.push(row);
		}
	};
	return { postmark, dns, server, streams, records, writes, hooks: () => hooks };
}

test('live: server, streams, webhook, inbound, domain and DNS match; a second run changes nothing', async () => {
	const f = fakes();
	const lines: string[] = [];
	const log = (l: string) => lines.push(l);
	const first = await sync({ env: 'live', ...f, mailKey: MAIL_KEY, log });
	expect(first.verified).toEqual({ dkim: true, returnPath: true });
	expect(f.server).toMatchObject({
		trackOpens: false,
		trackLinks: 'None',
		inboundDomain: 'maia.city'
	});
	expect(f.server.inboundHookUrl).toBe(
		`${LIVE_API_URL.replace('https://', `https://${AUTH.Username}:${AUTH.Password}@`)}/webhooks/postmark/inbound`
	);
	expect(f.streams.map((s) => s.name)).toEqual(['Transactional', 'Inbound']);
	expect(f.hooks()).toHaveLength(1);
	expect(f.hooks()[0]).toMatchObject({ stream: 'outbound', url: hookUrl('live'), auth: AUTH });
	expect(Object.values(f.hooks()[0].triggers).every((t) => t.Enabled)).toBe(true);
	expect(f.records).toContainEqual({ name: '@', type: 'MX', value: '10 inbound.postmarkapp.com.' });
	expect(f.records).toContainEqual({ name: 'pm-bounces', type: 'CNAME', value: 'pm.mtasv.net.' });
	const dkim = f.records.find((r) => r.name === '2026abc._domainkey')!;
	expect(dkim.type).toBe('TXT');
	expect(dkim.value.split('" "').every((c) => c.replace(/"/g, '').length <= 255)).toBe(true);
	expect(f.records).toContainEqual({
		name: 'www',
		type: 'CNAME',
		value: 'maiacitycoop.github.io.'
	});

	f.writes.length = 0;
	const second = await sync({ env: 'live', ...f, mailKey: MAIL_KEY, log });
	expect(second.changes).toEqual([]);
	expect(f.writes).toEqual([]);
	const all = lines.join('\n');
	expect(all).not.toContain(MAIL_KEY);
	expect(all).not.toContain(AUTH.Password);
});

test('next: its own server and webhook to the next API; no inbound, no domain, no DNS', async () => {
	const f = fakes();
	const r = await sync({ env: 'next', ...f, dns: null, mailKey: MAIL_KEY, log: () => {} });
	expect(r.verified).toBeNull();
	expect(f.server).toMatchObject({ trackOpens: false, inboundDomain: '', inboundHookUrl: '' });
	expect(f.hooks()[0]).toMatchObject({ url: `${NEXT_API_URL}/webhooks/postmark`, auth: AUTH });
	expect(f.writes.some((w) => w.startsWith('dns') || w === 'domain')).toBe(false);
});

test('a dry run reports the drift and writes nothing', async () => {
	const f = fakes({ domain: true });
	const r = await sync({ env: 'live', ...f, mailKey: MAIL_KEY, dryRun: true, log: () => {} });
	expect(r.changes.join('\n')).toMatch(
		/dns @ MX[\s\S]*server settings[\s\S]*webhook outbound created/
	);
	expect(f.writes).toEqual([]);
	expect(r.verified).toBeNull();
});

test('drifted webhooks are updated and duplicates to our URL removed; others stay', async () => {
	const stale: Hook = {
		id: 1,
		stream: 'outbound',
		url: hookUrl('live'),
		auth: null,
		triggers: { Delivery: { Enabled: true } }
	};
	const twin: Hook = { ...stale, id: 2 };
	const theirs: Hook = { ...stale, id: 3, url: 'https://elsewhere.example/hook' };
	const f = fakes({ domain: true, hooks: [stale, twin, theirs] });
	await sync({ env: 'live', ...f, mailKey: MAIL_KEY, log: () => {} });
	expect(
		f
			.hooks()
			.map((h) => h.id)
			.sort()
	).toEqual([1, 3]);
	expect(f.hooks().find((h) => h.id === 1)!.auth).toEqual(AUTH);
});

test('without its secrets a job skips and names them; CI never creates a server', () => {
	expect(missingSecrets('next', {})).toEqual(['POSTMARK_MAIL_KEY']);
	expect(missingSecrets('live', { POSTMARK_MAIL_KEY: 'x' })).toEqual([
		'POSTMARK_API_KEY',
		'HETZNER_API_KEY'
	]);
	const proc = Bun.spawnSync(['bun', 'scripts/postmark-sync.ts', '--env=live'], {
		env: { PATH: process.env.PATH ?? '' }
	});
	expect(proc.exitCode).toBe(0);
	expect(proc.stdout.toString()).toMatch(
		/skip live: .*POSTMARK_MAIL_KEY, POSTMARK_API_KEY, HETZNER_API_KEY/
	);
	expect(readFileSync('scripts/postmark-sync.ts', 'utf8')).not.toMatch(/createServer/);
});

test('CI wires it per environment; the deploy passes its environment mail key', () => {
	const wf = readFileSync('.github/workflows/postmark.yml', 'utf8');
	// Dispatched from main for one environment; it runs in that GitHub environment.
	expect(wf).toMatch(/options: \[next, live\]/);
	expect(wf).toMatch(/environment: \$\{\{ inputs\.env \}\}/);
	expect(wf).not.toMatch(/schedule:/);
	expect(wf).not.toMatch(/matrix/);
	for (const s of ['POSTMARK_API_KEY', 'POSTMARK_MAIL_KEY', 'HETZNER_API_KEY'])
		expect(wf).toContain(`\${{ secrets.${s} }}`);
	expect(wf).toMatch(/--dry-run/);
	for (const target of ['next', 'live'] as const)
		expect(sampleRuntime(target).POSTMARK_SERVER_TOKEN).toBe(
			target + '-test-POSTMARK_SERVER_TOKEN'
		);
	expect(readFileSync('neon.ts', 'utf8')).toMatch(
		/POSTMARK_SERVER_TOKEN: \{ value: process\.env\.POSTMARK_SERVER_TOKEN/
	);
});

test('live writes the DNS before the inbound settings, and waits for the MX without failing', async () => {
	const f = fakes();
	const order: string[] = [];
	const edit = f.postmark.editServer;
	let seenMx = false;
	f.postmark.editServer = async (p) => {
		order.push(`server ${Object.keys(p).join(',')}`);
		if ('inboundDomain' in p && !seenMx)
			throw Object.assign(new Error('no MX'), { code: 610, statusCode: 422 });
		return edit(p);
	};
	const set = f.dns.set;
	f.dns.set = async (r) => (order.push(`dns ${r.type}`), set(r));
	const lines: string[] = [];
	await sync({ env: 'live', ...f, mailKey: MAIL_KEY, log: (l) => lines.push(l) });
	expect(order.indexOf('dns MX')).toBeLessThan(order.findIndex((o) => o.startsWith('server')));
	expect(f.server).toMatchObject({ trackOpens: false, trackLinks: 'None', inboundDomain: '' });
	expect(lines.join('\n')).toMatch(/inbound waits/);
	seenMx = true;
	await sync({ env: 'live', ...f, mailKey: MAIL_KEY, log: () => {} });
	expect(f.server.inboundDomain).toBe('maia.city');
});

test('a push waits until its environment serves the commit before syncing', async () => {
	const served = ['old', 'old', 'abc1234def'];
	const asked: string[] = [];
	const fetch = (async (url: string) => {
		asked.push(url);
		return { json: async () => ({ commit: served.shift() }) };
	}) as unknown as typeof globalThis.fetch;
	const lines: string[] = [];
	await servedBy('next', 'abc1234def', { fetch, sleep: async () => {}, log: (l) => lines.push(l) });
	expect(asked).toEqual(Array(3).fill(`${NEXT_API_URL}/health`));
	expect(lines).toEqual(['waiting: next serves old yet', 'waiting: next serves old yet']);
	const main = readFileSync('scripts/postmark-sync.ts', 'utf8');
	expect(main).toMatch(
		/if \(process\.env\.GITHUB_SHA && !dryRun\) await servedBy\(env, process\.env\.GITHUB_SHA\)/
	);
});
