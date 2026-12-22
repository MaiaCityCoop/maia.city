// The Hetzner DNS for the zone maia.city, as much as the Postmark sync needs: list and set
// TXT, CNAME and MX records. The Hetzner Cloud DNS API where the zone is there, else the legacy
// dns.hetzner.com API (whichever answers, as scripts/hetzner-dns.sh does). Errors carry only the
// status: a body could echo what we sent.
import { ZONE } from './postmark-state';

export type DnsRecord = { name: string; type: 'TXT' | 'CNAME' | 'MX'; value: string };
export type Dns = {
	api: 'cloud' | 'legacy';
	list(): Promise<DnsRecord[]>;
	set(record: DnsRecord): Promise<void>;
};

/** Hetzner wants TXT values quoted in strings of at most 255 characters and hosts with a dot. */
export function hetznerValue(r: DnsRecord) {
	if (r.type === 'TXT') return (r.value.match(/.{1,255}/g) ?? ['']).map((c) => `"${c}"`).join(' ');
	return r.value.endsWith('.') ? r.value : `${r.value}.`;
}

type Fetch = typeof fetch;
type Json = Record<string, unknown> & { [k: string]: never | unknown };

/** Hetzner DNS: the Cloud API where the zone is there, else the legacy dns.hetzner.com API. */
export async function hetznerDns(token: string, go: Fetch = fetch): Promise<Dns> {
	const call = async (url: string, init: RequestInit, auth: Record<string, string>) => {
		const res = await go(url, {
			...init,
			headers: { ...auth, 'content-type': 'application/json' }
		});
		// Only the status: an error body could echo what we sent.
		if (!res.ok)
			throw new Error(`hetzner ${init.method ?? 'GET'} ${new URL(url).pathname}: ${res.status}`);
		return (res.status === 204 ? {} : await res.json()) as Json;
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
const ours = (t: string): t is DnsRecord['type'] => t === 'TXT' || t === 'CNAME' || t === 'MX';

function cloudDns(zid: number, cloud: Call): Dns {
	type RRSet = { name: string; type: string; records: { value: string }[] };
	return {
		api: 'cloud',
		async list() {
			const r = (await cloud(`/zones/${zid}/rrsets?per_page=100`)).rrsets as RRSet[];
			return r
				.filter((s) => ours(s.type))
				.flatMap((s) =>
					s.records.map((x) => ({
						name: s.name,
						type: s.type as DnsRecord['type'],
						value: x.value
					}))
				);
		},
		async set(r) {
			const records = [{ value: hetznerValue(r) }];
			const path = `/zones/${zid}/rrsets/${r.name}/${r.type}`;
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
					body: JSON.stringify({ name: r.name, type: r.type, ttl: 300, records })
				});
		}
	};
}

function legacyDns(zone: string, legacy: Call): Dns {
	type Row = { id: string; name: string; type: string; value: string };
	const rows = async () => (await legacy(`/records?zone_id=${zone}`)).records as Row[];
	return {
		api: 'legacy',
		async list() {
			return (await rows())
				.filter((x) => ours(x.type))
				.map((x) => ({ name: x.name, type: x.type as DnsRecord['type'], value: x.value }));
		},
		async set(r) {
			const body = JSON.stringify({
				zone_id: zone,
				type: r.type,
				name: r.name,
				value: hetznerValue(r),
				ttl: 300
			});
			const old = (await rows()).find((x) => x.name === r.name && x.type === r.type);
			if (old) await legacy(`/records/${old.id}`, { method: 'PUT', body });
			else await legacy(`/records`, { method: 'POST', body });
		}
	};
}
