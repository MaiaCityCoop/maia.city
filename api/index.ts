import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { cors } from 'hono/cors';
import { secureHeaders } from 'hono/secure-headers';
import { getAdapters } from './adapters';
import { allowed } from './arrivals';
import { githubCiKeys, verifyCiToken } from './ci';
import { config } from './config';
import { relayRequest, relayResponse } from './cookie-relay';
import { requireUser, resolveAgent, type AppEnv } from './identity';
import { deploymentReview, snapshotResponse, OpError, runCiOp, runSystem } from './ops';
import { voiceRoutes } from './routes/voice';
import { MAX_AUDIO_BYTES } from './ops';
import { jobs } from './routes/jobs';
import { polarWebhook } from './routes/polar';
import { postmarkWebhook } from './routes/postmark';
import { githubWebhook } from './routes/github';
import { zernioWebhook } from './routes/zernio';
import { opRoutes } from './routes/ops';
import { streamRoutes } from './routes/stream';
import { may } from './access';
import { invariantStats } from './invariant';
import { log } from './log';

const app = new Hono<AppEnv>();

app.use('*', secureHeaders());
/**
 * I-308: one limit on every request body, before any route (a webhook's verifier among them) reads
 * it: the largest body we take is a voice recording; a 5 MB blob in base64 is well under it.
 */
export const BODY_LIMIT = MAX_AUDIO_BYTES + 1024 * 1024;
app.use(
	'*',
	bodyLimit({ maxSize: BODY_LIMIT, onError: (c) => c.json({ error: 'too_large' }, 413) })
);
app.use(
	'*',
	cors({
		origin: (origin, c) => (config.isAllowedOrigin(origin, c.req.path) ? origin : null),
		allowMethods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
		allowHeaders: ['content-type', 'authorization', 'x-auth-cookies'],
		exposeHeaders: ['x-auth-set-cookies'],
		maxAge: 600
	})
);

// I-304: a browser session (relayed cookies) only ever comes from a page, which names its origin;
// without one it is refused, not waved through. Bearer tokens carry their own audience.
app.use('/api/*', async (c, next) => {
	if (!c.req.header('origin') && c.req.header('x-auth-cookies'))
		return c.json({ error: 'origin_required' }, 403);
	await next();
});

/** Set when the account system fails to start: the API stays up, sign-in answers 503. */
let accountSystemError: string | undefined;

app.get('/health', async (c) => {
	c.header('Cache-Control', 'no-store');
	const probe = new URL(c.req.url).searchParams.get('ready') === '1';
	let ok = !accountSystemError;
	if (probe && ok) {
		try {
			if (accounts) await accounts.auth.$context;
			await (await import('./ops')).releaseReadiness(!!accounts);
		} catch {
			// Signal an unavailable service without exposing database or auth errors.
			ok = false;
		}
	}
	// I-473: said on every plain read, never a reason for 503. The readiness probe leaves it out:
	// a release must not wait for the clock.
	const clock = probe
		? {}
		: {
				stopped: await import('./ops')
					.then(({ clockHealth }) =>
						clockHealth({
							maxAgeMs: (c.env as AppEnv['Bindings'] | undefined)?.clockMaxAgeMs
						})
					)
					.catch(() => "The clock's log cannot be read, so a stopped clock is not seen.")
			};
	return c.json(
		{
			ok,
			...(probe ? { ready: ok } : {}),
			...clock,
			env: config.env,
			commit: config.commit,
			bundle: config.bundle,
			invariants: invariantStats().total,
			accountSystem: config.isAccountSystem,
			authUrl: config.authUrl
		},
		ok ? 200 : 503
	);
});

/** Starts Better Auth; any failure is logged with its full stack instead of killing the function. */
export async function startAccountSystem(): Promise<typeof import('./auth') | null> {
	try {
		return await import('./auth');
	} catch (e) {
		accountSystemError = e instanceof Error ? e.message : String(e);
		log('error', 'account_system.start_failed', { error: e });
		return null;
	}
}

// Accounts and passkeys exist only in the account system (live).
const accounts = config.isAccountSystem ? await startAccountSystem() : null;
if (accountSystemError !== undefined) {
	app.all('/api/auth/*', (c) => c.json({ error: 'account_system_unavailable' }, 503));
}
if (accounts) {
	const { auth } = accounts;
	// OAuth discovery for MCP clients (RFC 8414): live is the authorization server.
	const { oauthProviderAuthServerMetadata, oauthProviderOpenIdConfigMetadata } = await import(
		'@better-auth/oauth-provider'
	);
	app.get('/.well-known/oauth-authorization-server', (c) =>
		oauthProviderAuthServerMetadata(auth)(c.req.raw)
	);
	app.get('/.well-known/openid-configuration', (c) =>
		oauthProviderOpenIdConfigMetadata(auth)(c.req.raw)
	);
	app.on(['GET', 'POST'], '/api/auth/*', async (c) =>
		relayResponse(await auth.handler(relayRequest(c.req.raw)))
	);
}

// PGlite only: live-query streams and signed file downloads (capability URLs, no JWT).
// I-11: whether a signed release covers a next commit; public, the deploy and the promotion read it.
// I-335: the op release.status, run as the release reader's declared principal.
app.get('/release/signed', async (c) =>
	c.json((await runSystem('release', 'release.status', { sha: null })) as never)
);
app.get('/release/:sha', async (c) => {
	const sha = c.req.param('sha');
	if (!/^[0-9a-f]{40}$/.test(sha)) return c.json({ error: 'bad_sha' }, 400);
	return c.json((await runSystem('release', 'release.status', { sha })) as never);
});

