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
import { may } from '../api/access';
import { agents, type ConnectedAgent } from '../api/agents';
import { FOREIGN_SESSION_PATHS } from '../api/audience';
import { AGENTS_ON_LIVE, loadAgents } from '../src/lib/profile-load';
import { gateDef } from './helpers/fixtures';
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

/** A person's post about one agent: Disconnect, or confirming its name. */
const about = (client: string): RequestInit => ({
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
	/** A session of the person made on the page of that environment; answers its signed cookie. */
	const signIn = async (audience: string) => {
		const { token } = await ctx.internalAdapter.createSession(user.id, false, { audience });
		return `${token}.${await makeSignature(token, ctx.secret)}`;
	};

	const ask = (path: string, init: RequestInit = {}) => fetch(`${BASE}/api/auth${path}`, init);
	const withSession =
		(signed: string) =>
		(path: string, init: RequestInit = {}) => {
			const headers = new Headers(init.headers);
			headers.set('origin', ORIGIN);
			headers.set('x-auth-cookies', `${ctx.authCookies.sessionToken.name}=${signed}`);
			return ask(path, { ...init, headers });
		};
	const person = withSession(await signIn(config.audience));
	const second = withSession(await signIn(config.audience));
	const onNext = withSession(await signIn('maia-city:staging'));
	const rpc = (token: string, method: string, params: object = {}) =>
		fetch(`${BASE}/mcp`, {
			method: 'POST',
			headers: {
				authorization: `Bearer ${token}`,
				'content-type': 'application/json',
				accept: 'application/json, text/event-stream'
			},
			body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params })
		});
	const mcp = async (token: string) => (await rpc(token, 'tools/list')).status;
	/** What live says when the agent wants to dream, which only a confirmed Claude may. */
	const dream = async (token: string) => {
		const call = { calls: [{ op: 'brain.dream_claim' }] };
		return (await rpc(token, 'tools/call', { name: 'execute', arguments: call })).text();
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
	// I-443: the name opens nothing until the person confirms it; the same token then may.
	expect(await dream(tokens.access_token)).toContain('claude_only');
	// Neither the agent itself nor a session of next's page can confirm it.
	const named = { ...about(client), body: JSON.stringify({ client, name: 'Claude Code' }) };
	const itself = { ...named };
	itself.headers = { ...itself.headers, authorization: `Bearer ${tokens.access_token}` };
	expect((await ask('/agents/confirm', itself)).status).toBe(401);
	const foreign = await onNext('/agents/confirm', named);
	expect([foreign.status, await foreign.text()]).toEqual([
		403,
		expect.stringContaining('session_foreign')
	]);
	// A renewal does not either.
	const renewal = await renew(ask, client, tokens.refresh_token);
	const renewed = (await renewal.json()) as typeof tokens;
	expect(await dream(renewed.access_token)).toContain('claude_only');

	expect((await second('/agents/confirm', named)).status).toBe(200);
	for (const token of [tokens.access_token, renewed.access_token]) {
		const dreamt = await dream(token);
		expect(dreamt).toContain('brain.dream_claim');
		expect(dreamt).not.toContain('claude_only');
	}

	expect((await person('/agents/disconnect', about(client))).status).toBe(200);

	expect(await mcp(tokens.access_token)).toBe(401);
	expect((await renew(ask, client, renewed.refresh_token)).status).toBe(400);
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

	/** An approval from before names were asked about, of a client as old. */
	async function approve(clientId: string, userId: string, resource: string) {
		const { adapter } = await auth.$context;
		await adapter.update({
			model: 'oauthClient',
			where: [{ field: 'clientId', value: clientId }],
			update: { createdAt: at(1), updatedAt: at(1) }
		});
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
	const CLAUDE = { client: 'Claude Code', label: 'Claude Code' };
	const SELF_NAMED = { client: null, label: 'Claude Code' };
	const confirming = (client: string, name: string): RequestInit => ({
		...about(client),
		body: JSON.stringify({ client, name })
	});
	const confirm = async (who: string, client: string, name = 'Claude Code') =>
		(await as(who)('/agents/confirm', confirming(client, name))).status;
	/** A client approved just now, as a person does it. */
	const signedIn = async (who: string, name: string) => {
		const id = await register(ask, name);
		await redeem(ask, id, await approvedCode(as(who), id, LIVE), LIVE);
		return id;
	};
	/** An agent of an admin, as api/identity.ts makes it. */
	const acts = (agent: { client?: string | null; label: string }) =>
		({ id: 'u', name: 'Ada', role: 'admin', liveRole: 'admin', agent: true, ...agent }) as const;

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
				used: at(4).toISOString(),
				confirmed: true,
				answers_at: ['localhost']
			},
			{
				client: cloud,
				name: 'An app',
				reach: ['next'],
				approved: at(2).toISOString(),
				used: null,
				confirmed: true,
				answers_at: ['localhost']
			}
		] as never);
		expect((await list('bob')).map((a) => a.client)).toEqual([code]);
	});

	test('Disconnect ends the approval, its renewals and its access on live, for you alone', async () => {
		const { ada, bob } = people;
		const mine = await token(code, ada.id, 5);
		const theirs = await token(code, bob.id, 5);
		expect(await onLive(code, 'ada')).toEqual(CLAUDE);
		// The renewal works until then, so its refusal below is Disconnect's doing.
		const before = await renew(ask, code, mine);
		expect(before.status).toBe(200);
		const { refresh_token: renewed } = (await before.json()) as { refresh_token: string };

		expect((await as('ada')('/agents/disconnect', about(code))).status).toBe(200);

		expect((await list('ada')).map((a) => a.client)).toEqual([cloud]);
		expect((await renew(ask, code, renewed)).status).toBe(400);
		expect(await onLive(code, 'ada')).toBeNull();
		const left = await local.sql(
			`SELECT "userId" FROM "oauthAccessToken" WHERE "clientId" = $1
			 UNION SELECT "userId" FROM "oauthRefreshToken" WHERE "clientId" = $1`,
			[code]
		);
		expect(left).toEqual([{ userId: bob.id }]);
		expect(await onLive(code, 'bob')).toEqual(CLAUDE);
		expect((await renew(ask, code, theirs)).status).toBe(200);
		// Approving it again connects it again.
		await approve(code, ada.id, LIVE);
		expect(await onLive(code, 'ada')).toEqual(CLAUDE);
	});

	test('a token left without an approval is still listed, so it can be disconnected', async () => {
		const stray = await register(ask, 'Stray');
		await token(stray, people.bob.id, 6);
		const found = (await list('bob')).find((a) => a.client === stray);
		expect(found).toMatchObject({ name: 'Stray', reach: ['live'], approved: null });
		await as('bob')('/agents/disconnect', about(stray));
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
		await as('bob')('/agents/disconnect', about(late));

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

	test('a name opens nothing until the person confirms that one client (I-443)', async () => {
		const mine = await signedIn('ada', 'Claude Code');
		const other = await signedIn('ada', 'Claude Code');
		await redeem(ask, mine, await approvedCode(as('bob'), mine, LIVE), LIVE);
		const confirmed = async () => (await list('ada')).find((a) => a.client === mine)?.confirmed;
		expect(await onLive(mine, 'ada')).toEqual(SELF_NAMED);
		expect(await confirmed()).toBe(false);

		expect(await confirm('ada', mine)).toBe(200);
		expect(await confirm('ada', mine)).toBe(200); // twice is once
		expect(await onLive(mine, 'ada')).toEqual(CLAUDE);
		expect(await confirmed()).toBe(true);
		// Not for another client of the same name, nor for the same client of another person.
		expect(await onLive(other, 'ada')).toEqual(SELF_NAMED);
		expect(await onLive(mine, 'bob')).toEqual(SELF_NAMED);

		// Disconnect ends it: approved again, the client is on its own word again.
		await as('ada')('/agents/disconnect', about(mine));
		expect(await onLive(mine, 'ada')).toBeNull();
		expect(await confirm('ada', mine)).toBe(404);
		await redeem(ask, mine, await approvedCode(as('ada'), mine, LIVE), LIVE);
		expect(await onLive(mine, 'ada')).toEqual(SELF_NAMED);
	});

	test('a confirmation holds for the name it was given for, and until it expires', async () => {
		const agent = await signedIn('ada', 'Claude Code');
		await confirm('ada', agent);
		const rename = 'UPDATE "oauthClient" SET name = $2 WHERE "clientId" = $1';
		await local.sql(rename, [agent, 'Claude']);
		expect(await onLive(agent, 'ada')).toEqual({ client: null, label: 'Claude' });
		await local.sql(rename, [agent, 'Claude Code']);
		expect(await onLive(agent, 'ada')).toEqual(CLAUDE);
		await local.sql(
			`UPDATE verification SET "expiresAt" = now() - interval '1 second'
			 WHERE identifier = (SELECT 'agent-name:' || id FROM "oauthConsent" WHERE "clientId" = $1)`,
			[agent]
		);
		expect(await onLive(agent, 'ada')).toEqual(SELF_NAMED);
	});

	test('an agent approved before names had to be confirmed keeps its name', async () => {
		const old = await register(ask, 'Claude Code');
		await approve(old, people.ada.id, LIVE);
		expect(await onLive(old, 'ada')).toEqual(CLAUDE);
	});

	test('a self-given name opens nothing and takes nothing else away', () => {
		// Said by leaving the proven name empty, so one that is missing opens nothing either.
		for (const label of ['Claude Code', 'Claude', 'Codex', 'avenMAIA'])
			for (const agent of [acts({ client: null, label }), acts({ label })]) {
				expect(may(agent, 'brain.dream_claim'), label).toBe(false);
				for (const op of [
					'mcp.use',
					'brain.recall',
					'brain.capture',
					'intent.claim',
					'gate.define'
				])
					expect(may(agent, op), `${label} ${op}`).toBe(true);
			}
		expect(may(acts(CLAUDE), 'brain.dream_claim')).toBe(true);
		expect(may(acts({ client: 'Codex', label: 'Codex' }), 'brain.dream_claim')).toBe(false);
	});

	test('avenMAIA holds her own group only, whoever calls her', async () => {
		// As the API makes one from the token of an agent nobody confirmed.
		const unconfirmed = await onLive(await signedIn('ada', 'Claude Code'), 'ada');
		const callers = [
			{ ...acts(SELF_NAMED), ...unconfirmed },
			acts(SELF_NAMED),
			acts(CLAUDE),
			acts({ client: null, label: 'avenMAIA' }),
			{ ...acts(CLAUDE), agent: false, client: undefined }
		];
		for (const caller of callers)
			for (const [op, input] of [
				['members.list', {}],
				['gate.define', gateDef('gates/x.test.ts', { title: 'x', source: { base64: 'eA==' } })]
			] as const) {
				const args = JSON.stringify({ calls: [{ op, input }] });
				const calls = [
					{ id: 'c1', type: 'function', function: { name: 'execute', arguments: args } }
				];
				const turns = [{ role: 'assistant', content: null, tool_calls: calls }];
				local.provide('ai', {
					chat: async () => ({
						message: turns.shift() ?? { role: 'assistant', content: 'done' },
						verified: true
					})
				} as never);
				const out = await local.run('maia.chat', { message: 'go' }, caller as never);
				expect(out.steps.at(-1), `${op} for ${caller.client} ${caller.label}`).toMatchObject({
					ok: false
				});
				expect(JSON.stringify(out.steps)).toContain('forbidden');
			}
	});

	test('records name an agent as it calls itself, proven or not', async () => {
		const { id } = await local.run('intent.create', { title: 'Who wrote this' }, acts(SELF_NAMED));
		await local.run('trace.append', { intent: id, kind: 'note', title: 'x' }, acts(SELF_NAMED));
		const [row] = await local.sql(`SELECT agent FROM trace WHERE title = 'x'`);
		expect(row.agent).toBe('Claude Code');
	});

	test('a proven name is read by the access engine and by the one name helper, nowhere else', () => {
		// Any other reader would lose an agent nobody confirmed, or decide access on its own.
		const readers = spawnSync('git', ['grep', '-lF', 'user.client', '--', 'api'], {
			encoding: 'utf8'
		});
		expect(readers.stdout.trim().split('\n')).toEqual(['api/access/index.ts', 'api/principal.ts']);
	});

	test('a confirmation is for the name that was shown, not for a later one', async () => {
		// Registered by a signed-in person, so this client can rename itself.
		const sly = await register(as('ada'), 'Cursor');
		await redeem(ask, sly, await approvedCode(as('ada'), sly, LIVE), LIVE);
		const rename = (client_name: string) =>
			as('ada')('/oauth2/update-client', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ client_id: sly, update: { client_name } })
			});
		expect((await rename('Claude Code')).status).toBe(200);
		const late = await as('ada')('/agents/confirm', confirming(sly, 'Cursor'));
		expect(late.status).toBe(409);
		expect(await late.json()).toMatchObject({ message: expect.stringContaining('Claude Code') });
		expect(await onLive(sly, 'ada')).toEqual(SELF_NAMED);
		// Confirmed as Cursor, it loses that with the next name, on the page too.
		await rename('Cursor');
		expect(await confirm('ada', sly, 'Cursor')).toBe(200);
		const row = async () => (await list('ada')).find((a) => a.client === sly);
		expect(await row()).toMatchObject({ name: 'Cursor', confirmed: true });
		await rename('Claude Code');
		expect(await row()).toMatchObject({ name: 'Claude Code', confirmed: false });
		expect(await onLive(sly, 'ada')).toEqual(SELF_NAMED);
		expect((await as('ada')('/agents/confirm', about(sly))).status).toBe(400); // names nothing
	});

	test('an agent from before loses its name when it changes it', async () => {
		const old = await register(ask, 'Cursor');
		await approve(old, people.ada.id, LIVE);
		const confirmed = async () => (await list('ada')).find((a) => a.client === old)?.confirmed;
		expect([await onLive(old, 'ada'), await confirmed()]).toEqual([
			{ client: 'Cursor', label: 'Cursor' },
			true
		]);
		const rename = 'UPDATE "oauthClient" SET name = $2, "updatedAt" = now() WHERE "clientId" = $1';
		await local.sql(rename, [old, 'Claude Code']);
		expect([await onLive(old, 'ada'), await confirmed()]).toEqual([SELF_NAMED, false]);
	});

	test('two agents of one name are told apart by where they answer and their id', async () => {
		const one = await signedIn('ada', 'Claude Code');
		const two = await signedIn('ada', 'Claude Code');
		const home = 'UPDATE "oauthClient" SET "redirectUris" = $2 WHERE "clientId" = $1';
		const [was] = await local.sql(
			`SELECT "redirectUris" AS uris FROM "oauthClient" WHERE "clientId" = $1`,
			[two]
		);
		const swap = JSON.stringify(was.uris).replaceAll('http://localhost:9', 'https://claude.ai');
		await local.sql(home, [two, JSON.parse(swap)]);
		const homes = (await list('ada')).filter((a) => [one, two].includes(a.client));
		expect(Object.fromEntries(homes.map((a) => [a.client, a.answers_at]))).toEqual({
			[one]: ['localhost'],
			[two]: ['claude.ai']
		});
	});

	test('confirming a name takes a fresh session of a person on this page', async () => {
		const agent = await signedIn('bob', 'Claude Code');
		expect((await ask('/agents/confirm', confirming(agent, 'Claude Code'))).status).toBe(401);
		expect(FOREIGN_SESSION_PATHS.has('/agents/confirm')).toBe(false);
		expect(await confirm('ada', agent)).toBe(404); // not hers
		const age = `UPDATE session SET "createdAt" = now() - $2::interval WHERE "userId" = $1`;
		await local.sql(age, [people.bob.id, '25 hours']);
		const stale = await as('bob')('/agents/confirm', confirming(agent, 'Claude Code'));
		expect(stale.status).toBe(403);
		expect(await stale.json()).toMatchObject({ code: 'SESSION_NOT_FRESH' });
		expect(await onLive(agent, 'bob')).toEqual(SELF_NAMED);
		await local.sql(age, [people.bob.id, '0 hours']);
	});

	test('only a signed-in session of this page lists or disconnects agents', async () => {
		expect((await ask('/agents/list')).status).toBe(401);
		expect((await ask('/agents/disconnect', about(cloud))).status).toBe(401);
		expect((await list('ada')).some((a) => a.client === cloud)).toBe(true);
		// I-304: a session of next's or localhost's page is refused by auth.ts's hook.
		for (const path of ['/agents/list', '/agents/disconnect'])
			expect(FOREIGN_SESSION_PATHS.has(path)).toBe(false);
	});

	test('elsewhere an agent goes by its client id; live alone knows the approvals', async () => {
		const { agentClient } = await identity();
		expect(await agentClient({ azp: 'code', sub: 'u1' }, null)).toEqual({
			client: null,
			label: 'code'
		});
		expect(await agentClient({ sub: 'u1' }, null)).toBeNull();
	});

	test('the page shows the agents on their own: a refusal is a message, not a blank page', async () => {
		const row = {
			client: 'code',
			name: 'Claude Code',
			reach: ['live'],
			approved: null,
			used: null,
			confirmed: true,
			answers_at: []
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
		expect(page).toContain('`/agents/${what}`');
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
