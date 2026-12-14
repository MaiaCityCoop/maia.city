// I-147, I-451: the one client for the zone maia.city at Hetzner: the mail records Postmark's sync
// sets, and the site's own records, kept as code in SITE. The Hetzner Cloud DNS API where the zone
// is there, else the legacy dns.hetzner.com API (whichever answers). Errors carry only the status:
// a body could echo what we sent.
import { ZONE } from './postmark-state';

export type DnsRecord = { name: string; type: 'TXT' | 'CNAME' | 'MX'; value: string };
export type Dns = {
	api: 'cloud' | 'legacy';
	list(): Promise<DnsRecord[]>;
	set(record: DnsRecord): Promise<void>;
};
/** Every value of one name and type. */
export type RecordSet = { name: string; type: 'A' | 'AAAA' | 'CNAME'; values: string[] };
export type Zone = Dns & {
	sets(): Promise<RecordSet[]>;
	replace(set: RecordSet): Promise<void>;
	remove(set: Pick<RecordSet, 'name' | 'type'>): Promise<void>;
};

const PAGES = 'maiacitycoop.github.io.';
/** The apex on GitHub Pages, which sends www there; next's own Pages site; live's API on Neon. */
export const SITE: RecordSet[] = [
	{ name: '@', type: 'A', values: [108, 109, 110, 111].map((n) => `185.199.${n}.153`) },
	{ name: '@', type: 'AAAA', values: [0, 1, 2, 3].map((n) => `2606:50c0:800${n}::153`) },
	{ name: 'www', type: 'CNAME', values: [PAGES] },
	{ name: 'next', type: 'CNAME', values: [PAGES] },
	{ name: 'api', type: 'CNAME', values: ['fn-custom-domains.eu-central-1.aws.neon.tech.'] }
];

const same = (a: Pick<RecordSet, 'name' | 'type'>, b: Pick<RecordSet, 'name' | 'type'>) =>
	a.name === b.name && a.type === b.type;
const valuesOf = (s: RecordSet) =>
	s.values
		.map((v) => v.replace(/\.$/, '').toLowerCase())
		.sort()
		.join(', ');

/** What differs from SITE. An address beside a wanted CNAME goes first: DNS refuses both. */
export function planSite(current: RecordSet[], want = SITE) {
	const replace = want.filter(
		(w) => !current.some((c) => same(c, w) && valuesOf(c) === valuesOf(w))
	);
	const aliased = new Set(want.filter((w) => w.type === 'CNAME').map((w) => w.name));
	const remove = current.filter((c) => c.type !== 'CNAME' && aliased.has(c.name));
	return { remove, replace };
}

/** Shows the drift, or with apply writes it. Every other record in the zone stays. */
export async function syncSite(zone: Zone, apply: boolean, log: (line: string) => void) {
	const { remove, replace } = planSite(await zone.sets());
	for (const s of remove) {
		log(`remove ${s.name} ${s.type} (${valuesOf(s)})`);
		if (apply) await zone.remove(s);
	}
	for (const s of replace) {
		log(`set ${s.name} ${s.type} to ${valuesOf(s)}`);
		if (apply) await zone.replace(s);
	}
	return remove.length + replace.length;
}

/** Hetzner wants TXT values quoted in strings of at most 255 characters and hosts with a dot. */
export function hetznerValue(r: DnsRecord) {
	if (r.type === 'TXT') return (r.value.match(/.{1,255}/g) ?? ['']).map((c) => `"${c}"`).join(' ');
	return r.value.endsWith('.') ? r.value : `${r.value}.`;
}

type Fetch = typeof fetch;
type Json = Record<string, unknown> & { [k: string]: never | unknown };

/** Hetzner DNS: the Cloud API where the zone is there, else the legacy dns.hetzner.com API. */
export async function hetznerDns(token: string, go: Fetch = fetch): Promise<Zone> {
	const call = async (url: string, init: RequestInit, auth: Record<string, string>) => {
		const res = await go(url, {
			...init,
			headers: { ...auth, 'content-type': 'application/json' }
		});
		// Only the status: an error body could echo what we sent.
		if (!res.ok)
			throw new Error(`hetzner ${init.method ?? 'GET'} ${new URL(url).pathname}: ${res.status}`);
		const text = await res.text();
		return (text ? JSON.parse(text) : {}) as Json;
	};
	const cloud = (path: string, init: RequestInit = {}) =>
		call(`https://api.hetzner.cloud/v1${path}`, init, { authorization: `Bearer ${token}` });
	const zones = await cloud(`/zones?name=${ZONE}`).catch((e: unknown) => {
		console.warn(`hetzner: the zone list could not be read: ${e instanceof Error ? e.message : e}`);
		return null;
	});
	const zid = (zones?.zones as { id: number }[] | undefined)?.[0]?.id;
	if (zid) return cloudDns(zid, cloud);
	const legacy = (path: string, init: RequestInit = {}) =>
		call(`https://dns.hetzner.com/api/v1${path}`, init, { 'Auth-API-Token': token });
	const lz = ((await legacy(`/zones?name=${ZONE}`)).zones as { id: string }[] | undefined)?.[0]?.id;
	if (!lz) throw new Error(`zone ${ZONE} not found with this token`);
	return legacyDns(lz, legacy);
}

