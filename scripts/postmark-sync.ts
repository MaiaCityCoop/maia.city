// I-147: Postmark is wired only by CI, never by hand. For one environment (--env live|next) this
// makes the server its POSTMARK_MAIL_KEY belongs to match scripts/postmark-state.ts: settings
// (tracking, inbound domain and hook), stream names, one authenticated webhook per sending stream
// to that environment's API. For live it also keeps the sending domain maia.city and the Hetzner
// DNS (DKIM, Return-Path, MX for inbound, DMARC: I-164) and asks Postmark to verify the domain. It
// never creates a server. A second run changes nothing; --dry-run reports the drift and writes
// nothing; without its secrets it skips and names them. Secrets reach it as env only; it prints
// names, ids and counts, never a token, a password or a key.
//   POSTMARK_MAIL_KEY server token of this environment's server (a GitHub environment secret)
//   POSTMARK_API_KEY  account token, for the domain (live only)
//   HETZNER_API_KEY   DNS (live only; Hetzner Cloud DNS API first, legacy dns.hetzner.com second)
import { AccountClient, ServerClient } from 'postmark';
import type { WebhookRequestTriggers } from 'postmark/dist/client/models';
import { postmarkWebhookAuth } from '../api/postmark-webhook';
import { hetznerDns, type Dns, type DnsRecord } from './hetzner-dns';
import { apiUrl, wanted, ZONE, type Env } from './postmark-state';
import { retry } from '../api/retry';

export { hetznerValue, type Dns, type DnsRecord } from './hetzner-dns';

/** The secrets each environment's sync needs. */
export const SECRETS = {
	next: ['POSTMARK_MAIL_KEY'],
	live: ['POSTMARK_MAIL_KEY', 'POSTMARK_API_KEY', 'HETZNER_API_KEY']
} as const;

export type ServerSettings = {
	trackOpens: boolean;
	trackLinks: string;
	inboundDomain: string;
	inboundHookUrl: string;
};
export type Stream = { id: string; type: string; name: string };
type Triggers = WebhookRequestTriggers; // Postmark's own shape: ours and the server's compare as is
export type Hook = {
	id?: number;
	stream: string;
	url: string;
	auth: { Username: string; Password: string } | null;
	triggers: Triggers;
};
export type DomainState = {
	id: number;
	dkimHost: string;
	dkimValue: string;
	returnPathCname: string;
	dkimVerified: boolean;
	returnPathVerified: boolean;
};

/** What the sync reads and writes in Postmark: the official clients behind it (postmarkPorts). */
export type Postmark = {
	server(): Promise<ServerSettings & { id: number; name: string }>;
	editServer(patch: Partial<ServerSettings>): Promise<void>;
	streams(): Promise<Stream[]>;
	renameStream(id: string, name: string): Promise<void>;
	hooks(): Promise<Hook[]>;
	createHook(h: Hook): Promise<void>;
	editHook(id: number, h: Hook): Promise<void>;
	deleteHook(id: number): Promise<void>;
	findDomain(name: string): Promise<DomainState | null>;
	createDomain(name: string, returnPath: string): Promise<DomainState>;
	verify(id: number): Promise<{ dkim: boolean; returnPath: boolean }>;
};
/** Which of an environment's secrets are missing, by name; empty when its sync can run. */
export const missingSecrets = (env: Env, vars: Record<string, string | undefined>) =>
	SECRETS[env].filter((k) => !vars[k]);

/** A host name relative to the zone ('@' for the apex). */
export function relative(host: string, zone = ZONE) {
	const h = host.replace(/\.$/, '').toLowerCase();
	if (h === zone) return '@';
	return h.endsWith(`.${zone}`) ? h.slice(0, -zone.length - 1) : h;
}

/** Values compare without TXT quoting and splitting, a trailing dot or case (but TXT's case). */
function bare(r: DnsRecord) {
	if (r.type === 'TXT') return r.value.replace(/"\s*"/g, '').replace(/^"|"$/g, '');
	return r.value.replace(/\.$/, '').toLowerCase();
}

