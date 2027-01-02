// Zernio's webhook, registered by CI instead of by hand in Zernio's dashboard. Exactly one
// webhook points at the live API's /webhooks/zernio for the post events, signed with our secret
// (the GitHub secret ZERNIO_WEBHOOK_SECRET). This uses Zernio's v1 webhook settings
// (/v1/webhooks/settings): there we supply the secret, while v2's POST /webhooks generates its own
// and shows it once, which a workflow could not store. Everything else goes through v2
// (api/zernio.ts); this is the one v1 call left, and v1 keeps working after its support
// ends in March 2027. A test delivery proves Zernio signs the way
// api/zernio.ts checks. The secret is sent to Zernio and compared in memory, and never logged.
import { createHash } from 'node:crypto';
import { ZERNIO_WEBHOOK_URL } from '../api/urls';
import { retry } from '../api/retry';

export const WEBHOOK_NAME = 'maia.city live';

/** The events api/routes/zernio.ts applies: a post's state and each platform's outcome. */
export const WEBHOOK_EVENTS = [
	'post.scheduled',
	'post.published',
	'post.failed',
	'post.partial',
	'post.cancelled',
	'post.platform.published',
	'post.platform.failed'
] as const;

export type ZernioWebhook = {
	_id: string;
	name?: string;
	url?: string;
	events?: string[];
	secret?: string;
	isActive?: boolean;
};

type Want = { url: string; events: string[]; secret: string };

/** What to do: create one, update ours, remove duplicates. Others' webhooks are never touched. */
export function planWebhook(existing: ZernioWebhook[], want: Want) {
	const mine = existing.filter((h) => h.name === WEBHOOK_NAME || h.url === want.url);
	const [keep, ...rest] = mine;
	if (!keep) return { create: true, update: null, remove: [] as string[] };
	const same =
		keep.url === want.url &&
		keep.secret === want.secret &&
		keep.isActive !== false &&
		[...(keep.events ?? [])].sort().join() === [...want.events].sort().join();
	return { create: false, update: same ? null : keep._id, remove: rest.map((h) => h._id) };
}

export type EnsureOptions = {
	apiKey: string;
	secret: string;
	url: string;
	/** Zernio's API v1 base. */
	base?: string;
	fetch?: typeof fetch;
	log?: (line: string) => void;
	/** Injected in tests; retry() waits by itself otherwise. */
	sleep?: (ms: number) => Promise<void>;
};

/**
 * Makes Zernio hold exactly one webhook as wanted. Unless nothing changed since the last test
 * delivery was answered 200, fires a test delivery and waits for the
 * answer our endpoint gave: 200 means Zernio's signature is the one api/zernio.ts accepts.
 * Throws when anything fails; never prints the secret.
 */
