// I-466: a refused request leaves nothing behind: no member, no identity, no "last seen". Asked over
// HTTP of the whole app booted as next. The environment is read once per process, so this suite starts
// itself again in that role.
import { expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import { startTestLocal } from './helpers/local';

/** Set for the run that is the deployed app. */
const ROLE = 'REFUSED_WRITES_NOTHING_NEXT';
const JSON_TYPE = { 'content-type': 'application/json' };

/** The app as next runs it, with live's keys held here. */
async function next() {
	const { privateKey, publicKey } = await generateKeyPair('EdDSA');
	const keys = [{ ...(await exportJWK(publicKey)), kid: 'live', alg: 'EdDSA' }];
	const live = Bun.serve({
		port: 0,
		hostname: 'localhost',
		fetch: () => Response.json({ keys })
	});
	const AUTH_URL = `http://localhost:${live.port}`;
	Object.assign(process.env, {
		NEON_BRANCH: 'next',
		API_URL: 'https://api.example.org',
		AUTH_URL
	});
	const local = await startTestLocal('refused-writes-nothing');
	const { app } = await import('../api/index');
	const { config } = await import('../api/config');
	expect([config.env, config.isAccountSystem]).toEqual(['next', false]);
	const token = (id: string, role: string, claims: Record<string, unknown> = {}) =>
		new SignJWT({ name: id, role, ...claims })
			.setProtectedHeader({ alg: 'EdDSA', kid: 'live' })
			.setSubject(id)
			.setIssuer(AUTH_URL)
			.setAudience(claims.agent ? config.mcpUrl : config.audience)
			.setIssuedAt()
			.setExpirationTime('5m')
			.sign(privateKey);
	const post = (path: string, headers: Record<string, string> = {}, body: unknown = {}) =>
		app.request(path, {
			method: 'POST',
			headers: { ...JSON_TYPE, ...headers },
			body: JSON.stringify(body)
		});
	const stop = async () => {
		live.stop(true);
		await local.stop();
	};
	return { sql: local.sql, token, post, stop };
}
type Next = Awaited<ReturnType<typeof next>>;

async function refusedPeople({ sql, token, post }: Next) {
	const bearer = (t: string) => ({ authorization: `Bearer ${t}` });
	const seen = async (id: string) => ({
		members: (await sql('SELECT last_seen FROM member WHERE user_id = $1', [id])).length,
		identities: (await sql('SELECT 1 FROM identity_account WHERE external_id = $1', [id])).length
	});
	const bo = bearer(await token('u-bo', 'traveler'));
	const status = async (path: string, who: Record<string, string>, body?: unknown) =>
		(await post(path, who, body)).status;

	expect(await status('/api/op/members.list', bo)).toBe(403);
	expect(await status('/api/op/no.such_op', bo)).toBe(404);
	expect(await status('/api/op/app.boot', bearer('made-up'))).toBe(401);
	const admin = bearer(await token('u-sam', 'admin'));
	expect(await status('/api/op/intent.get', admin, { intent: {} })).toBe(400);
	const agent = { agent: true, azp: 'client-1' };
	const list = { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} };
	const accept = { accept: 'application/json, text/event-stream' };
	const boAgent = { ...bearer(await token('u-bo', 'traveler', agent)), ...accept };
	expect(await status('/mcp', boAgent, list)).toBe(403);
	// The stream answers 200 and says the refusal inside.
	const stream = await post('/api/stream/members.list', bo);
	expect(await stream.text()).toContain('forbidden');
	const nobody = { members: 0, identities: 0 };
	expect([await seen('u-bo'), await seen('u-sam')]).toEqual([nobody, nobody]);

	// Let in, a person is written once, however many requests come at the same time.
	const first = await Promise.all([1, 2, 3, 4].map(() => status('/api/op/app.boot', bo)));
	expect(first).toEqual([200, 200, 200, 200]);
	const known = { members: 1, identities: 1 };
	expect(await seen('u-bo')).toEqual(known);
	const samAgent = { ...bearer(await token('u-sam', 'admin', agent)), ...accept };
	expect(await status('/mcp', samAgent, list)).toBe(200);
	expect(await seen('u-sam')).toEqual(known);

	// Known already, a refusal does not say they were here; what they may do does.
	const age = `UPDATE member SET last_seen = now() - interval '3 days' WHERE user_id = 'u-bo'`;
	await sql(age);
	const days = async () =>
		Number(
			(
				await sql(`SELECT extract(day FROM now() - last_seen) AS d FROM member
					WHERE user_id = 'u-bo'`)
			)[0].d
		);
	await post('/api/op/members.list', bo);
	expect(await days()).toBe(3);
	await post('/api/op/app.boot', bo);
	expect(await days()).toBe(0);
}

if (process.env[ROLE]) {
	test('as next', async () => {
		const env = await next();
		await refusedPeople(env);
		await env.stop();
	});
} else {
	test('a refused request writes nothing about who asked', () => {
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
