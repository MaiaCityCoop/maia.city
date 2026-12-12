// G (I-277) Live keeps a log of its Neon scheduled runs. Every /jobs/* run the schedule makes is
// written (path, started, ended, ok), and harness.metrics' ceiling neon_schedule_missed counts the
// cron slots in its window that had no run, from live's own log: no polling of Neon's API.
import { beforeAll, expect, test } from 'bun:test';
import neon from '../neon';
import type { User } from '../api/identity';
import { cronMatcher, SCHEDULE, slots } from '../api/ops/job-runs';
import { useLocal } from '../test/helpers/local';

let app: { request: (path: string, init?: RequestInit) => Response | Promise<Response> };
const person: User = { id: 'u-ada', name: 'Ada', role: 'admin', liveRole: 'admin', agent: false };
const { run, sql } = useLocal('gate-job-runs', { as: person });
const M = 60_000;
const iso = (ms: number) => new Date(ms).toISOString();

beforeAll(async () => {
	app = (await import('../api/index')).app;
});

const missed = async (from: number, to: number) =>
	(await run('harness.metrics', { from: iso(from), to: iso(to) })).ceilings.find(
		(c: { name: string }) => c.name === 'neon_schedule_missed'
	);

test('the schedule the log reads is the one neon.ts deploys', () => {
	const deployed = Object.fromEntries(
		Object.values(neon.triggers ?? {})
			.filter((t) => t.type === 'schedule')
			.map((t) => [t.functionPath, t.cron])
	);
	expect(SCHEDULE).toEqual(deployed);
	for (const cron of Object.values(SCHEDULE)) expect(() => cronMatcher(cron)).not.toThrow();
});

test('cron slots: minute and hour fields, each slot ending at the next', () => {
	const t0 = Date.parse('2025-03-01T00:00:00Z');
	expect(slots('*/10 * * * *', t0, t0 + 60 * M).map((s) => s.at)).toEqual(
		[0, 10, 20, 30, 40, 50].map((m) => t0 + m * M)
	);
	expect(slots('7 */4 * * *', t0, t0 + 24 * 60 * M)).toHaveLength(6);
	expect(slots('7 */4 * * *', t0, t0 + 60 * M)[0]).toEqual({ at: t0 + 7 * M, until: t0 + 247 * M });
	expect(() => cronMatcher('0 0 1 * *')).toThrow();
});

test('nothing logged yet: the ceiling says unknown, not zero', async () => {
	const t0 = Date.parse('2025-03-01T00:00:00Z');
	expect(await missed(t0, t0 + 60 * M)).toMatchObject({ used: null, use: null });
});

test('a scheduled run is logged with its path, times and outcome; other paths are not', async () => {
	const before = Date.now();
	expect((await app.request('/jobs/actors', { method: 'POST' })).status).toBe(200);
	await app.request('/jobs/nowhere', { method: 'POST' });
	const rows = await sql(`SELECT path, started_at, ended_at, ok FROM job_run ORDER BY started_at`);
	expect(rows).toHaveLength(1);
	expect(rows[0]).toMatchObject({ path: '/jobs/actors', ok: true });
	expect(new Date(rows[0].started_at).getTime()).toBeGreaterThanOrEqual(before - 1000);
	expect(new Date(rows[0].ended_at).getTime()).toBeGreaterThanOrEqual(
		new Date(rows[0].started_at).getTime()
	);
});

test('missed runs: the closed cron slots in the window with no run, from the first logged run', async () => {
	await sql(`DELETE FROM job_run`);
	const t0 = Date.parse('2025-03-02T00:00:00Z');
	// /jobs/watch runs every 10 minutes at :05: logged from 00:05 to 01:55, but 00:45 and 01:25 are
	// missing (a few seconds late is still its slot). Before 00:05 nothing was logging.
	for (let m = 5; m <= 115; m += 10) {
		if (m === 45 || m === 85) continue;
		await sql(
			`INSERT INTO job_run (path, started_at, ended_at, ok) VALUES ('/jobs/watch', $1, $2, true)`,
			[iso(t0 + m * M + 3000), iso(t0 + m * M + 9000)]
		);
	}
	const c = await missed(t0, t0 + 120 * M);
	expect(c).toMatchObject({ used: 2, limit: 0, use: 1 });
	expect(c.source).toContain('/jobs/watch 2');
	// A window with every slot run reads 0, at no use.
	expect(await missed(t0 + 50 * M, t0 + 80 * M)).toMatchObject({ used: 0, use: 0 });
});
