// maia.city mail passes DMARC. 2026-12-08: two level-2 codes to an iCloud address show
// Postmark 'Delivery' (accepted at 16:25 and 17:32 UTC) and never reached the inbox; maia.city had
// no _dmarc record, and iCloud and Gmail filter mail from domains without a DMARC policy. Now the
// live DNS sync keeps _dmarc.maia.city TXT next to DKIM, Return-Path and MX, as code: p=none with
// aggregate reports to dmarc@maia.city (the inbound stream, so the mail inbox) and relaxed
// alignment. Against fakes (no network): a dry run plans it and writes nothing, the sync writes it
// once, replaces a different policy, leaves other records alone, and reports whether the zone holds
// it afterwards; a missing record after the sync fails the job; next keeps no DNS.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { DMARC, wanted, ZONE } from '../scripts/postmark-state';
import {
	hasDmarc,
	hetznerValue,
	sync,
	type Dns,
	type DnsRecord,
	type Postmark
} from '../scripts/postmark-sync';

const MAIL_KEY = 'server-token-not-real';
const WANT = 'v=DMARC1; p=none; rua=mailto:dmarc@maia.city; adkim=r; aspf=r';

/** A live Postmark server already in shape, and a zone holding the given records. */
function fakes(records: DnsRecord[], opts: { dropWrites?: boolean } = {}) {
	const writes: string[] = [];
	const domain = {
		id: 7,
		dkimHost: '2026abc._domainkey.maia.city',
		dkimValue: 'k=rsa;p=AAAA',
		returnPathCname: 'pm.mtasv.net',
		dkimVerified: true,
		returnPathVerified: true
	};
	const postmark = {
		server: async () => ({
			id: 42,
			name: 'maia.city',
			trackOpens: false,
			trackLinks: 'None',
			inboundDomain: ZONE,
			inboundHookUrl: ''
		}),
		editServer: async () => void writes.push('server'),
		streams: async () => [
			{ id: 'outbound', type: 'Transactional', name: 'Transactional' },
			{ id: 'inbound', type: 'Inbound', name: 'Inbound' }
		],
		renameStream: async () => {},
		hooks: async () => [],
		createHook: async () => void writes.push('hook'),
		editHook: async () => {},
		deleteHook: async () => {},
		findDomain: async () => domain,
		createDomain: async () => domain,
		verify: async () => ({ dkim: true, returnPath: true })
	} as Postmark;
	const dns: Dns = {
		api: 'cloud',
		list: async () => records.map((r) => ({ ...r })),
		set: async (r) => {
			writes.push(`dns ${r.name} ${r.type}`);
			if (opts.dropWrites) return;
			const i = records.findIndex((x) => x.name === r.name && x.type === r.type);
			const row = { ...r, value: hetznerValue(r) };
			if (i >= 0) records[i] = row;
			else records.push(row);
		}
	};
	return { postmark, dns, records, writes };
}
const run = (f: ReturnType<typeof fakes>, dryRun = false) =>
	sync({ env: 'live', postmark: f.postmark, dns: f.dns, mailKey: MAIL_KEY, dryRun, log: () => {} });
const dmarcOf = (records: DnsRecord[]) => records.filter((r) => r.name === '_dmarc');

test('the policy is p=none with reports to dmarc@maia.city and relaxed alignment, live only', () => {
	expect(DMARC).toBe(WANT);
	expect(wanted('live').dmarc).toEqual({ name: '_dmarc', type: 'TXT', value: WANT });
	expect(wanted('next').dmarc).toBeNull();
});

test('a dry run plans the DMARC record and writes nothing', async () => {
	const f = fakes([{ name: 'www', type: 'CNAME', value: 'maiacitycoop.github.io.' }]);
	const r = await run(f, true);
	expect(r.changes).toContain('dns _dmarc TXT (cloud)');
	expect(f.writes).toEqual([]);
	expect(r.dmarc).toBeNull();
});

test('the sync writes it once, says the zone holds it, and a second run writes no DNS', async () => {
	const f = fakes([{ name: 'www', type: 'CNAME', value: 'maiacitycoop.github.io.' }]);
	const first = await run(f);
	expect(first.dmarc).toBe(true);
	expect(dmarcOf(f.records)).toEqual([{ name: '_dmarc', type: 'TXT', value: `"${WANT}"` }]);
	expect(f.records).toContainEqual({
		name: 'www',
		type: 'CNAME',
		value: 'maiacitycoop.github.io.'
	});
	f.writes.length = 0;
	const second = await run(f);
	expect(second.changes.filter((c) => c.startsWith('dns'))).toEqual([]);
	expect(f.writes.filter((w) => w.startsWith('dns'))).toEqual([]);
	expect(second.dmarc).toBe(true);
});

test('a different policy is replaced by ours', async () => {
	const f = fakes([{ name: '_dmarc', type: 'TXT', value: '"v=DMARC1; p=reject"' }]);
	await run(f);
	expect(dmarcOf(f.records)).toEqual([{ name: '_dmarc', type: 'TXT', value: `"${WANT}"` }]);
});

test('a zone that still lacks the record after the sync is reported, and fails the job', async () => {
	const f = fakes([], { dropWrites: true });
	expect((await run(f)).dmarc).toBe(false);
	expect(hasDmarc([], null)).toBeNull();
	const main = readFileSync('scripts/postmark-sync.ts', 'utf8');
	expect(main).toMatch(/r\.dmarc === false\)[\s\S]{0,200}process\.exit\(1\)/);
});
