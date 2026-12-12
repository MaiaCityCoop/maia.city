import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { audience, stageReport, observedReport } from '../api/ops/snapshot';
import { untilReady } from '../delivery/deploy-host';

test('a stalled old version cannot block the next readiness probe', async () => {
	let attempts = 0,
		stopped = false;
	const ready = await untilReady(
		async (signal) => {
			if (++attempts === 1)
				return new Promise<string>((_, reject) =>
					signal.addEventListener('abort', () => {
						stopped = true;
						reject(Error('superseded'));
					})
				);
			if (attempts === 2) throw Error('old commit');
			return 'new commit';
		},
		{ wait: () => Bun.sleep(1) },
		new AbortController().signal
	);
	expect(ready).toBe('new commit');
	expect(attempts).toBe(3);
	expect(stopped).toBe(true);
});
test('polling terminates on repeated failure or lost deployment lock', async () => {
	const lock = new AbortController();
	let attempts = 0;
	const fail = async () => {
		attempts++;
		throw Error('offline');
	};
	await expect(untilReady(fail, { wait: async () => {} }, lock.signal)).rejects.toThrow(
		'did not become ready'
	);
	expect(attempts).toBe(90);
	lock.abort(Error('lost lock'));
	await expect(untilReady(fail, { wait: async () => {} }, lock.signal)).rejects.toThrow(
		'lost lock'
	);
	expect(attempts).toBe(90);
});
test('every health probe is bounded and the observer verifies readiness before requesting credentials', () => {
	const host = readFileSync('delivery/deploy-host.ts', 'utf8');
	expect(host).toContain('sleep(2000,');
	expect(host).toContain('AbortSignal.timeout(5000)');
	const observer = readFileSync('delivery/observe.ts', 'utf8');
	expect(observer).toContain(
		"AbortSignal.timeout(url.endsWith('/health?ready=1') ? 3_000 : 15_000)"
	);
	expect(observer).toContain("cache: 'no-store'");
	expect(observer).toContain("redirect: 'error'");
	expect(observer.indexOf('await verifyDeployment(')).toBeGreaterThan(0);
	expect(observer.indexOf('await verifyDeployment(')).toBeLessThan(
		observer.indexOf('await oidcToken(')
	);
});

test('readiness evidence must be complete and cannot authorize a live observation', () => {
	const staged = stageReport.parse({
		snapshot: '7',
		candidate: 'a'.repeat(40),
		manifest: 'b'.repeat(64),
		artifact: 'c'.repeat(64),
		verifier: '42',
		details: { bundle: 'd'.repeat(64), site: 'e'.repeat(64), health: 'f'.repeat(64) }
	});
	for (const field of Object.keys(staged.details)) {
		const missing = { ...staged, details: { ...staged.details, [field]: undefined } };
		expect(stageReport.safeParse(missing).success).toBe(false);
		const changed = { ...staged, details: { ...staged.details, [field]: '0'.repeat(64) } };
		expect(audience(changed)).not.toBe(audience(staged));
	}
	expect(observedReport.safeParse(staged).success).toBe(false);
	const live = observedReport.parse({ ...staged, signature: '1'.repeat(64) });
	expect(stageReport.safeParse(live).success).toBe(false);
	expect(audience(live)).not.toBe(audience(staged));
});
