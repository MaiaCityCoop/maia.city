// I-128: publishing through Zernio (REST API v2, https://api.zernio.com/v2, Bearer key). Behind one
// seam, like the forge: on live, where ZERNIO_API_KEY is set, the real client; everywhere else a
// fake that keeps its posts in memory and never touches the network, so next, tests and local use
// cannot publish. Zernio does the timed publishing; our database keeps draft, approval and the
// planned time. Pure apart from fetch, so the mapping and the signature check are tested directly.
import { createHmac, timingSafeEqual } from 'node:crypto';
import * as z from 'zod';
import { config, isPglite } from './config';
import { retry } from './retry';
import { fakePublisher } from './zernio-memory';
import { credential, egress, SECRETS } from './services';

/** Zernio's status of a post, and of one platform target in it (openapi-v2.json Post, *PostLeg). */
export type ZernioStatus =
	| 'draft'
	| 'pending_approval'
	| 'scheduled'
	| 'publishing'
	| 'published'
	| 'partial'
	| 'failed'
	| 'cancelled';

/** What a publish, a reschedule or a read tells us about one post on one platform. */
export type Publication = {
	externalId: string;
	status: ZernioStatus;
	url: string | null;
	error: string | null;
};

export type PublishInput = {
	/** Our post id: the Idempotency-Key and Zernio's externalId, so a retry never posts twice. */
	key: string;
	text: string;
	/** Zernio's platform name (twitter, youtube, ...). */
	platform: string;
	accountId: string;
	/** ISO time with an offset; null publishes now. */
	scheduledFor: string | null;
	timezone: string;
};

export type Publisher = {
	/** Whether this one really publishes (live), or is the fake. */
	readonly real: boolean;
	/** Connected accounts: a second platform is used by connecting it in Zernio, nothing else. */
	accounts(): Promise<{ id: string; platform: string; active: boolean }[]>;
	publish(p: PublishInput): Promise<Publication>;
	reschedule(externalId: string, scheduledFor: string, timezone: string): Promise<Publication>;
	cancel(externalId: string): Promise<void>;
	read(externalId: string): Promise<Publication>;
	/**
	 * I-169: the caption track YouTube holds for a video of a connected channel, or null when
	 * there is none or the video is not that channel's (v2 VideoTranscript).
	 */
	captions(accountId: string, videoId: string): Promise<Captions | null>;
};

/** v2 VideoTranscript, the fields we keep (cues in seconds). */
export type Captions = {
	text: string;
	language: string;
	cues?: { start: number; end: number; text: string }[];
};

/** Our destination name to Zernio's platform name; a new one is a line here and a connection. */
export const ZERNIO_PLATFORM: Record<string, string> = {
	x: 'twitter',
	youtube: 'youtube',
	threads: 'threads',
	bluesky: 'bluesky',
	linkedin: 'linkedin',
	instagram: 'instagram',
	facebook: 'facebook',
	tiktok: 'tiktok'
};

/** One platform target (a v2 post leg; webhooks name the URL publishedUrl and the error a string). */
/** I-244: a post as Zernio reports it, checked where it arrives from outside (the webhook). */
const target = z.object({
	platform: z.string().optional(),
	status: z.string().optional(),
	platformPostUrl: z.string().nullish(),
	publishedUrl: z.string().nullish(),
	error: z.union([z.string(), z.object({ message: z.string().optional() })]).nullish()
});
export const zernioPost = z.object({
	id: z.string().optional(),
	status: z.string().optional(),
	platforms: z.array(target).optional()
});
export type ZernioPost = z.infer<typeof zernioPost>;

/** One post (one platform target) as a Publication: the target's state wins over the post's. */
export function publicationOf(post: ZernioPost): Publication {
	const t = post.platforms?.[0] ?? {};
	const targetStatus: Record<string, ZernioStatus> = {
		published: 'published',
		failed: 'failed',
		cancelled: 'cancelled',
		processing: 'publishing',
		uploading: 'publishing'
	};
	const status = targetStatus[t.status ?? ''] ?? ((post.status ?? 'scheduled') as ZernioStatus);
	const error = typeof t.error === 'string' ? t.error : t.error?.message;
	return {
		externalId: String(post.id ?? ''),
		status,
		url: t.platformPostUrl || t.publishedUrl || null,
		error: status === 'failed' ? error || 'failed' : null
	};
}

