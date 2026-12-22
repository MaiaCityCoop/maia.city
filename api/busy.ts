// A model at capacity is waited out with backoff, then the next private model is asked.
// When all are busy the caller hears one thing: ai_busy.
import { retry, type RetryOptions } from './retry';
import { OpError } from './ops/registry';

/** True for an answer that says "later", not "no". */
export const isBusy = (e: unknown) => {
	const status = (e as { status?: number })?.status;
	return [429, 502, 503, 529].includes(status!) || /at capacity/i.test(String(e));
};

/** The first model that answers: each is tried three times while it says it is busy. */
export async function firstFree<T>(
	models: string[],
	call: (model: string) => Promise<T>,
	wait: Partial<RetryOptions> = {}
): Promise<T> {
	for (const model of models) {
		// An error that is not "busy" is returned at once: waiting cannot change it.
		const attempt = () =>
			call(model).then(
				(answer) => ({ answer }),
				(error: unknown) => (isBusy(error) ? Promise.reject(error) : { error })
			);
		const got = await retry(attempt, {
			attempts: 3,
			baseMs: 1_000,
			maxMs: 4_000,
			minMs: () => 500,
			...wait
			// Still busy after the retries: the next model is asked.
		}).catch(() => null);
		if (!got) continue;
		if ('error' in got) throw got.error;
		return got.answer;
	}
	throw new OpError(400, 'ai_busy');
}
