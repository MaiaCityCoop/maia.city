// I-449: the agents you approved, listed and disconnected: on the account system's own tables (Better
// Auth's migrations on this file's database), through the endpoints the profile page calls, and on
// the whole app as live runs it, with a signed token on /mcp. The account system is chosen by the
// environment, so for the second part this suite starts itself once more, in that role.
import { beforeAll, describe, expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { mcp } from '@better-auth/mcp';
import { betterAuth } from 'better-auth';
import { makeSignature } from 'better-auth/crypto';
import { getMigrations } from 'better-auth/db/migration';
import { jwt, testUtils } from 'better-auth/plugins';
import { agents, type ConnectedAgent } from '../api/agents';
import { FOREIGN_SESSION_PATHS } from '../api/audience';
import { AGENTS_ON_LIVE, loadAgents } from '../src/lib/profile-load';
import { startTestLocal, useLocal } from './helpers/local';

/** Set for the run that is the live app. */
const ROLE = 'CONNECTED_AGENTS_LIVE_APP';

// What an agent does to sign in: OAuth with PKCE, approved by a signed-in person.
type Ask = (path: string, init?: RequestInit) => Promise<Response>;
const CALLBACK = 'http://localhost:9/callback';
const VERIFIER = 'made-up-verifier-for-tests-of-the-agent-sign-in-0123456789';
const form = (body: Record<string, string>): RequestInit => ({
	method: 'POST',
	headers: { 'content-type': 'application/x-www-form-urlencoded' },
	body: new URLSearchParams(body)
});

/** Registers itself the way an agent does, and answers its client id. */
async function register(ask: Ask, client_name?: string): Promise<string> {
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
async function approvedCode(person: Ask, client: string, resource?: string) {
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

const redeem = (ask: Ask, client: string, code: string, resource?: string) =>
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

const renew = (ask: Ask, client: string, refresh_token: string) =>
	ask('/oauth2/token', form({ grant_type: 'refresh_token', refresh_token, client_id: client }));

const disconnect = (client: string): RequestInit => ({
	method: 'POST',
	headers: { 'content-type': 'application/json' },
	body: JSON.stringify({ client })
});

/** Boots the whole app as live does: an agent signs in, reaches the MCP, and is disconnected. */
async function asLive() {
	let app: { fetch: (req: Request) => Response | Promise<Response> } | undefined;
	// Live reads its own keys over HTTP, so the app listens for real.
	const server = Bun.serve({
		port: 0,
		hostname: 'localhost',
		fetch: (req) => app?.fetch(req) ?? new Response(null, { status: 503 })
	});
	const BASE = `http://localhost:${server.port}`;
	const ORIGIN = 'http://localhost:5174';
	Object.assign(process.env, {
		AUTH_MODE: 'provider',
		API_URL: BASE,
		APP_ORIGIN: ORIGIN,
		RP_ID: 'localhost',
		BETTER_AUTH_SECRET: crypto.randomUUID() + crypto.randomUUID()
	});
	const local = await startTestLocal('agent-live');
	app = (await import('../api/index')).app;
	const { auth } = await import('../api/auth');
	const { config } = await import('../api/config');

	const ctx = await auth.$context;
	const user = await ctx.internalAdapter.createUser(
		{ name: 'Ada', email: 'ada@example.org' },
		{ method: 'passkey' }
	);
	await local.sql(
		`INSERT INTO account_role (user_id, role) VALUES ($1, 'admin')
		 ON CONFLICT (user_id) DO UPDATE SET role = 'admin'`,
		[user.id]
	);
	const session = await ctx.internalAdapter.createSession(user.id, false, {
		audience: config.audience
	});
	const cookie = `${session.token}.${await makeSignature(session.token, ctx.secret)}`;

	const ask = (path: string, init: RequestInit = {}) => fetch(`${BASE}/api/auth${path}`, init);
	const person = (path: string, init: RequestInit = {}) => {
		const headers = new Headers(init.headers);
		headers.set('origin', ORIGIN);
		headers.set('x-auth-cookies', `${ctx.authCookies.sessionToken.name}=${cookie}`);
		return ask(path, { ...init, headers });
	};
	const mcp = async (token: string) => {
		const res = await fetch(`${BASE}/mcp`, {
			method: 'POST',
			headers: {
				authorization: `Bearer ${token}`,
				'content-type': 'application/json',
				accept: 'application/json, text/event-stream'
			},
			body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} })
		});
		return res.status;
	};

	const client = await register(ask, 'Claude Code');
	const first = await redeem(
		ask,
		client,
		await approvedCode(person, client, config.mcpUrl),
		config.mcpUrl
	);
	const tokens = (await first.json()) as { access_token: string; refresh_token: string };
	const spare = await approvedCode(person, client, config.mcpUrl);
	const names = async () =>
		((await (await person('/agents/list')).json()) as ConnectedAgent[]).map(({ name, reach }) => [
			name,
			...reach
		]);
	expect(await mcp(tokens.access_token)).toBe(200);
	expect(await names()).toEqual([['Claude Code', 'live']]);

	expect((await person('/agents/disconnect', disconnect(client))).status).toBe(200);

	expect(await mcp(tokens.access_token)).toBe(401);
	expect((await renew(ask, client, tokens.refresh_token)).status).toBe(400);
	expect((await redeem(ask, client, spare, config.mcpUrl)).status).toBe(400);
	expect(await names()).toEqual([]);
	server.stop(true);
	await local.stop();
}

