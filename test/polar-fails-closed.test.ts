// I-451: a deployed process with a Polar key names its server and organisation or refuses to
// start. Before, a missing POLAR_SERVER sent live's key to the sandbox, and a missing organisation
// let the webhook sync delete endpoints across everything the key can see.
import { expect, test } from 'bun:test';
import { runtime, TARGETS } from '../scripts/deploy';
/** What the deploy hands the function, each secret set to <env>-test-<its name on the function>. */
const sampleRuntime = (env: 'live' | 'next') =>
	runtime(
		env,
		Object.fromEntries(
			Object.entries(TARGETS[env].secrets).map(([n, s]) => [s, `${env}-test-${n}`])
		)
	);

const PLATFORM = {
	PATH: process.env.PATH ?? '',
	API_URL: 'https://fail-closed.invalid',
	DATABASE_URL: 'postgresql://u:p@127.0.0.1:1/db',
	NEON_REALTIME_SECRET: `nrt_live_1${'A'.repeat(43)}`
};
// What the deploy hands the function, so a refusal of a correct deployment shows here.
const deployed = (env: 'live' | 'next'): Record<string, string | undefined> => ({
	...PLATFORM,
	...sampleRuntime(env),
	...(env === 'live'
		? { BETTER_AUTH_SECRET: 'made-up-for-this-test-and-never-used-'.repeat(2) }
		: {}),
	NEON_BRANCH: env
});

function run(env: Record<string, string | undefined>, code: string) {
	const r = Bun.spawnSync([process.execPath, '--no-env-file', '-e', code], { env });
	return { ok: r.exitCode === 0, out: `${r.stdout}${r.stderr}` };
}
const boot = (env: Record<string, string | undefined>) => run(env, "await import('./api/fn.ts');");

test('live and next boot with what the delivery host sets', () => {
	for (const env of ['live', 'next'] as const) expect(boot(deployed(env)).ok).toBe(true);
});

test.each(['live', 'next'] as const)(
	'%s refuses a Polar key without its server or organisation',
	(env) => {
		for (const name of ['POLAR_SERVER', 'POLAR_ORGANIZATION_ID']) {
			const r = boot({ ...deployed(env), [name]: undefined });
			expect(r.ok).toBe(false);
			expect(r.out).toContain(`Refusing to start: ${name}`);
		}
		for (const wrong of [env === 'live' ? 'sandbox' : 'production', 'prod']) {
			const r = boot({ ...deployed(env), POLAR_SERVER: wrong });
			expect(r.ok).toBe(false);
			expect(r.out).toContain('Refusing to start: POLAR_SERVER');
		}
	}
);

test('without a Polar key there is nothing to name', () => {
	const none = {
		POLAR_API_KEY: undefined,
		POLAR_SERVER: undefined,
		POLAR_ORGANIZATION_ID: undefined
	};
	for (const env of ['live', 'next'] as const)
		expect(boot({ ...deployed(env), ...none }).ok).toBe(true);
});

test('no client is made on a guessed server', () => {
	const client = "(await import('./api/billing')).getPolar();";
	expect(run(deployed('next'), client)).toEqual({ ok: true, out: '' });
	const r = run({ ...deployed('next'), POLAR_SERVER: undefined }, client);
	expect(r.ok).toBe(false);
	expect(r.out).toContain('POLAR_SERVER is not set');
});
