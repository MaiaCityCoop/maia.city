import { expect, type Page } from '@playwright/test';
import { discoverOAuthServerInfo } from '@modelcontextprotocol/sdk/client/auth.js';
import { LOCAL } from './accounts';

const mcpInit = (token: string, body: object): RequestInit => ({
	method: 'POST',
	headers: {
		authorization: `Bearer ${token}`,
		'content-type': 'application/json',
		accept: 'application/json, text/event-stream'
	},
	body: JSON.stringify({ jsonrpc: '2.0', id: 1, ...body })
});
const mcpCall = async (url: string, token: string, body: object) =>
	(await fetch(url, mcpInit(token, body))).json();

/**
 * What an MCP client does: discover live from the MCP's resource metadata, register
 * itself, send the user through authorize (login + consent on the live app), and
 * exchange the code for an access token bound to `resource`.
 */
async function agentToken(page: Page, resource: string): Promise<string> {
	const challenge = await fetch(resource, { method: 'POST' });
	const metadataUrl = challenge.headers
		.get('www-authenticate')!
		.match(/resource_metadata="([^"]+)"/)![1];
	const prm = await (await fetch(metadataUrl)).json();
	const as = await (
		await fetch(`${prm.authorization_servers[0]}/.well-known/oauth-authorization-server`)
	).json();

	const redirectUri = 'http://localhost:9/callback';
	const client = await (
		await fetch(as.registration_endpoint, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({
				client_name: 'E2E Agent',
				redirect_uris: [redirectUri],
				token_endpoint_auth_method: 'none',
				grant_types: ['authorization_code', 'refresh_token'],
				response_types: ['code']
			})
		})
	).json();

	const verifier = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64url');
	const challengeHash = Buffer.from(
		await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
	).toString('base64url');
	const authorize = new URL(as.authorization_endpoint);
	for (const [k, v] of Object.entries({
		response_type: 'code',
		client_id: client.client_id,
		redirect_uri: redirectUri,
		code_challenge: challengeHash,
		code_challenge_method: 'S256',
		state: 'e2e',
		scope: 'openid profile offline_access',
		resource
	}))
		authorize.searchParams.set(k, v);

	// The browser part: login (already signed in → one click), then consent.
	// I-21: nothing serves the callback, so the redirect used to end on chrome-error a moment
	// after the request was seen, and interrupted the test's next page.goto. Answer it here.
	await page.route(`${redirectUri}**`, (r) =>
		r.fulfill({ status: 200, contentType: 'text/html', body: 'ok' })
	);
	const callback = page.waitForRequest((r) => r.url().startsWith(redirectUri), { timeout: 30_000 });
	await page.goto(authorize.href);
	await page.getByRole('button', { name: /^Continue as / }).click();
	await page.getByRole('button', { name: 'Allow' }).click();
	const code = new URL((await callback).url()).searchParams.get('code')!;
	// I-21: nothing serves the callback, so the page ends on chrome-error a moment after the
	// request was seen; a page.goto started before that commits gets interrupted by it. Wait
	// until the failed navigation has landed.
	await expect.poll(() => page.url(), { timeout: 10_000 }).toMatch(/^chrome-error:|localhost:9\//);

	const tokenRes = await (
		await fetch(as.token_endpoint, {
			method: 'POST',
			headers: { 'content-type': 'application/x-www-form-urlencoded' },
			body: new URLSearchParams({
				grant_type: 'authorization_code',
				code,
				redirect_uri: redirectUri,
				client_id: client.client_id,
				code_verifier: verifier,
				resource
			})
		})
	).json();
	if (!tokenRes.access_token) throw new Error(`token exchange failed: ${JSON.stringify(tokenRes)}`);
	return tokenRes.access_token;
}

export async function checkMcp(alice: Page, bob: Page, run: string) {
	// --- An agent signs in the way Claude does (OAuth + PKCE, approved with Alice's passkey
	// session on the live app), then adds an intent through the localhost MCP; it shows up live.
	const agentCard = `Planted by an agent ${run}`;
	const token = await agentToken(alice, 'http://localhost:8787/mcp');
	const result = await mcpCall('http://localhost:8787/mcp', token, {
		method: 'tools/call',
		params: {
			name: 'execute',
			arguments: { calls: [{ op: 'intent.create', input: { title: agentCard } }] }
		}
	});
	expect(result.result.isError).toBeFalsy();
	await alice.goto(`${LOCAL}/?v=intents`);
	await expect(alice.getByText(agentCard)).toBeVisible();

	// The official MCP client library (what Claude Code builds on) discovers live too.
	const info = await discoverOAuthServerInfo('http://localhost:8787/mcp');
	expect(info.authorizationServerUrl).toBe('http://localhost:8788');
	expect(info.authorizationServerMetadata?.registration_endpoint).toContain('/oauth2/register');

	// Without a token the MCP points the client at live's sign-in (RFC 9728).
	const unauth = await fetch('http://localhost:8787/mcp', { method: 'POST' });
	expect(unauth.status).toBe(401);
	expect(unauth.headers.get('www-authenticate')).toContain('oauth-protected-resource');
	// A token for one environment's MCP is refused by another.
	expect((await fetch('http://localhost:8788/mcp', mcpInit(token, {}))).status).toBe(401);

	// Bob is a traveler on live: his agent gets a token, but the MCP refuses him (admins only).
	const bobToken = await agentToken(bob, 'http://localhost:8788/mcp');
	expect((await fetch('http://localhost:8788/mcp', mcpInit(bobToken, {}))).status).toBe(403);
}
