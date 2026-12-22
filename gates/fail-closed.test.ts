// Fail closed in production. Found 2026-12-10: a deployed process without NEON_BRANCH
// acted as localhost (local audience, localhost origins, codes kept, seeded data); the test knobs
// APP_ORIGIN, RP_ID, AUTH_URL and AUTH_MODE worked on any database; and a missing Zernio key or
// Postmark token swapped in a fake that reported success. Now a deployed process (the function,
// and the migration or reset that open the Neon adapters) refuses to start without its branch
// name, with a test knob set, or on live without the keys of a service that would otherwise be
// faked; and off PGlite a missing key is an error, never a fake. Each case boots in its own process.
import { expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

/** A complete live environment, made up: nothing here reaches a network. */
const LIVE = {
	NEON_BRANCH: 'live',
	API_URL: 'https://fail-closed.invalid',
	DATABASE_URL: 'postgresql://u:p@127.0.0.1:1/db',
	NEON_REALTIME_SECRET: `nrt_live_1${'A'.repeat(43)}`,
	BETTER_AUTH_SECRET: 'fail-closed-gate-secret-made-up-for-this-test-and-never-used-elsewhere',
	ZERNIO_API_KEY: 'zernio-made-up',
	POSTMARK_SERVER_TOKEN: 'postmark-made-up'
};
const NEXT = {
	...LIVE,
	NEON_BRANCH: 'next',
	ZERNIO_API_KEY: undefined,
	POSTMARK_SERVER_TOKEN: undefined
};

/** Runs `code` as a module in a fresh Bun with only these variables; answers exit code and output. */
function run(env: Record<string, string | undefined>, code: string) {
	const clean = Object.fromEntries(Object.entries(env).filter(([, v]) => v !== undefined));
	const r = spawnSync('bun', ['-e', code], {
		cwd: root,
		encoding: 'utf8',
		env: { PATH: process.env.PATH ?? '', HOME: process.env.HOME ?? '/tmp', ...clean },
		timeout: 60_000
	});
	return { status: r.status, out: `${r.stdout}${r.stderr}` };
}

const BOOT = "await import('./api/fn.ts'); console.log('MARK:booted');";
const OPEN_DB =
	"(await import('./api/adapters/index.ts')).getAdapters(); console.log('MARK:opened');";

test('a complete live environment boots, and so does next without the live-only keys', () => {
	for (const env of [LIVE, NEXT]) {
		const r = run(env, BOOT);
		expect(r.out).toContain('MARK:booted');
		expect(r.status).toBe(0);
	}
});

test('the function refuses to boot without each setting live needs', () => {
	for (const name of ['NEON_BRANCH', 'ZERNIO_API_KEY', 'POSTMARK_SERVER_TOKEN'] as const) {
		const r = run({ ...LIVE, [name]: undefined }, BOOT);
		expect(r.status).not.toBe(0);
		expect(r.out).not.toContain('MARK:booted');
		expect(r.out).toContain(name);
	}
});

test('a deployed process never takes localhost for its environment', () => {
	for (const branch of [undefined, 'localhost']) {
		for (const code of [BOOT, OPEN_DB]) {
			const r = run({ ...NEXT, NEON_BRANCH: branch }, code);
			expect(r.status).not.toBe(0);
			expect(r.out).toContain('NEON_BRANCH');
		}
	}
});

test('the test knobs are refused on a deployed process, live or next', () => {
	const knobs = {
		APP_ORIGIN: 'http://localhost:5174',
		RP_ID: 'localhost',
		AUTH_URL: 'http://localhost:8788',
		AUTH_MODE: 'provider',
		MAIA_DB: 'pglite'
	};
	for (const [name, value] of Object.entries(knobs)) {
		for (const env of [LIVE, NEXT]) {
			for (const code of [BOOT, OPEN_DB]) {
				const r = run({ ...env, [name]: value }, code);
				expect(r.status).not.toBe(0);
				expect(r.out).toContain(name);
			}
		}
	}
});

test('off PGlite a missing key is an error, never a fake that reports success', () => {
	const publish = run(
		NEXT,
		"const z = await import('./api/zernio.ts'); await z.getPublisher().publish({ key: 'k', platform: 'twitter', text: 't' }); console.log('MARK:published');"
	);
	expect(publish.status).not.toBe(0);
	expect(publish.out).not.toContain('MARK:published');
	expect(publish.out).toContain('ZERNIO_API_KEY');
	const mail = run(
		NEXT,
		"const m = await import('./api/mail/index.ts'); await m.deliverMail({ id: 'm1', flow: Object.keys((await import('./api/mail/flows.ts')).FLOWS)[0], to: 'a@b.invalid', values: {}, user_id: null }); console.log('MARK:delivered');"
	);
	expect(mail.status).not.toBe(0);
	expect(mail.out).not.toContain('MARK:delivered');
	expect(mail.out).toContain('POSTMARK_SERVER_TOKEN');
});

test('PGlite (dev, tests, CI) keeps the localhost default, its knobs and its fakes', () => {
	const r = run(
		{ MAIA_DB: 'pglite', APP_ORIGIN: 'http://localhost:5174', API_URL: 'http://localhost:8787' },
		"const { config } = await import('./api/config.ts'); const z = await import('./api/zernio.ts'); const p = await z.getPublisher().publish({ key: 'k', platform: 'twitter', text: 't' }); console.log(config.env, p.status);"
	);
	expect(r.out).toContain('localhost published');
	expect(r.status).toBe(0);
});
