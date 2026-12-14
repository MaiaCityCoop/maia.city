// I-449: what an agent does to sign in (OAuth with PKCE, approved by a signed-in person), against any
// handler of the account system. For tests that need a real code or a real token.

type Ask = (path: string, init?: RequestInit) => Promise<Response>;
const CALLBACK = 'http://localhost:9/callback';
const VERIFIER = 'made-up-verifier-for-tests-of-the-agent-sign-in-0123456789';
const form = (body: Record<string, string>): RequestInit => ({
	method: 'POST',
	headers: { 'content-type': 'application/x-www-form-urlencoded' },
	body: new URLSearchParams(body)
});

/** Registers itself the way an agent does, and answers its client id. */
export async function register(ask: Ask, client_name?: string): Promise<string> {
	const res = await ask('/oauth2/register', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({
			client_name,
			redirect_uris: [CALLBACK],
			token_endpoint_auth_method: 'none',
			grant_types: ['authorization_code', 'refresh_token'],
			response_types: ['code']
		})
	});
	return ((await res.json()) as { client_id: string }).client_id;
}

/** A code for `client`: `person` asks with their session and approves when the server wants it. */
export async function approvedCode(person: Ask, client: string, resource?: string) {
	const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(VERIFIER));
	const query = new URLSearchParams({
		response_type: 'code',
		client_id: client,
		redirect_uri: CALLBACK,
		code_challenge: Buffer.from(hash).toString('base64url'),
		code_challenge_method: 'S256',
		state: 'test',
		scope: 'openid profile offline_access',
		...(resource ? { resource } : {})
	});
	const target = async (res: Response) =>
		res.headers.get('location') ?? ((await res.json()) as { url: string }).url;
	let url = new URL(
		await target(await person(`/oauth2/authorize?${query}`, { redirect: 'manual' }))
	);
	if (!url.searchParams.has('code')) {
		const body = JSON.stringify({ accept: true, oauth_query: url.search.slice(1) });
		const headers = { 'content-type': 'application/json' };
		url = new URL(await target(await person('/oauth2/consent', { method: 'POST', headers, body })));
	}
	const code = url.searchParams.get('code');
	if (!code) throw new Error(`no code: ${url}`);
	return code;
}

export const redeem = (ask: Ask, client: string, code: string, resource?: string) =>
	ask(
		'/oauth2/token',
		form({
			grant_type: 'authorization_code',
			code,
			redirect_uri: CALLBACK,
			client_id: client,
			code_verifier: VERIFIER,
			...(resource ? { resource } : {})
		})
	);

export const renew = (ask: Ask, client: string, refresh_token: string) =>
	ask('/oauth2/token', form({ grant_type: 'refresh_token', refresh_token, client_id: client }));
