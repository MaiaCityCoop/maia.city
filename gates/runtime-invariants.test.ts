import { expect, test } from 'bun:test';

import { useLocal } from '../test/helpers/local';
useLocal('runtime-invariants');
test('/health answers the count of broken runtime invariants, a number only', async () => {
	const { app } = await import('../api/index');
	const { config } = await import('../api/config');
	const { invariant, invariantStats } = await import('../api/invariant');
	const read = async () => (await (await app.request('/health')).json()) as Record<string, unknown>;
	const before = await read();
	expect(before.invariants).toBe(invariantStats().total);
	config.strictInvariants = false;
	try {
		invariant(false, 'gate.runtime-sample');
	} finally {
		config.strictInvariants = true;
	}
	const after = await read();
	expect(after.invariants).toBe((before.invariants as number) + 1);
	expect(JSON.stringify(after)).not.toContain('gate.runtime-sample');
});

test('a deploy is healthy only with a zero invariant count', async () => {
	const { healthy } = await import('../scripts/deploy');
	const { LIVE_API_URL } = await import('../api/urls');
	const commit = 'a'.repeat(40);
	const bundle = 'd'.repeat(64);
	for (const env of ['next', 'live'] as const) {
		const h = (invariants: unknown) => ({
			ok: true,
			ready: true,
			commit,
			bundle,
			env,
			authUrl: LIVE_API_URL,
			accountSystem: env === 'live',
			invariants
		});
		for (const count of [1, -1, undefined, null, '0'])
			expect(healthy(env, h(count), commit, bundle)).toBe(false);
		expect(healthy(env, h(0), commit, bundle)).toBe(true);
	}
});
