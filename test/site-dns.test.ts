// I-451: the site's DNS records, api.maia.city's among them, are code, applied by the one Hetzner
// client. Both Hetzner APIs are faked: nothing leaves the process.
import { expect, test } from 'bun:test';
import { hetznerDns, planSite, SITE, syncSite } from '../scripts/hetzner-dns';

type Row = { id: string; name: string; type: string; value: string };
const START: Omit<Row, 'id'>[] = [
	{ name: '@', type: 'A', value: '203.0.113.1' },
	{ name: '@', type: 'MX', value: '10 inbound.postmarkapp.com.' },
	{ name: '@', type: 'TXT', value: '"v=spf1"' },
	{ name: 'www', type: 'CNAME', value: 'MaiaCityCoop.github.io' },
	{ name: 'api', type: 'A', value: '203.0.113.2' },
	...[1, 2, 3, 4, 5].map((n) => ({ name: '@', type: 'AAAA', value: `2001:db8::${n}` }))
];

/** One zone behind either of Hetzner's APIs; it refuses a CNAME beside another record, as DNS does. */
function hetzner(api: 'cloud' | 'legacy') {
	let next = 0;
	let rows: Row[] = START.map((r) => ({ ...r, id: String(next++) }));
	const writes: string[] = [];
	const add = (r: Omit<Row, 'id'>) => {
		const clash = rows.some(
			(x) => x.name === r.name && (x.type === 'CNAME' || r.type === 'CNAME') && x.type !== r.type
		);
		if (clash) throw new Error(`CNAME beside another record: ${r.name}`);
		rows.push({ ...r, id: String(next++) });
	};
	const cloud = (path: string, method: string, body: any) => {
		const [, name, type, action] = /rrsets\/([^/]+)\/([A-Z]+)(\/actions)?/.exec(path) ?? [];
		if (path.includes('/zones?')) return { zones: api === 'cloud' ? [{ id: 7 }] : [] };
		if (!name) {
			if (method === 'POST')
				for (const { value } of body.records) add({ name: body.name, type: body.type, value });
			return { rrsets: rows.map((r) => ({ ...r, records: [{ value: r.value }] })) };
		}
		if (!rows.some((r) => r.name === name && r.type === type)) return null;
		if (method === 'GET') return {};
		rows = rows.filter((r) => r.name !== name || r.type !== type);
		if (action) for (const { value } of body.records) add({ name, type: type!, value });
		return {};
	};
	const legacy = (path: string, method: string, body: any) => {
		if (path.includes('/zones?')) return { zones: [{ id: 'z' }] };
		const id = /records\/(\d+)/.exec(path)?.[1];
		if (id)
			rows =
				method === 'PUT'
					? rows.map((r) => (r.id === id ? { ...body, id } : r))
					: rows.filter((r) => r.id !== id);
		else if (method === 'POST') add(body);
		return { records: rows };
	};
	const go = async (url: string, init: RequestInit) => {
		const { hostname, pathname, search } = new URL(url);
		const method = init.method ?? 'GET';
		if (method !== 'GET') writes.push(`${method} ${pathname}`);
		const body = init.body ? JSON.parse(String(init.body)) : undefined;
		const serve = hostname === 'api.hetzner.cloud' ? cloud : legacy;
		const answer = serve(pathname + search, method, body);
		return answer ? Response.json(answer) : new Response(null, { status: 404 });
	};
	return { go: go as unknown as typeof fetch, writes, rows: () => rows };
}

test('api.maia.city is live’s API on Neon', () => {
	expect(SITE).toContainEqual({
		name: 'api',
		type: 'CNAME',
		values: [expect.stringMatching(/^fn-custom-domains\.[a-z0-9-]+\.aws\.neon\.tech\.$/)]
	});
});

test.each(['cloud', 'legacy'] as const)(
	'%s: shows, applies once and leaves other records alone',
	async (api) => {
		const f = hetzner(api);
		const zone = await hetznerDns('made-up', f.go);
		expect(zone.api).toBe(api);
		const lines: string[] = [];
		const log = (l: string) => lines.push(l);

		expect(await syncSite(zone, false, log)).toBe(5);
		expect(f.writes).toEqual([]);
		// www already points there, written without the dot and in another case.
		expect(lines.map((l) => l.split(' ').slice(0, 3).join(' '))).toEqual([
			'remove api A',
			'set @ A',
			'set @ AAAA',
			'set next CNAME',
			'set api CNAME'
		]);

		await syncSite(zone, true, log);
		expect(planSite(await zone.sets())).toEqual({ remove: [], replace: [] });
		const kept = f.rows().filter((r) => ['MX', 'TXT'].includes(r.type));
		expect(kept.map((r) => r.value)).toEqual(['10 inbound.postmarkapp.com.', '"v=spf1"']);
		f.writes.length = 0;
		expect(await syncSite(zone, true, log)).toBe(0);
		expect(f.writes).toEqual([]);
		expect(lines.join('\n')).not.toContain('made-up');
	}
);

test.each(['cloud', 'legacy'] as const)('%s: the mail sync still sets one record', async (api) => {
	const f = hetzner(api);
	const zone = await hetznerDns('made-up', f.go);
	await zone.set({ name: '_dmarc', type: 'TXT', value: 'v=DMARC1; p=reject' });
	await zone.set({ name: 'www', type: 'CNAME', value: 'example.org' });
	const listed = await zone.list();
	expect(listed).toContainEqual({ name: '_dmarc', type: 'TXT', value: '"v=DMARC1; p=reject"' });
	expect(listed.filter((r) => r.name === 'www')).toEqual([
		{ name: 'www', type: 'CNAME', value: 'example.org.' }
	]);
	expect(listed.some((r) => (r.type as string) === 'A')).toBe(false);
});
