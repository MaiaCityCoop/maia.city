// I-222 (I-211 item 4, ladder family 5): the judge reads the runtime invariant count on next and
// requires it to hold. What this pins:
//   - /health answers how many runtime invariants broke in the serving process (invariantStats'
//     total), a number only: no invariant name, op or person.
//   - a runtime gate (runner 'runtime', spec.path runtime/invariants) is reported, never measured:
//     the plan never hands it to a measuring job, and it only bounds the count from above.
//   - runtime.report, called by the next push job, judges every active runtime gate with the
//     count; only a push to next may report, and a count over the rule fails the gate.
//   - the next push job reads the count after the smoke run and reports it before it proposes.
//   - a gate measured only after merge (duration, runtime) is not open work on its own PR.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

import type { CiClaims } from '../api/ci';
import type { User } from '../api/identity';
import { activeGate } from '../test/helpers/active-gate';
import { b64, claims, gateDef } from '../test/helpers/fixtures';
import { useLocal } from '../test/helpers/local';

const admin: User = { id: 'u-rt', name: 'Ada', role: 'admin', liveRole: 'admin', agent: true };
const { run, ci } = useLocal('runtime', { as: admin });

let n = 0;
const push = (branch: 'main' | 'next' | 'live'): CiClaims =>
	claims.main((0xa000 + ++n).toString(16).padStart(40, '0'), { branch, runId: `rt${n}` });

const runtimeGate = (path = 'runtime/invariants', rule = '== 0') =>
	activeGate(
		admin,
		gateDef(path, {
			title: 'No runtime invariant breaks on next',
			runner: 'runtime',
			scope: 'global',
			rule,
			source: { base64: b64('Runtime invariants broken on next, read from /health.') }
		})
	);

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

test('runtime.report on next judges every active runtime gate; a broken invariant fails it', async () => {
	const g = await runtimeGate();
	const seq = `G-${(await run('gate.get', { id: g.id })).seq}`;
	const clean = await ci('runtime.report', { invariants: 0 }, push('next'));
	expect(clean.verdicts.map((v: { gate: string; pass: boolean }) => [v.gate, v.pass])).toEqual([
		[seq, true]
	]);
	const broken = await ci('runtime.report', { invariants: 2 }, push('next'));
	expect(broken.verdicts.map((v: { value: number; pass: boolean }) => [v.value, v.pass])).toEqual([
		[2, false]
	]);
	// Reported on next only: main measures, live serves what next already passed.
	await expect(ci('runtime.report', { invariants: 0 }, push('main'))).rejects.toThrow('next_only');
	await expect(ci('runtime.report', { invariants: 0 }, push('live'))).rejects.toThrow('next_only');
	await expect(
		ci('runtime.report', { invariants: 0 }, claims.pr(9, 'e'.repeat(40), { runId: 'p' }))
	).rejects.toThrow(/(next|push)_only/);
	await expect(ci('runtime.report', { invariants: -1 }, push('next'))).rejects.toThrow();
});

test('a runtime gate is reported, never measured, and only bounds the count from above', async () => {
	const plan = await ci('gate.plan', {}, push('main'));
	expect(plan.gates.some((x: { runner: string }) => x.runner === 'runtime')).toBe(false);
	await expect(runtimeGate('runtime/other')).rejects.toThrow('bad_input');
	await expect(runtimeGate('runtime/invariants', '>= 1')).rejects.toThrow('bad_input');
});

test('a gate measured only after merge is not open work on its own PR', async () => {
	const { RUNNABLE, POST_MERGE } = await import('../api/ops/open-work');
	expect(RUNNABLE).toEqual(['test', 'metric', 'proof']);
	expect(POST_MERGE).toEqual(['duration', 'runtime', 'divergence']);
	const intent = (await run('intent.create', { title: 'Defines a runtime gate' })) as {
		id: string;
	};
	await run(
		'gate.define',
		gateDef('runtime/invariants', {
			intent: intent.id,
			title: 'No runtime invariant breaks on next (proposed)',
			runner: 'runtime',
			rule: '== 0',
			source: { base64: b64('proposed') }
		})
	);
	const { openWork } = await import('../api/ops/open-work');
	const { getAdapters } = await import('../api/adapters');
	const ctx = { db: getAdapters().db } as Parameters<typeof openWork>[0];
	expect(await openWork(ctx, intent.id)).toEqual([]);
});

test('runtime measurement follows smoke, and an invalid count prevents attestation', () => {
	const runner = readFileSync(new URL('../scripts/gate-runner.ts', import.meta.url), 'utf8');
	const smoke = runner.indexOf('await smoke(ENV_API.next');
	const read = runner.indexOf('await invariantCount(ENV_API.next');
	const report = runner.indexOf("'runtime.report'");
	const propose = runner.indexOf('if (runtimeRed.length ||');
	expect([smoke, read, report, propose].every((i) => i > 0)).toBe(true);
	expect(smoke < read && read < report && report < propose).toBe(true);
	const smokeSrc = readFileSync(new URL('../scripts/smoke.ts', import.meta.url), 'utf8');
	expect(smokeSrc).toMatch(/export async function invariantCount\(/);
});

// I-229: live serves runtime.report and the runtime gate is active, so a report that does not
// arrive is an error, not a warning: the train never moves on with the runtime gate unjudged.
test('the next push job reports the runtime count without tolerating a missing runtime.report', () => {
	const runner = readFileSync(new URL('../scripts/gate-runner.ts', import.meta.url), 'utf8');
	expect(runner).not.toMatch(/tolerant\(\s*'runtime\.report'/);
	expect(runner).toMatch(/callLive<\{ verdicts: Verdict\[\] \}>\('runtime\.report'/);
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
