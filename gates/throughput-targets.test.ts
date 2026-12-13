import { expect, test } from 'bun:test';
import { queueFixture } from '../test/helpers/live-queue';
import { targetsLine, throughputLines } from '../src/lib/throughput';

const q = queueFixture('gate-targets');
test('verification throughput uses actual window hours, independently of observation and queue targets', async () => {
	const { targetsOf } = await import('../api/ops/targets');
	q.provide('forge', null);
	const end = Date.now() + 60_000;
	const stats = (ms = 3_600_000) =>
		q.run('harness.metrics', {
			from: new Date(end - ms).toISOString(),
			to: new Date(end).toISOString()
		});
	const m = await stats();
	expect(m.targets.map((t: { name: string; rule: string }) => [t.name, t.rule])).toEqual([
		['verified_per_hour', '>= 60'],
		['actions_at_once', '<= 20'],
		['runner_queue_seconds', '< 30'],
		['missing', '== 0']
	]);
	for (const t of m.targets) expect(t.source.length).toBeGreaterThan(0);
	expect(m.targets[0]).toMatchObject({ value: 0, met: false });
	for (const t of m.targets.slice(1)) expect(t).toMatchObject({ value: null, met: null });
	expect(targetsOf({ ...m, delivery: { verified_per_hour: null } })[0]).toMatchObject({
		value: null,
		met: null
	});
	const unknown = targetsOf({ ...m, delivery: null });
	expect(unknown.every((t) => t.value === null && t.met === null)).toBe(true);
	expect(throughputLines({ ...m, delivery: null, targets: unknown })[0]).toBe(
		'Live delivery unavailable'
	);

	// Actual Live leases, with no release observation. The verification throughput
	// goal is independent of the number already deployed.
	await q.sql(
		"select delivery.admit(gen_random_uuid(), lpad(n::text,40,'0'), $1) from generate_series(1,59) n",
		[q.key]
	);
	const green = async () => (await q.prepare((await q.take()).id)).finish(true);
	await green();
	for (const n of [59, 60, 61]) {
		if (n > 59) await q.add(n);
		await green();
		const actual = await stats();
		expect(actual.delivery).toMatchObject({
			verified: n,
			verified_per_hour: n,
			observed: 0,
			observed_per_hour: 0
		});
		expect(actual.targets[0]).toMatchObject({ value: n, met: n >= 60 });
		if (n === 60) {
			const slower = await stats(3_600_001);
			expect(slower.targets[0].met).toBe(false);
			const lines = throughputLines(slower);
			expect(lines[0]).toContain('59.99 verified per hour');
			expect(lines.some((l) => l.includes('Median times · verification'))).toBe(true);
		}
	}
	const readings = (actions: number, queue: number, missing: string[]) =>
		targetsOf({
			delivery: { verified_per_hour: 59 },
			ceilings: [
				{ name: 'actions_at_once', used: actions, limit: 20, use: actions / 20, source: 'sample' }
			],
			runner_queue: { p80_seconds: queue, source: 'jobs' },
			quality: { missing }
		});
	expect(targetsLine(readings(20, 29, []))).toBe(
		'3 of 4 measured targets met · verified per hour 59 (>= 60)'
	);
	expect(targetsLine(readings(21, 30, ['G-1']))).toBe(
		'0 of 4 measured targets met · verified per hour 59 (>= 60) · Actions runs at once 21 (<= 20) · runner wait p80 (s) 30 (< 30) · missing checks 1 (== 0)'
	);
});
