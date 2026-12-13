// Observe public auth behavior before /health is checked and the OIDC receipt sent.
import { LIVE_API_URL, NEXT_API_URL } from '../api/urls';

export async function checkAuth(
	target: 'live' | 'next',
	send: (url: string, init: RequestInit) => Promise<Response> = fetch
) {
	if (target !== 'live' && target !== 'next') throw Error('Unknown deployment environment');
	const base = target === 'live' ? LIVE_API_URL : NEXT_API_URL;
	for (const path of ['/mcp', '/api/op/intent.list']) {
		const response = await send(base + path, {
			method: 'POST',
			redirect: 'error',
			cache: 'no-store',
			signal: AbortSignal.timeout(10000),
			...(path === '/mcp' ? {} : { headers: { 'content-type': 'application/json' }, body: '{}' })
		});
		if (response.status !== 401 || response.redirected)
			throw Error('Expected anonymous rejection at ' + path);
		if (
			path === '/mcp' &&
			!response.headers.get('www-authenticate')?.includes('oauth-protected-resource')
		)
			throw Error('Missing MCP OAuth challenge');
	}
}

if (import.meta.main) await checkAuth(process.env.SIGNATURE ? 'live' : 'next');