export function wantedRecords(
	d: DomainState,
	returnPath: string,
	mx: MX | null,
	dmarc?: DnsRecord
) {
	return <DnsRecord[]>[
		{ name: relative(d.dkimHost), type: 'TXT', value: d.dkimValue },
		{ name: relative(returnPath), type: 'CNAME', value: d.returnPathCname },
		...(mx ? [{ name: mx.name, type: 'MX' as const, value: `${mx.priority} ${mx.host}` }] : []),
		...(dmarc ? [dmarc] : [])
	];
}
type MX = { name: string; priority: number; host: string };

/** I-164: whether the zone holds the wanted DMARC record (null when the environment keeps none). */
export const hasDmarc = (current: DnsRecord[], dmarc: DnsRecord | null) =>
	dmarc ? planDns(current, [dmarc]).length === 0 : null;

/** The records to write: those missing or different. Nothing else in the zone is touched. */
export function planDns(current: DnsRecord[], want: DnsRecord[]): DnsRecord[] {
	return want.filter(
		(w) => !current.some((c) => c.name === w.name && c.type === w.type && bare(c) === bare(w))
	);
}

/** The server settings that differ from the wanted ones. */
export function planServer(current: ServerSettings, want: ServerSettings) {
	const patch: Partial<ServerSettings> = {};
	for (const k of Object.keys(want) as (keyof ServerSettings)[])
		if (current[k] !== want[k]) (patch as Record<string, unknown>)[k] = want[k];
	return patch;
}

const sameHook = (a: Hook, b: Hook) =>
	a.url === b.url &&
	a.auth?.Username === b.auth?.Username &&
	a.auth?.Password === b.auth?.Password &&
	JSON.stringify(a.triggers) === JSON.stringify(b.triggers);

/** Per stream: create ours, update it where it drifted, remove other hooks to the same URL. */
export function planHooks(current: Hook[], want: Hook[]) {
	const create: Hook[] = [];
	const update: { id: number; hook: Hook }[] = [];
	const remove: number[] = [];
	for (const w of want) {
		const mine = current.filter((h) => h.stream === w.stream && h.url === w.url);
		const [keep, ...rest] = mine;
		remove.push(...rest.map((h) => h.id!));
		if (!keep) create.push(w);
		else if (!sameHook(keep, w)) update.push({ id: keep.id!, hook: w });
	}
	return { create, update, remove };
}

export type SyncResult = {
	changes: string[];
	verified: { dkim: boolean; returnPath: boolean } | null;
	dmarc: boolean | null; // I-164: the zone holds _dmarc after applying; null on a dry run
};

/** Makes one environment's server (and, for live, the domain and DNS) match the state. */
export async function sync(o: {
	env: Env;
	postmark: Postmark;
	dns: Dns | null;
	mailKey: string;
	dryRun?: boolean;
	log?: (line: string) => void;
}): Promise<SyncResult> {
	const log = o.log ?? console.log;
	const changes: string[] = [];
	const change = async (what: string, run: () => Promise<void>) => {
		changes.push(what);
		log(`${o.dryRun ? 'drift' : 'apply'}: ${what}`);
		if (!o.dryRun) await run();
	};
	const pm = o.postmark;
	const want = wanted(o.env);
	const auth = postmarkWebhookAuth(o.mailKey);

	const current = await pm.server();
	log(`${o.env}: Postmark server ${current.id} (${current.name})`);

	// The domain and its DNS first: Postmark accepts the inbound domain only once its MX exists.
	const d = await domainAndDns(o, want, change);

	// Postmark's inbound hook takes its basic auth in the URL.
	let inboundHookUrl = '';
	if (want.server.inboundHookUrl) {
		const u = new URL(want.server.inboundHookUrl);
		u.username = auth.Username;
		u.password = auth.Password;
		inboundHookUrl = u.toString();
	}
	const patch = planServer(current, { ...want.server, inboundHookUrl });
	if (Object.keys(patch).length)
		await change(`server settings ${Object.keys(patch).join(', ')}`, () =>
			editServerOrWait(pm, patch, log)
		);

	const streams = await pm.streams();
	for (const s of want.streams) {
		const have = streams.find((x) => x.id === s.id);
		if (!have) throw new Error(`Postmark has no '${s.id}' stream on this server`);
		if (have.name !== s.name)
			await change(`stream ${s.id} name`, () => pm.renameStream(s.id, s.name));
	}

	const hooks = planHooks(
		await pm.hooks(),
		want.webhooks.map((w) => ({ ...w, auth, triggers: w.triggers }))
	);
	for (const h of hooks.create) await change(`webhook ${h.stream} created`, () => pm.createHook(h));
	for (const u of hooks.update)
		await change(`webhook ${u.hook.stream} updated (${u.id})`, () => pm.editHook(u.id, u.hook));
	for (const id of hooks.remove)
		await change(`webhook duplicate removed (${id})`, () => pm.deleteHook(id));

	if (!d || o.dryRun) return { changes, verified: null, dmarc: null };
	const dmarc = hasDmarc(await o.dns!.list(), want.dmarc);
	log(`dmarc record: ${dmarc ? 'present' : 'missing'}`);
	const verified =
		d.dkimVerified && d.returnPathVerified
			? { dkim: true, returnPath: true }
			: await pm.verify(d.id);
	log(`domain verified: DKIM ${verified.dkim}, Return-Path ${verified.returnPath}`);
	return { changes, verified, dmarc };
}

