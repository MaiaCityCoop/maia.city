// I-402: what a failed write means for the outbox, in one place. A write can fail in four ways:
//   - throttled: the service said slow down (429, GitHub's 403 rate limit, or a bare 403 from before
//     GitHub's errors said which): the adapter's lane pauses for the backoff, as the service asks;
//   - refused: the service will not take this write as it stands (a 403 refusal such as a missing
//     App permission, 401, 410; a 404 or 422 that held for three tries): the row parks for an hour
//     and nothing waits behind it;
//   - retry: anything else (a 5xx, a network error): this row backs off, the lane goes on.
//   - unconfirmed: a non-idempotent effect may already have happened. Its reservation stays.
export class Unconfirmed extends Error {}
export type Failure = 'throttled' | 'refused' | 'retry' | 'unconfirmed';

/** A 404 or 422 can be GitHub catching up on a commit it just got; from this try on it is refused. */
const SETTLED = 3;

/** What a failed write means, by its error and how many tries it has had (this one included). */
export function failureOf(e: Error, attempts: number): Failure {
	if (e instanceof Unconfirmed) return 'unconfirmed';
	const m = e.message;
	if (/: 403 refused\b|: (401|410)\b/.test(m)) return 'refused';
	if (/: (403|429)\b/.test(m)) return 'throttled';
	if (/: (404|422)\b/.test(m)) return attempts >= SETTLED ? 'refused' : 'retry';
	return 'retry';
}
