import { expect, test } from 'bun:test';
import { generateKeyPairSync } from 'node:crypto';
import { readFileSync } from 'node:fs';

type Env = Record<string, { value?: string; required?: unknown }>;
async function functionEnv(vars: Record<string, string | undefined>) {
	const saved = Object.fromEntries(Object.keys(vars).map((k) => [k, process.env[k]]));
	const set = (k: string, v: string | undefined) =>
		v === undefined ? delete process.env[k] : (process.env[k] = v);
	for (const [k, v] of Object.entries(vars)) set(k, v);
	try {
		const mod = await import(`../neon.ts?${Math.random()}`);
		const cfg = mod.default as { functions: { api: { env: Env } } };
		return cfg.functions.api.env;
	} finally {
		for (const [k, v] of Object.entries(saved)) set(k, v);
	}
}

test('the function requires the candidate and API bundle identity even when omitted', async () => {
	for (const [MAIA_COMMIT, MAIA_BUNDLE] of [
		['a'.repeat(40), 'b'.repeat(64)],
		[undefined, undefined]
	]) {
		const env = await functionEnv({ MAIA_COMMIT, MAIA_BUNDLE });
		expect(env.MAIA_COMMIT).toEqual({ value: MAIA_COMMIT, required: true });
		expect(env.MAIA_BUNDLE).toEqual({ value: MAIA_BUNDLE, required: true });
	}
});

const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const pem = privateKey.export({ type: 'pkcs1', format: 'pem' }).toString();

test("live's function gets the App id and key, required on the default branch only", async () => {
	const env = await functionEnv({ MAIA_BOT_APP_ID: '123', MAIA_BOT_PRIVATE_KEY: pem });
	expect(env.MAIA_BOT_APP_ID).toEqual({ value: '123', required: 'default-branch' });
	expect(env.MAIA_BOT_PRIVATE_KEY.required).toBe('default-branch');
});

test('the multi-line PEM goes on as one line and comes back as the same key', async () => {
	const env = await functionEnv({ MAIA_BOT_APP_ID: '123', MAIA_BOT_PRIVATE_KEY: pem });
	const line = env.MAIA_BOT_PRIVATE_KEY.value!;
	expect(line).not.toContain('\n');
	// The forge reads it the way it reads it on live (api/forge.ts).
	const forge = readFileSync('api/forge.ts', 'utf8');
	expect(forge).toContain(".replace(/\\\\n/g, '\\n')");
	expect(line.replace(/\\n/g, '\n')).toBe(pem);
	// Unset (next, PRs): nothing is sent.
	expect((await functionEnv({ MAIA_BOT_PRIVATE_KEY: undefined })).MAIA_BOT_PRIVATE_KEY.value).toBe(
		undefined
	);
});

test('no Actions job receives the server-bound App credential', () => {
	const paths = Array.from(new Bun.Glob('.github/workflows/*.{yml,yaml}').scanSync({ dot: true }));
	expect(paths.length).toBeGreaterThan(0);
	for (const path of paths)
		expect(readFileSync(path, 'utf8'), path).not.toContain('MAIA_BOT_PRIVATE_KEY');
});
