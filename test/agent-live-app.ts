// I-449: run by connected-agents-live.test.ts in a process of its own, because the account system is
// chosen by the environment. Boots the whole app as live does and prints what an agent gets there.
import { makeSignature } from 'better-auth/crypto';
import { approvedCode, redeem, register, renew } from './agent-sign-in';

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
const { startLocal } = await import('../api/local');
const local = await startLocal({
	dataDir: 'memory://',
	apiUrl: BASE,
	filesDir: `/tmp/maia-agent-live-${process.pid}`
});
app = (await import('../api/index')).app;
const { auth } = await import('../api/auth');
const { config } = await import('../api/config');

const ctx = await auth.$context;
const user = await ctx.internalAdapter.createUser(
	{ name: 'Ada', email: 'ada@example.org' },
	{ method: 'passkey' }
);
await local.adapters.db.pool.query(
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
const before = { mcp: await mcp(tokens.access_token) };
const names = async () =>
	((await (await person('/agents/list')).json()) as { name: string; reach: string[] }[]).map(
		({ name, reach }) => [name, ...reach]
	);
const listed = await names();
const disconnect = await person('/agents/disconnect', {
	method: 'POST',
	headers: { 'content-type': 'application/json' },
	body: JSON.stringify({ client })
});
const after = {
	disconnect: disconnect.status,
	mcp: await mcp(tokens.access_token),
	renewal: (await renew(ask, client, tokens.refresh_token)).status,
	code: (await redeem(ask, client, spare, config.mcpUrl)).status,
	listed: await names()
};
console.log(`RESULT ${JSON.stringify({ before, listed, after })}`);
server.stop(true);
await local.stop();
process.exit(0);