type Change = (what: string, run: () => Promise<void>) => Promise<void>;

/** live: the sending domain and its DNS records (DKIM, Return-Path, MX, DMARC). */
async function domainAndDns(
	o: { postmark: Postmark; dns: Dns | null },
	want: ReturnType<typeof wanted>,
	change: Change
) {
	const { domain } = want;
	if (!domain || !o.dns) return null;
	const pm = o.postmark;
	let d = await pm.findDomain(domain.name);
	if (!d)
		await change(`domain ${domain.name} created`, async () => {
			d = await pm.createDomain(domain.name, domain.returnPath);
		});
	if (!d) return null;
	const dns = o.dns;
	for (const r of planDns(
		await dns.list(),
		wantedRecords(d, domain.returnPath, want.mx, want.dmarc ?? undefined)
	))
		await change(`dns ${r.name} ${r.type} (${dns.api})`, () => dns.set(r));
	return d as DomainState;
}

/**
 * Postmark answers 610 while it cannot see the MX yet (DNS takes time): the other settings go in
 * now, the inbound domain on a later run.
 */
async function editServerOrWait(
	pm: Postmark,
	patch: Partial<ServerSettings>,
	log: (line: string) => void
) {
	try {
		await pm.editServer(patch);
	} catch (e) {
		if ((e as { code?: number }).code !== 610) throw e;
		const { inboundDomain: _d, inboundHookUrl: _h, ...rest } = patch;
		log('inbound waits: Postmark cannot see the MX yet; the next run sets it');
		if (Object.keys(rest).length) await pm.editServer(rest);
	}
}

const domainState = (x: Awaited<ReturnType<AccountClient['getDomain']>>): DomainState => ({
	id: x.ID,
	dkimHost: x.DKIMPendingHost || x.DKIMHost,
	dkimValue: x.DKIMPendingTextValue || x.DKIMTextValue,
	returnPathCname: x.ReturnPathDomainCNAMEValue || 'pm.mtasv.net',
	dkimVerified: x.DKIMVerified,
	returnPathVerified: x.ReturnPathDomainVerified
});
const hookBody = (h: Hook) => ({
	Url: h.url,
	MessageStream: h.stream,
	HttpAuth: h.auth ?? undefined,
	Triggers: h.triggers
});