// I-319: one PR's snapshot (pr_facts), public as the repository is; scripts/wait-pr.ts reads it
// instead of asking GitHub. The op pipeline.pr, run as the PR reader's declared principal.
app.get('/pr/:number', async (c) => {
	const pr = Number(c.req.param('number'));
	if (!Number.isInteger(pr) || pr <= 0) return c.json({ error: 'bad_input' }, 400);
	const row = await runSystem('prs', 'pipeline.pr', { pr });
	return row ? c.json(row as never) : c.json({ error: 'not_found' }, 404);
});

app.get('/live/:id', (c) => {
	const live = getAdapters().live as { stream?: (id: string) => Response | null };
	return live.stream?.(c.req.param('id')) ?? c.json({ error: 'not_found' }, 404);
});
app.get('/files/*', async (c) => {
	const files = getAdapters().files as { serve?: (req: Request) => Promise<Response | null> };
	return (await files.serve?.(c.req.raw)) ?? c.json({ error: 'not_found' }, 404);
});

// Every environment is an OAuth-protected MCP resource (RFC 9728) whose tokens come from live.
const resourceMetadata = () => ({
	resource: config.mcpUrl,
	authorization_servers: [config.authUrl],
	bearer_methods_supported: ['header'],
	artifact_name: `Maia City (${config.env})`
});
app.get('/.well-known/oauth-protected-resource', (c) => c.json(resourceMetadata()));
app.get('/.well-known/oauth-protected-resource/mcp', (c) => c.json(resourceMetadata()));

// MCP for agents: OAuth tokens from live (passkey + consent), same ops, admins only.
app.all('/mcp', async (c) => {
	const user = await resolveAgent(c.req.header('authorization'));
	if (!user)
		return c.json({ error: 'unauthorized' }, 401, {
			'www-authenticate': `Bearer resource_metadata="${config.apiUrl}/.well-known/oauth-protected-resource/mcp"`
		});
	// Agents act with the caller's role here, and only admins get MCP at all.
	if (!may(user, 'mcp.use'))
		return c.json({ error: 'forbidden', reason: 'MCP is for admins only' }, 403);
	await allowed(user);
	// Loaded on first use: the MCP SDK evaluates zod schemas at import time.
	const { handleMcp } = await import('./mcp');
	return handleMcp(c.req.raw, user);
});

// Scheduled jobs (I-101): due-only, input-free, counts out; see api/routes/jobs.ts.
app.route('/jobs', jobs);
// I-128: Zernio reports what happened to a post; signed, see api/routes/zernio.ts.
app.route('/webhooks/zernio', zernioWebhook);
// I-220: GitHub reports PR and workflow changes; the board and the reconcile pass act on them.
app.route('/webhooks/github', githubWebhook);
// I-134: Polar reports a customer's subscriptions; signed, see api/routes/polar.ts.
app.route('/webhooks/polar', polarWebhook);
// I-148: Postmark reports mail events and inbound mail; basic auth, see api/routes/postmark.ts.
app.route('/webhooks/postmark', postmarkWebhook);

// Snapshot delivery and billing sync: GitHub Actions OIDC tokens only (see api/ci.ts), never a browser or an agent.
// I-410: the keys come with the request (app.fetch(req, { ciKeys }) in tests), GitHub's otherwise.
app.post('/ci/:name', async (c) => {
	const runtime = getAdapters();
	if (c.req.param('name') === 'snapshot.review')
		return deploymentReview(c.req.raw, config.github.acceptSnapshots, runtime, runtime.ports.forge);
	const keys = (c.env as AppEnv['Bindings'] | undefined)?.ciKeys ?? githubCiKeys;
	if (
		['snapshot.plan', 'snapshot.report', 'snapshot.stage', 'snapshot.observe'].includes(
			c.req.param('name')
		)
	)
		return snapshotResponse(
			c.req.raw,
			config.github.acceptSnapshots,
			() => runtime.db.pool,
			keys,
			config.github.acceptSnapshots && c.req.param('name') === 'snapshot.stage'
				? runtime.ports.forge
				: null,
			runtime.files
		);
	const ci = await verifyCiToken(c.req.header('authorization'), keys);
	return c.json(
		await runCiOp(c.req.param('name'), await c.req.json().catch(() => ({})), ci, runtime)
	);
});

// Everything else is locked: a valid live-account JWT is required, and a browser
// request must come from an origin allowed for this path (CORS only covers reads).
app.use('/api/*', async (c, next) => {
	const origin = c.req.header('origin');
	if (origin && !config.isAllowedOrigin(origin, c.req.path))
		return c.json({ error: 'forbidden_origin' }, 403);
	await next();
});
app.use('/api/*', requireUser);
app.get('/api/me', (c) => c.json({ ...c.get('user'), env: config.env }));
app.route('/api/op', opRoutes);
app.route('/api/stream', streamRoutes);
app.route('/api/voice', voiceRoutes);

app.notFound((c) => c.json({ error: 'not_found' }, 404));
app.onError((err, c) => {
	if (err instanceof OpError) return c.json({ error: err.code }, err.status);
	log('error', 'request.failed', { method: c.req.method, path: c.req.path, error: err });
	return c.json({ error: 'internal' }, 500);
});

export { app };
