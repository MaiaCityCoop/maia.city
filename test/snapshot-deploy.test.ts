import { createHash } from 'node:crypto';
import { afterAll, expect, test } from 'bun:test';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LIVE_API_URL, LIVE_ORIGIN, NEXT_API_URL, STAGING_ORIGIN } from '../api/urls';
import { prepareDeployment, verifyDeployment } from '../delivery/deploy';
import { useLocal } from './helpers/local';
import { releaseFixture } from './helpers/release-fixture';

const dir = mkdtempSync(join(tmpdir(), 'maia-preflight-'));
const path = join(dir, 'release.tar');
const candidate = 'a'.repeat(40);
const bytes = releaseFixture(candidate);
const approved = {
	snapshot: '1',
	candidate,
	artifact: createHash('sha256').update(bytes).digest('hex')
};
writeFileSync(path, bytes);
mkdirSync(join(dir, 'api'));
for (const name of ['api/jobs.ts', 'neon.ts']) writeFileSync(join(dir, name), 'export {}');
afterAll(() => rmSync(dir, { recursive: true, force: true }));

test('preparation checks Live identity and trusted config before exposing only deployment payloads', () => {
	for (const change of [
		{ candidate: 'b'.repeat(40) },
		{ artifact: '' },
		{ artifact: 'b'.repeat(64) },
		{ snapshot: '0' }
	])
		expect(() => prepareDeployment(path, { ...approved, ...change }, dir)).toThrow();
	for (const name of ['api/jobs.ts', 'neon.ts']) {
		const tampered = releaseFixture(candidate, (f) => f.set(name, 'throw Error("untrusted")'));
		const other = join(dir, 'other.tar');
		writeFileSync(other, tampered);
		expect(() =>
			prepareDeployment(
				other,
				{ ...approved, artifact: createHash('sha256').update(tampered).digest('hex') },
				dir
			)
		).toThrow('Unreviewed deployment config');
	}
	const plan = prepareDeployment(path, approved, dir);
	try {
		for (const name of ['dist/fn/index.mjs', 'build/index.html', 'db/migrations/env/0001_init.sql'])
			expect(existsSync(join(plan.root, name))).toBe(true);
		for (const name of ['api/jobs.ts', 'neon.ts', 'api/migrate.mjs', 'package.json', 'bun.lock'])
			expect(existsSync(join(plan.root, name))).toBe(false);
	} finally {
		plan.cleanup();
	}
	expect(existsSync(plan.root)).toBe(false);
});

test('wrong environment, candidate, API bytes, invariants, status or served manifest block a receipt', async () => {
	const plan = prepareDeployment(path, approved, dir);
	try {
		const manifest = readFileSync(join(plan.root, 'build/build-manifest.txt'));
		const probe = (env: 'live' | 'next', change: object = {}, site = manifest, status = 200) =>
			verifyDeployment(plan, env, async (url) => {
				const live = env === 'live';
				if (url === (live ? LIVE_ORIGIN : STAGING_ORIGIN) + '/build-manifest.txt')
					return new Response(site, { status });
				expect(url).toBe((live ? LIVE_API_URL : NEXT_API_URL) + '/health?ready=1');
				return Response.json({
					env,
					ok: true,
					ready: true,
					commit: candidate,
					bundle: plan.bundle,
					invariants: 0,
					accountSystem: live,
					authUrl: LIVE_API_URL,
					...change
				});
			});
		const stage = await probe('next');
		const receipt = await probe('live');
		expect(stage).not.toEqual(receipt);
		expect(receipt).toMatch(/^[a-f0-9]{64}$/);
		for (const change of [
			{ env: 'next' },
			{ ok: false },
			{ ready: false },
			{ ready: undefined },
			{ commit: 'b'.repeat(40) },
			{ bundle: approved.artifact },
			{ invariants: 1 },
			{ accountSystem: false },
			{ authUrl: 'other' }
		])
			await expect(probe('live', change)).rejects.toThrow('API health mismatch');
		await expect(probe('live', {}, Buffer.from('stale'))).rejects.toThrow('Served site mismatch');
		await expect(probe('live', {}, manifest, 503)).rejects.toThrow('Invalid deployment response');
		await expect(
			verifyDeployment(plan, 'next', async () => Response.redirect(LIVE_API_URL))
		).rejects.toThrow('Invalid deployment response');
	} finally {
		plan.cleanup();
	}
});

useLocal('deployment-readiness');
test('release readiness requires the database and never exposes a driver error', async () => {
	const { app } = await import('../api/index');
	const { getAdapters, setAdapters } = await import('../api/adapters');
	const read = () => app.request('/health?ready=1');
	const initial = await read();
	expect(initial.status).toBe(200);
	expect(await initial.json()).toMatchObject({ ok: true, ready: true });
	const adapters = getAdapters();
	try {
		setAdapters({
			...adapters,
			db: {
				...adapters.db,
				query: async () => {
					throw Error('private database details');
				}
			}
		});
		const down = await read();
		expect(down.status).toBe(503);
		expect(down.headers.get('cache-control')).toBe('no-store');
		const result = await down.json();
		expect(result).toMatchObject({ ok: false, ready: false });
		expect(JSON.stringify(result)).not.toContain('private database details');
		const plain = await app.request('/health');
		expect(await plain.json()).not.toHaveProperty('ready');
	} finally {
		setAdapters(adapters);
	}
});