/** The official clients, only what the sync needs. */
export function postmarkPorts(accountToken: string | null, serverToken: string): Postmark {
	const acc = accountToken ? new AccountClient(accountToken) : null;
	const account = () => {
		if (!acc) throw new Error('the domain needs POSTMARK_API_KEY');
		return acc;
	};
	const server = new ServerClient(serverToken);
	return {
		async server() {
			const s = await server.getServer();
			return {
				id: s.ID,
				name: s.Name,
				trackOpens: !!s.TrackOpens,
				trackLinks: String(s.TrackLinks),
				inboundDomain: s.InboundDomain ?? '',
				inboundHookUrl: s.InboundHookUrl ?? ''
			};
		},
		async editServer(p) {
			await server.editServer({
				...(p.trackOpens !== undefined && { TrackOpens: p.trackOpens }),
				...(p.trackLinks !== undefined && { TrackLinks: p.trackLinks as never }),
				...(p.inboundDomain !== undefined && { InboundDomain: p.inboundDomain }),
				...(p.inboundHookUrl !== undefined && { InboundHookUrl: p.inboundHookUrl })
			});
		},
		async streams() {
			const r = await server.getMessageStreams({ includeArchivedStreams: false } as never);
			return r.MessageStreams.map((s) => ({ id: s.ID, type: s.MessageStreamType, name: s.Name }));
		},
		async renameStream(id, name) {
			await server.editMessageStream(id, { Name: name });
		},
		async hooks() {
			const r = await server.getWebhooks();
			return r.Webhooks.map((w) => ({
				id: w.ID,
				stream: w.MessageStream,
				url: w.Url,
				auth: w.HttpAuth ?? null,
				triggers: w.Triggers
			}));
		},
		async createHook(h) {
			await server.createWebhook(hookBody(h) as never);
		},
		async editHook(id, h) {
			await server.editWebhook(id, hookBody(h) as never);
		},
		async deleteHook(id) {
			await server.deleteWebhook(id);
		},
		async findDomain(name) {
			const { Domains } = await account().getDomains({ count: 500, offset: 0 });
			const found = Domains.find((x) => x.Name === name);
			return found ? domainState(await account().getDomain(found.ID)) : null;
		},
		async createDomain(name, returnPath) {
			return domainState(
				await account().createDomain({ Name: name, ReturnPathDomain: returnPath })
			);
		},
		async verify(id) {
			const dkim = (await account().verifyDomainDKIM(id)).DKIMVerified;
			const returnPath = (await account().verifyDomainReturnPath(id)).ReturnPathDomainVerified;
			return { dkim, returnPath };
		}
	};
}

/**
 * Postmark checks a new webhook by calling it, so the environment must already serve this push's
 * commit (its route): a push deploys and syncs at once. Asks /health until it does.
 */
export async function servedBy(
	env: Env,
	sha: string,
	o: { fetch?: typeof fetch; sleep?: (ms: number) => Promise<void>; log?: (l: string) => void } = {}
) {
	const go = o.fetch ?? fetch;
	await retry(
		async () => {
			const res = await go(`${apiUrl(env)}/health`);
			const { commit } = (await res.json()) as { commit?: string };
			if (commit !== sha) throw new Error(`${env} serves ${commit?.slice(0, 7) ?? 'nothing'} yet`);
		},
		{
			attempts: Number.POSITIVE_INFINITY,
			baseMs: 5_000,
			maxMs: 5_000,
			deadlineMs: 20 * 60_000,
			sleep: o.sleep,
			onRetry: (_n, e) => (o.log ?? console.log)(`waiting: ${(e as Error).message}`)
		}
	);
}

if (import.meta.main) {
	const env: Env = process.argv.includes('--env=live') ? 'live' : 'next';
	const missing = missingSecrets(env, process.env);
	if (missing.length) {
		console.log(`skip ${env}: the GitHub secret(s) ${missing.join(', ')} are not set`);
		process.exit(0);
	}
	const dryRun = process.argv.includes('--dry-run');
	if (process.env.GITHUB_SHA && !dryRun) await servedBy(env, process.env.GITHUB_SHA);
	const v = process.env as Record<string, string>;
	const r = await sync({
		env,
		postmark: postmarkPorts(v.POSTMARK_API_KEY ?? null, v.POSTMARK_MAIL_KEY),
		dns: env === 'live' ? await hetznerDns(v.HETZNER_API_KEY) : null,
		mailKey: v.POSTMARK_MAIL_KEY,
		dryRun
	});
	if (dryRun && r.changes.length)
		console.log(
			`::warning title=Postmark drift (${env})::${r.changes.length} change(s) to apply: ${r.changes.join('; ')}`
		);
	console.log(
		`done ${env}: ${r.changes.length} change(s)${dryRun ? ' found (dry run)' : ' applied'}`
	);
	if (r.dmarc === false) {
		console.log('::error title=DMARC missing::_dmarc TXT not in the zone after the sync (I-164)');
		process.exit(1);
	}
	if (r.verified && !(r.verified.dkim && r.verified.returnPath))
		console.log('not verified yet: DNS can take a while; the next run checks again');
}