export async function ensureWebhook(o: EnsureOptions) {
	// v1 on purpose: only v1 takes our secret; v2's POST /webhooks shows its own once.
	const base = o.base ?? 'https://zernio.com/api/v1';
	const go = o.fetch ?? fetch;
	const log = o.log ?? console.log;
	const call = async <T>(path: string, init: RequestInit = {}, key?: string): Promise<T> => {
		const res = await go(`${base}${path}`, {
			...init,
			headers: {
				authorization: `Bearer ${o.apiKey}`,
				'content-type': 'application/json',
				...(key ? { 'Idempotency-Key': key } : {})
			}
		});
		// Only the status: an error body could echo what we sent.
		if (!res.ok) throw new Error(`zernio ${init.method ?? 'GET'} ${path}: ${res.status}`);
		return (await res.json()) as T;
	};
	const want = { url: o.url, events: [...WEBHOOK_EVENTS], secret: o.secret };
	const body = { name: WEBHOOK_NAME, ...want, isActive: true };
	const { webhooks = [] } = await call<{ webhooks?: ZernioWebhook[] }>('/webhooks/settings');
	const plan = planWebhook(webhooks, want);

	let id = plan.update ?? webhooks.find((h) => h.name === WEBHOOK_NAME || h.url === o.url)?._id;
	let action: 'created' | 'updated' | 'unchanged' = 'unchanged';
	if (plan.create) {
		// Keyed by what we register, without the secret: a retried create is the same webhook.
		const key = createHash('sha256').update(`${o.url}|${want.events.join()}`).digest('hex');
		const r = await call<{ webhook: ZernioWebhook }>(
			'/webhooks/settings',
			{ method: 'POST', body: JSON.stringify(body) },
			`maia-webhook-${key.slice(0, 32)}`
		);
		id = r.webhook._id;
		action = 'created';
	} else if (plan.update) {
		await call('/webhooks/settings', {
			method: 'PUT',
			body: JSON.stringify({ webhookId: plan.update, ...body })
		});
		action = 'updated';
	}
	for (const r of plan.remove)
		await call(`/webhooks/settings?webhookId=${encodeURIComponent(r)}`, { method: 'DELETE' });
	log(`zernio webhook ${id}: ${action}; ${plan.remove.length} duplicate(s) removed; ${o.url}`);

	// Nothing changed and Zernio's last test delivery was answered 200: that proof still holds. A
	// run that failed there is no proof, so the next one fires again.
	if (action === 'unchanged' && (await testLogs(call, id!))[0]?.statusCode === 200) {
		log('zernio test delivery: the last one was answered 200, and nothing has changed since');
		return { id, action, removed: plan.remove, delivered: 200 };
	}

	// Zernio's clock may run a little behind ours: a log from just before this counts as this one.
	const since = Date.now() - 5000;
	await call('/webhooks/test', { method: 'POST', body: JSON.stringify({ webhookId: id }) });
	const delivered = await testAnswer(call, id!, since, o.sleep);
	log(`zernio test delivery answered ${delivered}`);
	if (delivered !== 200) throw new Error(`zernio test delivery answered ${delivered}`);
	return { id, action, removed: plan.remove, delivered };
}

type Call = <T>(path: string, init?: RequestInit) => Promise<T>;

type Log = { event?: string; statusCode?: number; createdAt?: string };

/** The test deliveries Zernio has logged for a webhook, the newest first. */
async function testLogs(call: Call, id: string): Promise<Log[]> {
	const { logs = [] } = await call<{ logs?: Log[] }>(
		`/webhooks/logs?webhookId=${encodeURIComponent(id)}&event=webhook.test&limit=5`
	);
	const at = (l: Log) => Date.parse(l.createdAt ?? '') || 0;
	return logs.filter((l) => l.event === 'webhook.test').sort((a, b) => at(b) - at(a));
}

/** The status our endpoint gave the test delivery, read from Zernio's logs (it is async there). */
async function testAnswer(
	call: Call,
	id: string,
	since: number,
	sleep?: (ms: number) => Promise<void>
) {
	const fresh = (l: Log) => !l.createdAt || Date.parse(l.createdAt) >= since;
	return retry(
		async () => {
			const code = (await testLogs(call, id)).find(fresh)?.statusCode;
			if (code === undefined) throw new Error('zernio test delivery: no answer logged yet');
			return code;
		},
		{ attempts: 8, baseMs: 1000, maxMs: 8000, deadlineMs: 60_000, sleep }
	);
}

// The trusted host checks the Live webhook once the deployed API is ready.
if (import.meta.main) {
	const apiKey = process.env.ZERNIO_API_KEY ?? '';
	const secret = process.env.ZERNIO_WEBHOOK_SECRET ?? '';
	if (!apiKey || !secret) {
		console.error('ZERNIO_API_KEY and ZERNIO_WEBHOOK_SECRET must both be set.');
		process.exit(1);
	}
	await ensureWebhook({ apiKey, secret, url: ZERNIO_WEBHOOK_URL }).catch((e: Error) => {
		console.error(e.message);
		process.exit(1);
	});
}
