import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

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

test('smoke runs before the authenticated invariant observation', () => {
	const stage = readFileSync('.github/workflows/stage-snapshot.yml', 'utf8');
	const step = stage.indexOf('runner/scripts/check-auth.ts');
	expect(step).toBeGreaterThan(0);
	expect(step).toBeLessThan(stage.indexOf('runner/delivery/observe.ts'));
	expect(stage).not.toContain('continue-on-error');
});
test('Live cannot attest a missing or nonzero invariant count even on the approved build', async () => {
	const { verifyDeployment } = await import('../delivery/deploy');
	const { LIVE_API_URL } = await import('../api/urls');
	const { createHash } = await import('node:crypto');
	const site = createHash('sha256').update('manifest').digest('hex');
	const plan = {
		candidate: 'a'.repeat(40),
		snapshot: '1',
		artifact: 'c'.repeat(64),
		bundle: 'd'.repeat(64),
		site,
		root: '',
		cleanup: () => {}
	};
	for (const env of ['next', 'live'] as const) {
		const probe = (invariants: unknown) =>
			verifyDeployment(plan, env, async (url) =>
				url.endsWith('build-manifest.txt')
					? new Response('manifest')
					: Response.json({
							ok: true,
							ready: true,
							commit: plan.candidate,
							bundle: plan.bundle,
							env,
							authUrl: LIVE_API_URL,
							accountSystem: env === 'live',
							invariants
						})
			);
		for (const count of [1, -1, undefined, null, '0'])
			await expect(probe(count)).rejects.toThrow('API health mismatch');
		expect(await probe(0)).toMatch(/^[a-f0-9]{64}$/);
	}
});
