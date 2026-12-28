// Live keeps a log of its Neon scheduled runs. Every /jobs/* run the schedule makes is
// written (path, started, ended, ok) as it begins, so one that fails or is cut off is found, and the
// log can never stop a run.
import { beforeAll, expect, test } from 'bun:test';
import neon from '../neon';
import type { User } from '../api/identity';
import { cronMatcher, SCHEDULE, slots } from '../api/ops/job-runs';
import { useLocal } from '../test/helpers/local';

let app: { request: (path: string, init?: RequestInit) => Response | Promise<Response> };
const person: User = { id: 'u-ada', name: 'Ada', role: 'admin', liveRole: 'admin', agent: false };
const { sql, ctx } = useLocal('gate-job-runs', { as: person });
const M = 60_000;

beforeAll(async () => {
	app = (await import('../api/index')).app;
});

test('the schedule the log reads is the one neon.ts deploys', () => {
	const deployed = Object.fromEntries(
		Object.values(neon.triggers ?? {})
			.filter((t) => t.type === 'schedule')
			.map((t) => [t.functionPath, t.cron])
	);
	expect(SCHEDULE).toEqual(deployed);
	for (const cron of Object.values(SCHEDULE)) expect(() => cronMatcher(cron)).not.toThrow();
});

test('next runs its jobs hourly, so its database can sleep; live, or no name, every minute', async () => {
	const { triggersFor } = await import('../neon');
	const cron = (env?: string) =>
		Object.values(triggersFor(env)).map((t) => [t.functionPath, t.cron]);
	expect(cron('next')).toEqual([['/jobs/actors', '7 * * * *']]);
	for (const env of ['live', undefined, 'nxt'])
		expect(cron(env)).toEqual([['/jobs/actors', '* * * * *']]);
	// Neon puts a database to sleep after five idle minutes.
	const t0 = Date.parse('2025-03-01T00:00:00Z');
	for (const [, c] of cron('next'))
		for (const s of slots(c!, t0, t0 + 1440 * M)) expect(s.until - s.at).toBeGreaterThan(30 * M);
	// The deploy says which environment it is.
	expect(await Bun.file('scripts/deploy.ts').text()).toMatch(/MAIA_ENV: env/);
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

test('a run is logged as it begins, so one that fails or is cut off is found', async () => {
	const { beginRun, takeSlot } = await import('../api/ops/job-runs');
	await sql(`DELETE FROM job_run`);
	await sql(`DELETE FROM job_slot`);
	const started = await takeSlot(ctx, '/jobs/actors');
	await beginRun(ctx, '/jobs/actors', started!);
	// Until it ends it reads as not ok: a run cut off stays a failure in the log.
	expect(await sql(`SELECT path, ok FROM job_run`)).toEqual([{ path: '/jobs/actors', ok: false }]);
});

test('the log records the runs and cannot stop one', async () => {
	await sql(`DELETE FROM job_slot`);
	await sql(`ALTER TABLE job_run RENAME TO job_run_gone`);
	try {
		expect((await app.request('/jobs/actors', { method: 'POST' })).status).toBe(200);
	} finally {
		await sql(`ALTER TABLE job_run_gone RENAME TO job_run`);
	}
});
