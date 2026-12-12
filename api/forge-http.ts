// The forge's two ways of calling GitHub's API as the App (I-53): a read or write that answers JSON,
// and a write that answers with no body. Shared by the forge (api/forge.ts) and the healing pass's
// GitHub side (api/forge-pipeline.ts, I-252).
import { egress } from './services';

const API = 'https://api.github.com';

/**
 * I-402: the error of a GitHub call that failed, saying what kind of failure it is. GitHub answers
 * 403 both to 'slow down' (a rate limit: retry-after, x-ratelimit-remaining 0, or a message about a
 * rate limit) and to 'never' (a refusal, such as 'not accessible by integration' when the App lacks
 * a permission); the outbox pauses the lane for the first and parks the write for the second
 * (api/outbox/failure.ts).
 */
export async function githubError(path: string, res: Response): Promise<Error> {
	const message = /"message"\s*:\s*"([^"]*)"/.exec(await res.text())?.[1] ?? '';
	if (res.status !== 403)
		return new Error(`github ${path}: ${res.status}${message ? ` ${message}` : ''}`);
	const limited =
		res.headers.has('retry-after') ||
		res.headers.get('x-ratelimit-remaining') === '0' ||
		/rate limit/i.test(message);
	return new Error(`github ${path}: 403 ${limited ? 'rate limited' : `refused: ${message}`}`);
}

export async function ghWrite(path: string, token: string, method: string, body?: unknown) {
	await request(path, token, {
		method,
		body: JSON.stringify(body)
	});
}

/**
 * I-321: merges a PR now, as the App: the one place live merges. squash at the head live saw (the
 * auto-merge fallback, I-96), or a merge commit (a promotion that missed its auto-merge, I-163).
 */
export function mergePr(
	repo: string,
	token: string,
	pr: number,
	how: { method: 'squash' | 'merge'; sha: string }
) {
	return ghWrite(`/repos/${repo}/pulls/${pr}/merge`, token, 'PUT', {
		merge_method: how.method,
		sha: how.sha
	});
}

export async function gh<T>(
	path: string,
	token: string,
	init: RequestInit = {},
	version?: string
): Promise<T> {
	return (await (await request(path, token, init, { version })).json()) as T;
}
export async function request(
	path: string,
	token: string,
	init: RequestInit = {},
	{
		version = '2022-11-28',
		allowMissing = false
	}: { version?: string; allowMissing?: boolean } = {}
) {
	const res = await egress('github', `${API}${path}`, {
		...init,
		headers: {
			accept: 'application/vnd.github+json',
			authorization: `Bearer ${token}`,
			'x-github-api-version': version,
			'content-type': 'application/json'
		}
	});
	if (!res.ok && !(allowMissing && res.status === 404)) throw await githubError(path, res);
	return res;
}
