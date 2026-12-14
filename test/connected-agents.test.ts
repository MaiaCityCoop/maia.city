// I-449: the agents you approved, listed and disconnected on the account system's own tables
// (Better Auth's migrations on this file's database), through the endpoints the profile page calls.
import { beforeAll, expect, test } from 'bun:test';
import { mcp } from '@better-auth/mcp';
import { betterAuth } from 'better-auth';
import { getMigrations } from 'better-auth/db/migration';
import { jwt, testUtils } from 'better-auth/plugins';
import { agents, type ConnectedAgent } from '../api/agents';
import { FOREIGN_SESSION_PATHS } from '../api/audience';
import { loadAgents } from '../src/lib/profile-load';
import { useLocal } from './helpers/local';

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

/** Registers itself the way an agent does, and answers its client id. */
async function client(client_name?: string) {
	const res = await call('/oauth2/register', undefined, {
		client_name,
		redirect_uris: ['http://localhost:9/callback'],
		token_endpoint_auth_method: 'none',
		grant_types: ['authorization_code', 'refresh_token'],
		response_types: ['code']
	});
	return ((await res.json()) as { client_id: string }).client_id;
}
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

const call = (path: string, who?: string, body?: object) => {
	const headers = new Headers(who ? people[who].headers : {});
	headers.set('origin', BASE);
	if (body) headers.set('content-type', 'application/json');
	return auth.handler(
		new Request(`${BASE}/api/auth${path}`, {
			method: body ? 'POST' : 'GET',
			headers,
			body: body && JSON.stringify(body)
		})
	);
};
const list = async (who: string) =>
	(await (await call('/agents/list', who)).json()) as ConnectedAgent[];
const renew = (clientId: string, value: string) =>
	auth.handler(
		new Request(`${BASE}/api/auth/oauth2/token`, {
			method: 'POST',
			headers: { 'content-type': 'application/x-www-form-urlencoded' },
			body: new URLSearchParams({
				grant_type: 'refresh_token',
				refresh_token: value,
				client_id: clientId
			})
		})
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
	code = await client('Claude Code');
	cloud = await client();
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
	const before = await renew(code, mine);
	expect(before.status).toBe(200);
	const { refresh_token: renewed } = (await before.json()) as { refresh_token: string };

	expect((await call('/agents/disconnect', 'ada', { client: code })).status).toBe(200);

	expect((await list('ada')).map((a) => a.client)).toEqual([cloud]);
	expect((await renew(code, renewed)).status).toBe(400);
	expect(await onLive(code, 'ada')).toBeNull();
	const left = await local.sql(
		`SELECT "userId" FROM "oauthAccessToken" WHERE "clientId" = $1
		 UNION SELECT "userId" FROM "oauthRefreshToken" WHERE "clientId" = $1`,
		[code]
	);
	expect(left).toEqual([{ userId: bob.id }]);
	expect(await onLive(code, 'bob')).toBe('Claude Code');
	expect((await renew(code, theirs)).status).toBe(200);
	// Approving it again connects it again.
	await approve(code, ada.id, LIVE);
	expect(await onLive(code, 'ada')).toBe('Claude Code');
});

test('a token left without an approval is still listed, so it can be disconnected', async () => {
	const stray = await client('Stray');
	await token(stray, people.bob.id, 6);
	const found = (await list('bob')).find((a) => a.client === stray);
	expect(found).toMatchObject({ name: 'Stray', reach: ['live'], approved: null });
	await call('/agents/disconnect', 'bob', { client: stray });
	expect((await list('bob')).some((a) => a.client === stray)).toBe(false);
});

test('only a signed-in session of this page lists or disconnects agents', async () => {
	expect((await call('/agents/list')).status).toBe(401);
	expect((await call('/agents/disconnect', undefined, { client: cloud })).status).toBe(401);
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
	const row = { client: 'code', name: 'Claude Code', reach: ['live'], approved: null, used: null };
	const listed = await loadAgents(() => Promise.resolve({ data: [row], error: null }));
	expect(listed).toEqual({ ok: true, data: [row] });
	const refused = await loadAgents(() =>
		Promise.resolve({ data: null, error: { message: 'session_foreign' } })
	);
	expect(refused).toEqual({ ok: false, stepUp: false, error: 'session_foreign' });
	const page = await Bun.file('src/lib/Profile.svelte').text();
	// After the sessions, and the danger zone stays last.
	const order = ['sessions', 'agents', 'danger'].map((id) =>
		page.indexOf(`aria-labelledby="profile-${id}"`)
	);
	expect(order[0]).toBeGreaterThan(0);
	expect(order).toEqual([...order].sort((a, b) => a - b));
	expect(page).toContain("'/agents/disconnect'");
});