function onTheTables() {
	const local = useLocal('connected-agents');
	const BASE = 'http://localhost:8788';
	const LIVE = `${BASE}/mcp`;
	const NEXT = 'https://next.example.org/mcp';

	const build = () =>
		betterAuth({
			baseURL: BASE,
			basePath: '/api/auth',
			secret: crypto.randomUUID() + crypto.randomUUID(),
			database: local.ctx.db.pool,
			plugins: [
				jwt(),
				mcp({
					resource: LIVE,
					resources: [LIVE, NEXT],
					clientRegistrationDefaultResources: [LIVE, NEXT],
					clientRegistrationAllowedResources: [LIVE, NEXT],
					allowDynamicClientRegistration: true,
					allowUnauthenticatedClientRegistration: true,
					clientRegistrationDefaultApplicationType: 'infer',
					loginPage: `${BASE}/login/`,
					consentPage: `${BASE}/consent/`
				}),
				agents({ [LIVE]: 'live', [NEXT]: 'next' }),
				testUtils()
			]
		});
	let auth: ReturnType<typeof build>;
	/** Client ids of the agents below. */
	let code = '';
	let cloud = '';
	const people: Record<string, { id: string; headers: Headers }> = {};

	const at = (hour: number) => new Date(Date.UTC(2026, 11, 14, hour));
	const hashed = async (token: string) =>
		Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))).toString(
			'base64url'
		);

	async function approve(clientId: string, userId: string, resource: string) {
		const { adapter } = await auth.$context;
		const data = { clientId, userId, scopes: ['offline_access'], resources: [resource] };
		await adapter.create({
			model: 'oauthConsent',
			data: { ...data, createdAt: at(2), updatedAt: at(2) }
		});
	}
	async function token(clientId: string, userId: string, hour: number, revoked?: Date) {
		const { adapter } = await auth.$context;
		const value = `refresh-${clientId}-${userId}-${hour}`;
		const refresh = await adapter.create<Record<string, unknown>, { id: string }>({
			model: 'oauthRefreshToken',
			data: {
				token: await hashed(value),
				clientId,
				userId,
				scopes: ['offline_access'],
				resources: [LIVE],
				createdAt: at(hour),
				expiresAt: new Date(Date.now() + 86_400_000),
				revoked
			}
		});
		await adapter.create({
			model: 'oauthAccessToken',
			data: {
				token: `access-${value}`,
				clientId,
				userId,
				refreshId: refresh.id,
				scopes: ['offline_access'],
				createdAt: at(hour),
				expiresAt: new Date(Date.now() + 3_600_000)
			}
		});
		return value;
	}

	const ask = (path: string, init?: RequestInit) =>
		auth.handler(new Request(`${BASE}/api/auth${path}`, init));
	/** Asks with `who`'s session, as their browser does. */
	const as = (who: string) => (path: string, init?: RequestInit) => {
		const headers = new Headers(init?.headers);
		headers.set('origin', BASE);
		people[who].headers.forEach((value, name) => headers.set(name, value));
		return ask(path, { ...init, headers });
	};
	const list = async (who: string) =>
		(await (await as(who)('/agents/list')).json()) as ConnectedAgent[];
	/** How many tokens an agent holds for a person. */
	const held = async (clientId: string, who: string) =>
		Number(
			(
				await local.sql(
					`SELECT (SELECT count(*) FROM "oauthRefreshToken" WHERE "clientId" = $1 AND "userId" = $2)
					 + (SELECT count(*) FROM "oauthAccessToken" WHERE "clientId" = $1 AND "userId" = $2) AS n`,
					[clientId, people[who].id]
				)
			)[0].n
		);
	/** Imported once the local environment runs: identity.ts reads the config as it loads. */
	const identity = () => import('../api/identity');
	const onLive = async (clientId: string, who: string) =>
		(await identity()).agentClient({ azp: clientId, sub: people[who].id }, local.ctx.db);

	beforeAll(async () => {
		auth = build();
		await (await getMigrations(auth.options)).runMigrations();
		const { test: kit } = await auth.$context;
		for (const name of ['ada', 'bob']) {
			const user = await kit.saveUser(kit.createUser({ name, email: `${name}@example.org` }));
			people[name] = { id: user.id, headers: await kit.getAuthHeaders({ userId: user.id }) };
		}
	});

	test('one row per agent you approved: its name, reach, approval and last use, newest first', async () => {
		const { ada, bob } = people;
		expect(await list('ada')).toEqual([]);
		code = await register(ask, 'Claude Code');
		cloud = await register(ask);
		await approve(cloud, ada.id, NEXT);
		await approve(code, ada.id, LIVE);
		await approve(code, bob.id, LIVE);
		await token(code, ada.id, 3, at(4));
		await token(code, ada.id, 4);
		expect(await list('ada')).toEqual([
			{
				client: code,
				name: 'Claude Code',
				reach: ['live'],
				approved: at(2).toISOString(),
				used: at(4).toISOString()
			},
			{
				client: cloud,
				name: 'An app',
				reach: ['next'],
				approved: at(2).toISOString(),
				used: null
			}
		] as never);
		expect((await list('bob')).map((a) => a.client)).toEqual([code]);
	});

	test('Disconnect ends the approval, its renewals and its access on live, for you alone', async () => {
		const { ada, bob } = people;
		const mine = await token(code, ada.id, 5);
		const theirs = await token(code, bob.id, 5);
		expect(await onLive(code, 'ada')).toBe('Claude Code');
		// The renewal works until then, so its refusal below is Disconnect's doing.
		const before = await renew(ask, code, mine);
		expect(before.status).toBe(200);
		const { refresh_token: renewed } = (await before.json()) as { refresh_token: string };

		expect((await as('ada')('/agents/disconnect', disconnect(code))).status).toBe(200);

		expect((await list('ada')).map((a) => a.client)).toEqual([cloud]);
		expect((await renew(ask, code, renewed)).status).toBe(400);
		expect(await onLive(code, 'ada')).toBeNull();
		const left = await local.sql(
			`SELECT "userId" FROM "oauthAccessToken" WHERE "clientId" = $1
			 UNION SELECT "userId" FROM "oauthRefreshToken" WHERE "clientId" = $1`,
			[code]
		);
		expect(left).toEqual([{ userId: bob.id }]);
		expect(await onLive(code, 'bob')).toBe('Claude Code');
		expect((await renew(ask, code, theirs)).status).toBe(200);
		// Approving it again connects it again.
		await approve(code, ada.id, LIVE);
		expect(await onLive(code, 'ada')).toBe('Claude Code');
	});

	test('a token left without an approval is still listed, so it can be disconnected', async () => {
		const stray = await register(ask, 'Stray');
		await token(stray, people.bob.id, 6);
		const found = (await list('bob')).find((a) => a.client === stray);
		expect(found).toMatchObject({ name: 'Stray', reach: ['live'], approved: null });
		await as('bob')('/agents/disconnect', disconnect(stray));
		expect((await list('bob')).some((a) => a.client === stray)).toBe(false);
	});

	test.each([
		['next', NEXT],
		['no environment named', undefined]
	])('a code issued before Disconnect buys nothing after it (%s)', async (_, url) => {
		const late = await register(ask, 'Late');
		const first = await approvedCode(as('bob'), late, url);
		const spare = await approvedCode(as('bob'), late, url);
		// The same kind of code works while the approval stands.
		expect((await redeem(ask, late, first, url)).status).toBe(200);
		expect(await held(late, 'bob')).toBeGreaterThan(0);
		await as('bob')('/agents/disconnect', disconnect(late));

		const refused = await redeem(ask, late, spare, url);
		expect(refused.status).toBe(400);
		expect(await refused.json()).toMatchObject({ error: 'invalid_grant' });
		expect(await held(late, 'bob')).toBe(0);
	});

	test('a renewal in flight during Disconnect leaves no token behind', async () => {
		const busy = await register(ask, 'Busy');
		const res = await redeem(ask, busy, await approvedCode(as('bob'), busy, NEXT), NEXT);
		const { refresh_token } = (await res.json()) as { refresh_token: string };
		// Where Disconnect stands when the renewal passes it: the approval gone, the tokens not yet.
		await local.sql('DELETE FROM "oauthConsent" WHERE "clientId" = $1', [busy]);
		expect((await renew(ask, busy, refresh_token)).status).toBe(400);
		expect(await held(busy, 'bob')).toBe(0);
	});

	test('an expired token counts neither as reach nor as use', async () => {
		const old = await register(ask, 'Old');
		await approve(old, people.bob.id, NEXT);
		await token(old, people.bob.id, 7);
		const expire = 'UPDATE "oauthRefreshToken" SET "expiresAt" = $2 WHERE "clientId" = $1';
		await local.sql(expire, [old, at(8)]);
		expect((await list('bob')).find((a) => a.client === old)).toMatchObject({
			reach: ['next'],
			used: null
		});
	});

	test('only a signed-in session of this page lists or disconnects agents', async () => {
		expect((await ask('/agents/list')).status).toBe(401);
		expect((await ask('/agents/disconnect', disconnect(cloud))).status).toBe(401);
		expect((await list('ada')).some((a) => a.client === cloud)).toBe(true);
		// I-304: a session of next's or localhost's page is refused by auth.ts's hook.
		for (const path of ['/agents/list', '/agents/disconnect'])
			expect(FOREIGN_SESSION_PATHS.has(path)).toBe(false);
	});

	test('elsewhere an agent goes by its client id; live alone knows the approvals', async () => {
		const { agentClient } = await identity();
		expect(await agentClient({ azp: 'code', sub: 'u1' }, null)).toBe('code');
		expect(await agentClient({ sub: 'u1' }, null)).toBeNull();
	});

	test('the page shows the agents on their own: a refusal is a message, not a blank page', async () => {
		const row = {
			client: 'code',
			name: 'Claude Code',
			reach: ['live'],
			approved: null,
			used: null
		};
		const listed = await loadAgents(() => Promise.resolve({ data: [row], error: null }));
		expect(listed).toEqual({ ok: true, data: [row] });
		const refused = await loadAgents(() =>
			Promise.resolve({ data: null, error: { message: 'Down' } })
		);
		expect(refused).toEqual({ ok: false, stepUp: false, error: 'Down' });
		// A page of next or localhost says where agents are managed, not the hook's code.
		const foreign = await loadAgents(() =>
			Promise.resolve({ data: null, error: { message: 'session_foreign: sign in on this page' } })
		);
		expect(foreign).toEqual({ ok: false, stepUp: false, error: AGENTS_ON_LIVE });
		expect(AGENTS_ON_LIVE).toContain('maia.city');
		const page = await Bun.file('src/lib/Profile.svelte').text();
		// After the sessions, and the danger zone stays last.
		const order = ['sessions', 'agents', 'danger'].map((id) =>
			page.indexOf(`aria-labelledby="profile-${id}"`)
		);
		expect(order[0]).toBeGreaterThan(0);
		expect(order).toEqual([...order].sort((a, b) => a - b));
		expect(page).toContain("'/agents/disconnect'");
	});

	test('an agent reaches the MCP of live with a signed token until Disconnect, and not after', () => {
		const r = spawnSync('bun', ['--no-env-file', 'test', '--timeout', '60000', import.meta.path], {
			encoding: 'utf8',
			env: {
				PATH: process.env.PATH,
				HOME: process.env.HOME,
				TMPDIR: process.env.TMPDIR,
				[ROLE]: '1'
			},
			timeout: 60_000
		});
		expect(`${r.stdout}${r.stderr}`).toContain(' 1 pass');
		expect(r.status).toBe(0);
	});
}

if (process.env[ROLE]) test('as live', asLive);
else describe('connected agents', () => onTheTables());