/** Zernio's status as our post state; null for one that changes nothing here. */
export function stateOf(
	status: ZernioStatus
): 'scheduled' | 'publishing' | 'posted' | 'failed' | 'approved' | null {
	const map: Partial<
		Record<ZernioStatus, 'scheduled' | 'publishing' | 'posted' | 'failed' | 'approved'>
	> = {
		scheduled: 'scheduled',
		publishing: 'publishing',
		published: 'posted',
		partial: 'failed',
		failed: 'failed',
		// Cancelled at Zernio: the post is still approved here and can be published again.
		cancelled: 'approved'
	};
	return map[status] ?? null;
}

/**
 * The webhook's X-Zernio-Signature: the lowercase hex HMAC-SHA256 of the raw body with our secret
 * (docs.zernio.com/webhooks, Signatures), compared in constant time. No secret, no header: never
 * valid.
 */
export function verifySignature(secret: string, rawBody: string, header: string | null): boolean {
	if (!secret || !header) return false;
	const a = Buffer.from(header.trim());
	const b = Buffer.from(createHmac('sha256', secret).update(rawBody).digest('hex'));
	return a.length === b.length && timingSafeEqual(a, b);
}

/** v2's one error body (docs.zernio.com, Errors): every field optional, as a body may be cut. */
type V2Error = {
	code?: string;
	type?: string;
	message?: string;
	param?: string;
	retryable?: boolean;
	requestId?: string;
};

/**
 * A refused or failed Zernio call (I-224): v2's error fields as Zernio sent them. The message keeps
 * method, path, status and code only; Zernio's own message may echo what we sent.
 */
export class ZernioError extends Error {
	readonly code: string;
	readonly type: string | null;
	readonly param: string | null;
	readonly retryable: boolean;
	readonly requestId: string | null;
	constructor(
		readonly method: string,
		readonly path: string,
		readonly status: number,
		e: V2Error = {}
	) {
		super(`zernio ${method} ${path}: ${status} ${e.code ?? ''}`.trim());
		this.name = 'ZernioError';
		this.code = e.code ?? '';
		this.type = e.type ?? null;
		this.param = e.param ?? null;
		this.retryable = e.retryable === true;
		this.requestId = e.requestId ?? null;
	}
}

/** v2's long work (202): a job read at /jobs/{jobId} until it succeeded or failed. */
type Job = { id?: string; jobId?: string; status?: string; result?: unknown; error?: V2Error };

export type ClientOptions = {
	/** Injected in tests; retry() waits by itself otherwise. */
	sleep?: (ms: number) => Promise<void>;
};

/**
 * How every v2 answer is read (I-224): `call` for one request (typed errors, retryable retries,
 * 202 jobs waited for), `pages` for a list followed by cursor.
 */
function v2Client(apiKey: string, base: string, o: ClientOptions) {
	/** One request: v2's error body as a ZernioError, 204 as {}, anything else as its JSON. */
	const once = async (path: string, init: RequestInit, key?: string) => {
		const method = init.method ?? 'GET';
		const res = await egress('zernio', `${base}${path}`, {
			...init,
			headers: {
				authorization: `Bearer ${apiKey}`,
				'content-type': 'application/json',
				...(key ? { 'Idempotency-Key': key } : {})
			}
		});
		if (!res.ok) {
			// A body that is not JSON still fails the call: only its v2 fields are missing then.
			const body = (await res.json().catch(() => null)) as { error?: V2Error } | null;
			throw new ZernioError(method, path, res.status, body?.error);
		}
		return { status: res.status, body: res.status === 204 ? {} : await res.json() };
	};
	// egress already retries 429 and 5xx (after Retry-After); here only what Zernio marks retryable
	// besides those, such as a 409 while the same Idempotency-Key is in flight, and only when the
	// call is safe to repeat: a read, or a write carrying its key.
	const retried = (path: string, init: RequestInit, key?: string) => {
		const safe = (init.method ?? 'GET') === 'GET' || !!key;
		return retry(() => once(path, init, key), {
			attempts: safe ? 3 : 1,
			baseMs: 500,
			maxMs: 4_000,
			sleep: o.sleep,
			retryIf: (e) => e instanceof ZernioError && e.retryable && e.status !== 429 && e.status < 500
		});
	};
	/** A 202's job, read until it succeeded (its result) or failed (its error, thrown). */
	const settle = async (job: Job) => {
		const id = job.jobId ?? job.id;
		if (!id) throw new ZernioError('GET', '/jobs', 202, { code: 'job_without_id' });
		const path = `/jobs/${encodeURIComponent(id)}`;
		return retry(
			async () => {
				const { body } = await retried(path, {});
				const j = body as Job;
				if (j.status === 'succeeded') return j.result;
				if (j.status === 'failed') throw new ZernioError('GET', path, 200, j.error ?? {});
				throw new Error(`zernio job ${id}: ${j.status ?? 'unknown'}`);
			},
			{
				attempts: 20,
				baseMs: 500,
				maxMs: 5_000,
				deadlineMs: 120_000,
				sleep: o.sleep,
				retryIf: (e) => !(e instanceof ZernioError)
			}
		);
	};
	const call = async <T>(path: string, init: RequestInit = {}, key?: string): Promise<T> => {
		const { status, body } = await retried(path, init, key);
		return (status === 202 ? await settle(body as Job) : body) as T;
	};
	/** Every item of a v2 list: send pagination.nextCursor back until hasMore is false. */
	const pages = async <T>(path: string): Promise<T[]> => {
		type Page = { data?: T[]; pagination?: { nextCursor?: string | null; hasMore?: boolean } };
		const all: T[] = [];
		let cursor: string | null | undefined = null;
		// A bound, so a provider that always says hasMore cannot hold a request forever.
		for (let n = 0; n < 50; n++) {
			const sep = path.includes('?') ? '&' : '?';
			const r: Page = await call<Page>(
				cursor ? `${path}${sep}cursor=${encodeURIComponent(cursor)}` : path
			);
			all.push(...(r.data ?? []));
			cursor = r.pagination?.nextCursor;
			if (!r.pagination?.hasMore || !cursor) return all;
		}
		throw new ZernioError('GET', path, 200, { code: 'too_many_pages' });
	};
	return { call, pages };
}

