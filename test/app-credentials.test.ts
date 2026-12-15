import { expect, test } from 'bun:test';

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
