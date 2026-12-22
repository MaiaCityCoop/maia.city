// The one place that waits and retries. Exponential backoff with full jitter, so retries
// spread out instead of hammering a struggling service in lockstep.

export type RetryOptions = {
	/** Total tries, including the first. */
	attempts: number;
	/** Delay cap of the first retry; doubles per retry up to maxMs. */
	baseMs: number;
	maxMs?: number;
	/** Never wait less than this; asked before each retry (GitHub's request limit). */
	minMs?: () => number;
	/** Stop retrying after this many milliseconds in all. */
	deadlineMs?: number;
	/** Seeded or injected in tests. */
	random?: () => number;
	sleep?: (ms: number) => Promise<void>;
	onRetry?: (attempt: number, error: unknown, delayMs: number) => void;
	/** Whether this error is worth another try; every error is when left out. */
	retryIf?: (error: unknown) => boolean;
};

/** The delay before retry `n` (1-based): a random point in [0, min(maxMs, baseMs * 2^(n-1))]. */
export function backoffDelay(n: number, o: Pick<RetryOptions, 'baseMs' | 'maxMs' | 'random'>) {
	const cap = Math.min(o.maxMs ?? Number.POSITIVE_INFINITY, o.baseMs * 2 ** (n - 1));
	return Math.round((o.random ?? Math.random)() * cap);
}

/** Runs `fn` until it returns without throwing, or the attempts or the deadline run out. */
export async function retry<T>(fn: (attempt: number) => Promise<T>, o: RetryOptions): Promise<T> {
	const sleep = o.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
	const started = Date.now();
	for (let attempt = 1; ; attempt++) {
		try {
			return await fn(attempt);
		} catch (e) {
			const delay = Math.max(o.minMs?.() ?? 0, backoffDelay(attempt, o));
			const late = o.deadlineMs !== undefined && Date.now() - started + delay > o.deadlineMs;
			if (attempt >= o.attempts || late || (o.retryIf && !o.retryIf(e))) throw e;
			o.onRetry?.(attempt, e, delay);
			await sleep(delay);
		}
	}
}
