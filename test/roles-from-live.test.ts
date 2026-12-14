// I-465: a role is granted on live only, where a person proves it with their passkey (I-305). Every
// other deployed environment (next, main, previews) has no roles of its own: it takes them from
// live's signed token. Asked over HTTP of the whole app, booted as each environment. The environment
// is read once per process, so this suite starts itself again in that role.
import { expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import { startTestLocal } from './helpers/local';

/** Set for a run that is the deployed app: the name of its environment. */
const ROLE = 'ROLES_FROM_LIVE_ENV';
type Role = 'admin' | 'traveler';

/** A stand-in for live: it signs who a person is and their live role, and publishes its key. */
async function accountSystem() {
	const { privateKey, publicKey } = await generateKeyPair('EdDSA');
	const jwk = { ...(await exportJWK(publicKey)), kid: 'live', alg: 'EdDSA' };
	const server = Bun.serve({
		port: 0,
		hostname: 'localhost',
		fetch: () => Response.json({ keys: [jwk] })
	});
	const url = `http://localhost:${server.port}`;
	const token = (id: string, role: Role, audience: string, more: object = {}) =>
		new SignJWT({ name: id, role, ...more })
			.setProtectedHeader({ alg: 'EdDSA', kid: 'live' })
			.setSubject(id)
			.setIssuer(url)
			.setAudience(audience)
			.setIssuedAt()
			.setExpirationTime('5m')
			.sign(privateKey);
	return { url, token, stop: () => server.stop(true) };
}

async function asDeployed(env: string) {
	const live = await accountSystem();
	Object.assign(process.env, {
		NEON_BRANCH: env,
		API_URL: 'https://api.example.org',
		AUTH_URL: live.url
	});
	const local = await startTestLocal('roles-from-live');
	const { app } = await import('../api/index');
	const { config } = await import('../api/config');
	expect([config.env, config.isAccountSystem]).toEqual([env, false]);
	const op = async (token: string, name: string, input: object = {}) => {
		const res = await app.request(`/api/op/${name}`, {
			method: 'POST',
			headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
			body: JSON.stringify(input)
		});
		return { status: res.status, body: (await res.json()) as any };
	};
	const sam = await live.token('u-sam', 'admin', config.audience);
	const bo = await live.token('u-bo', 'traveler', config.audience);
	const roleOf = async (token: string) => (await op(token, 'app.boot')).body.me.role as Role;
	const kept = async (id: string) =>
		(await local.sql('SELECT role FROM member WHERE user_id = $1', [id]))[0].role;
	expect([await roleOf(sam), await roleOf(bo)]).toEqual(['admin', 'traveler']);

	// No request changes a role here, whatever it asks for or brings along.
	const proof = { id: 'made-up', response: { clientDataJSON: '' } };
	for (const input of [
		{ id: 'u-bo', role: 'admin' },
		{ id: 'u-bo', role: 'traveler' },
		{ id: 'u-bo', role: null },
		{ id: 'u-bo', role: 'admin', response: proof },
		{ id: 'u-nobody', role: 'admin' }
	])
		expect(await op(sam, 'members.set_role', input)).toMatchObject({
			status: 403,
			body: { error: expect.stringContaining('roles_on_live') }
		});
	expect(await op(sam, 'members.role_challenge', { id: 'u-bo', role: 'admin' })).toMatchObject({
		status: 403,
		body: { error: expect.stringContaining('roles_on_live') }
	});
	expect((await op(bo, 'members.set_role', { id: 'u-bo', role: 'admin' })).status).toBe(403);
	expect((await op(bo, 'members.set_role', { id: 'u-sam', role: null })).status).toBe(403);
	expect([await kept('u-bo'), await kept('u-sam')]).toEqual([null, null]);
	const audits = await local.sql(`SELECT 1 FROM member_audit WHERE action = 'role'`);
	expect(audits).toEqual([]);

	// A role kept here from before opens nothing and takes nothing away.
	await local.sql(`UPDATE member SET role = 'admin' WHERE user_id = 'u-bo'`);
	await local.sql(`UPDATE member SET role = 'traveler' WHERE user_id = 'u-sam'`);
	expect([await roleOf(bo), await roleOf(sam)]).toEqual(['traveler', 'admin']);
	expect((await op(bo, 'members.list')).status).toBe(403);
	const agent = await live.token('u-bo', 'traveler', config.mcpUrl, { agent: true, azp: 'c-1' });
	const mcp = await app.request('/mcp', {
		method: 'POST',
		headers: { authorization: `Bearer ${agent}`, 'content-type': 'application/json' },
		body: '{}'
	});
	expect(mcp.status).toBe(403);
	const listed = (await op(sam, 'members.list')).body;
	expect(listed.roles_here).toBe(false);
	const shown = (id: string) => listed.members.find((m: { id: string }) => m.id === id);
	expect(shown('u-bo')).toMatchObject({ role: 'traveler', live_role: 'traveler', override: null });
	expect(shown('u-sam')).toMatchObject({ role: 'admin', live_role: 'admin', override: null });

	// What live grants or takes counts here with the next token.
	expect(await roleOf(await live.token('u-bo', 'admin', config.audience))).toBe('admin');
	expect(await roleOf(await live.token('u-sam', 'traveler', config.audience))).toBe('traveler');
	// Nobody else can say it: another environment's token, or one live did not sign.
	const other = await live.token('u-bo', 'admin', 'maia-city:local');
	expect((await op(other, 'app.boot')).status).toBe(401);
	const forger = await accountSystem();
	const forged = await forger.token('u-bo', 'admin', config.audience);
	expect((await op(forged, 'app.boot')).status).toBe(401);

	forger.stop();
	live.stop();
	await local.stop();
}

const env = process.env[ROLE];
if (env) test(`as ${env}`, () => asDeployed(env));
else
	test.each(['next', 'main', 'preview/pr-12'])('%s takes every role from live', (name) => {
		const r = spawnSync('bun', ['--no-env-file', 'test', '--timeout', '60000', import.meta.path], {
			encoding: 'utf8',
			env: {
				PATH: process.env.PATH,
				HOME: process.env.HOME,
				TMPDIR: process.env.TMPDIR,
				[ROLE]: name
			},
			timeout: 60_000
		});
		expect(`${r.stdout}${r.stderr}`).toContain(' 1 pass');
		expect(r.status).toBe(0);
	});