/** The real client: Zernio's REST API v2 with the live key. */
export function zernioPublisher(
	apiKey: string,
	base = config.zernio.baseUrl,
	o: ClientOptions = {}
): Publisher {
	const { call, pages } = v2Client(apiKey, base, o);
	return {
		real: true,
		accounts: async () => {
			const r = await pages<{ id: string; platform: string; status?: string }>(
				'/accounts?limit=100'
			);
			return r.map((a) => ({
				id: a.id,
				platform: a.platform,
				active: a.status === 'connected'
			}));
		},
		publish: async (p) => {
			const body = {
				content: p.text,
				platforms: [{ platform: p.platform, accountId: p.accountId }],
				externalId: p.key,
				timezone: p.timezone,
				...(p.scheduledFor ? { scheduledFor: p.scheduledFor } : { publishNow: true })
			};
			// v2 requires the Idempotency-Key: a retry with the same key and body replays the first answer.
			const r = await call<ZernioPost>(
				'/posts',
				{ method: 'POST', body: JSON.stringify(body) },
				p.key
			);
			return publicationOf(r);
		},
		reschedule: async (id, scheduledFor, timezone) =>
			publicationOf(
				await call<ZernioPost>(`/posts/${encodeURIComponent(id)}`, {
					method: 'PATCH',
					body: JSON.stringify({ scheduledFor, timezone })
				})
			),
		cancel: async (id) => {
			await call(`/posts/${encodeURIComponent(id)}`, { method: 'DELETE' });
		},
		read: async (id) => publicationOf(await call<ZernioPost>(`/posts/${encodeURIComponent(id)}`)),
		captions: async (accountId, videoId) => {
			const path = `/accounts/${encodeURIComponent(accountId)}/youtube-videos/${encodeURIComponent(videoId)}/captions?format=json`;
			// Not this channel's video, no track, or no access: no captions, not an error.
			const r = await call<Captions>(path).catch(() => null);
			return r?.text ? { text: r.text, language: r.language, cues: r.cues } : null;
		}
	};
}

export { fakePublisher };

/** I-382: without the key off PGlite (next) every call is an error naming it, never a fake. */
function unconfigured(): Publisher {
	const no = async (): Promise<never> => {
		throw new Error(`${SECRETS.zernio.env} is not set: Zernio is not configured here`);
	};
	return {
		real: false,
		captions: no,
		accounts: no,
		publish: no,
		reschedule: no,
		cancel: no,
		read: no
	};
}

/** The real client where the key is set; on PGlite (dev, tests) the fake; elsewhere none. */
export function getPublisher(): Publisher {
	const key = credential('zernio');
	return key ? zernioPublisher(key) : isPglite() ? fakePublisher() : unconfigured();
}
