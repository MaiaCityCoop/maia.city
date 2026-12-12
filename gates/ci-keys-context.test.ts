// G (I-410) The key set that verifies a CI token is injected where the request is handled, never
// swapped in a module. verifyCiToken takes the keys it trusts as an argument; the /ci route takes
// them from the request's bindings (app.fetch(req, { ciKeys })) and falls back to GitHub's
// published OIDC keys (ci.githubCiKeys). No test setter for CI keys is left in api/: a test hands its local keys to
// the call or the fetch, and a request without them is checked against GitHub's keys only.
import { beforeAll, expect, test } from 'bun:test';
import { useLocal } from '../test/helpers/local';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type JWK } from 'jose';

const files = (dir: string): string[] =>
	readdirSync(dir).flatMap((f) => {
		const p = join(dir, f);
		return statSync(p).isDirectory() ? files(p) : /\.(ts|svelte)$/.test(p) ? [p] : [];
	});

let app: { fetch: (req: Request, env?: unknown) => Response | Promise<Response> };
let ci: typeof import('../api/ci');
let keys: ReturnType<typeof createLocalJWKSet>;
let sign: (claims: Record<string, unknown>) => Promise<string>;
useLocal('ci-keys');

beforeAll(async () => {
	ci = await import('../api/ci');
	app = (await import('../api/index')).app as never;
	const { publicKey, privateKey } = await generateKeyPair('RS256');
	const jwk: JWK = { ...(await exportJWK(publicKey)), kid: 'k1', alg: 'RS256' };
	keys = createLocalJWKSet({ keys: [jwk] });
	sign = (claims) =>
		new SignJWT(claims)
			.setProtectedHeader({ alg: 'RS256', kid: 'k1' })
			.setIssuer(ci.CI_ISSUER)
			.setAudience(ci.CI_AUDIENCE)
			.setIssuedAt()
			.setExpirationTime('5m')
			.sign(privateKey);
});

const claims = () => ({
	repository: ci.CI_REPOSITORY,
	job_workflow_ref: ci.CI_BILLING_WORKFLOW,
	event_name: 'workflow_dispatch',
	ref: 'refs/heads/main',
	sha: 'a'.repeat(40),
	run_id: '1'
});

test('api/ exports no setter for the CI keys and holds no swappable key set', () => {
	const ciSource = readFileSync('api/ci.ts', 'utf8');
	expect(ciSource).not.toMatch(/export\s+(async\s+)?function\s+(set|use)\w*\s*\(/);
	expect(ciSource).not.toMatch(/^let\s/m);
	const setter = ['use', 'Ci', 'Keys'].join('');
	const users = ['api', 'scripts', 'src', 'test', 'gates']
		.flatMap(files)
		.filter((f) => readFileSync(f, 'utf8').includes(setter));
	expect(users).toEqual([]);
});

test('verifyCiToken trusts exactly the key set it is handed', async () => {
	const token = `Bearer ${await sign(claims())}`;
	const accepted = await ci.verifyCiToken(token, keys);
	expect(accepted.event).toBe('push');
	expect(accepted).toMatchObject({ pr: null, runner: 'billing' });
	const other = createLocalJWKSet({
		keys: [
			{
				...(await exportJWK((await generateKeyPair('RS256')).publicKey)),
				kid: 'k1',
				alg: 'RS256'
			}
		]
	});
	await expect(ci.verifyCiToken(token, other)).rejects.toMatchObject({ status: 401 });
});

test('the /ci route trusts the keys in the request bindings, and only those', async () => {
	const req = async (token = true) =>
		new Request('http://localhost/ci/billing.sync', {
			method: 'POST',
			headers: {
				...(token ? { authorization: `Bearer ${await sign(claims())}` } : {}),
				'content-type': 'application/json'
			},
			body: '[]'
		});
	// Handed the local keys, the token verifies and schema validation rejects the invalid body before the operation runs.
	expect((await app.fetch(await req(), { ciKeys: keys })).status).toBe(400);
	// Handed other keys, the same token is refused before any op runs: no key set lingers.
	const other = createLocalJWKSet({
		keys: [
			{
				...(await exportJWK((await generateKeyPair('RS256')).publicKey)),
				kid: 'k1',
				alg: 'RS256'
			}
		]
	});
	expect((await app.fetch(await req(), { ciKeys: other })).status).toBe(401);
	expect((await app.fetch(await req(false), { ciKeys: keys })).status).toBe(401);
});