type Call = (path: string, init?: RequestInit) => Promise<Json>;
type Row = { name: string; type: string; value: string };
const ours = (t: string): t is DnsRecord['type'] => t === 'TXT' || t === 'CNAME' || t === 'MX';
const site = (t: string): t is RecordSet['type'] => t === 'A' || t === 'AAAA' || t === 'CNAME';

/** Both APIs' rows, as the mail records and as the site's record sets. */
function views(rows: () => Promise<Row[]>) {
	return {
		list: async () =>
			(await rows()).flatMap(({ name, type, value }) =>
				ours(type) ? [{ name, type, value }] : []
			),
		sets: async () => {
			const sets: RecordSet[] = [];
			for (const { name, type, value } of await rows()) {
				if (!site(type)) continue;
				const have = sets.find((s) => same(s, { name, type }));
				if (have) have.values.push(value);
				else sets.push({ name, type, values: [value] });
			}
			return sets;
		}
	};
}

function cloudDns(zid: number, cloud: Call): Zone {
	type RRSet = { name: string; type: string; records: { value: string }[] };
	const put = async (name: string, type: string, values: string[]) => {
		const records = values.map((value) => ({ value }));
		const path = `/zones/${zid}/rrsets/${name}/${type}`;
		const exists = await cloud(path).then(
			() => true,
			() => false
		);
		if (exists)
			await cloud(`${path}/actions/set_records`, {
				method: 'POST',
				body: JSON.stringify({ records })
			});
		else
			await cloud(`/zones/${zid}/rrsets`, {
				method: 'POST',
				body: JSON.stringify({ name, type, ttl: 300, records })
			});
	};
	return {
		api: 'cloud',
		...views(async () => {
			const r = (await cloud(`/zones/${zid}/rrsets?per_page=100`)).rrsets as RRSet[];
			return r.flatMap((s) =>
				s.records.map((x) => ({ name: s.name, type: s.type, value: x.value }))
			);
		}),
		set: (r) => put(r.name, r.type, [hetznerValue(r)]),
		replace: (s) => put(s.name, s.type, s.values),
		remove: async (s) =>
			void (await cloud(`/zones/${zid}/rrsets/${s.name}/${s.type}`, { method: 'DELETE' }))
	};
}

function legacyDns(zone: string, legacy: Call): Zone {
	const rows = async () =>
		(await legacy(`/records?zone_id=${zone}`)).records as (Row & { id: string })[];
	const drop = (id: string) => legacy(`/records/${id}`, { method: 'DELETE' });
	/** Writes the values over what is there; answers the rows left over. */
	const put = async (
		name: string,
		type: RecordSet['type'] | DnsRecord['type'],
		values: string[]
	) => {
		const old = (await rows()).filter((x) => x.name === name && x.type === type);
		for (const [i, value] of values.entries()) {
			const body = JSON.stringify({ zone_id: zone, type, name, value, ttl: 300 });
			const at = old[i];
			if (at) await legacy(`/records/${at.id}`, { method: 'PUT', body });
			else await legacy(`/records`, { method: 'POST', body });
		}
		return old.slice(values.length);
	};
	return {
		api: 'legacy',
		...views(rows),
		set: async (r) => void (await put(r.name, r.type, [hetznerValue(r)])),
		replace: async (s) => {
			for (const x of await put(s.name, s.type, s.values)) await drop(x.id);
		},
		remove: async (s) => {
			for (const x of await rows()) if (x.name === s.name && x.type === s.type) await drop(x.id);
		}
	};
}

// bun scripts/hetzner-dns.ts [--apply]   without --apply it only shows the drift
if (import.meta.main) {
	const token = process.env.HETZNER_API_KEY;
	if (!token) throw new Error('HETZNER_API_KEY is not set');
	const apply = process.argv.includes('--apply');
	const zone = await hetznerDns(token);
	for (const s of await zone.sets()) console.log(`${s.name} ${s.type} ${s.values.join(', ')}`);
	const n = await syncSite(zone, apply, console.log);
	console.log(`${n} change(s) ${apply ? 'applied' : 'found; pass --apply to write them'}`);
}
