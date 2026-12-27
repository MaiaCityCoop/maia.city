// Signing in has to end inside. On next it did not: the page was built to ask live's API who is
// there, live refuses every page but its own, and the sign-in form came back without a word.
import { expect, test } from 'bun:test';
import { sessionAudience } from '../api/audience';
import { LIVE_API_URL, LIVE_ORIGIN } from '../api/urls';
import { siteEnv, TARGETS, type Env } from '../scripts/deploy';
import { arrive, expiryOf } from '../src/lib/arrive';

const ENVS: Env[] = ['next', 'live'];

/** What the deployed API of an environment answers about a page, from its own settings. */
function server(env: Env, origin: string) {
	const ask = `const { config } = await import('./api/config.ts');
		console.log(JSON.stringify({ url: config.apiUrl, audience: config.audience,
			lets: config.isAllowedOrigin(${JSON.stringify(origin)}, '/api/op/app.boot') }));`;
	const run = Bun.spawnSync([process.execPath, '--no-env-file', '-e', ask], {
		env: { PATH: process.env.PATH, NEON_BRANCH: env, API_URL: TARGETS[env].api }
	});
	return JSON.parse(run.stdout.toString()) as { url: string; audience: string; lets: boolean };
}

test.each(ENVS)('the page of %s asks a server that lets it in', (env) => {
	const site = siteEnv(env);
	const page = TARGETS[env].app;
	const asked = ENVS.map((name) => server(name, page)).find(
		({ url }) => url === site.PUBLIC_API_URL
	)!;
	expect(asked.lets).toBe(true);
	// The passkey's session gives tokens for the page it was made on, and for no other server.
	const live = { origin: LIVE_ORIGIN, audience: 'maia-city:live' } as const;
	expect(sessionAudience(page, live)).toBe(asked.audience as never);
});

test('accounts live on live, whichever page asks, and a page says which one it is', () => {
	for (const env of ENVS) {
		expect(siteEnv(env).PUBLIC_AUTH_URL).toBe(LIVE_API_URL);
		expect(siteEnv(env).PUBLIC_ENV_NAME).toBe(env);
	}
	expect(siteEnv('next').PUBLIC_REALTIME_URL).not.toBe(siteEnv('live').PUBLIC_REALTIME_URL);
});

const tokenOf = (claims: object) =>
	`a.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.b`;

test('a token is read whatever letters its name has', () => {
	for (const name of ['Samuel', 'Jürgen', 'Zoë 🌻', 'why? ok~', 'c😀c😀c😀'])
		for (const pad of ['', 'x', 'xx'])
			expect(expiryOf(tokenOf({ pad, name, exp: 1234 }))).toBe(1234);
});

test('a passkey that worked while the server does not answer is said, not hidden', async () => {
	expect(await arrive(async () => 'me')).toBe('me');
	const lost = arrive(() => Promise.reject(new TypeError('Load failed')));
	expect(lost).rejects.toThrow(/passkey worked/);
});
