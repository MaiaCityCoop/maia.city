// I-447: what live's clock did not do is named with its cause, from the run log and the releases.
import { expect, test } from 'bun:test';
import { gapsOf, lastRun, missedRuns, runGaps, takeSlot } from '../api/ops/job-runs';
import { gapLine, signalsOf, stopped, type WatchFacts } from '../api/watch';
import { healthHead, healthLines, type PipelineHealth } from '../src/lib/pipeline-health';
import { useLocal } from './helpers/local';

const PATH = '/jobs/actors';
const M = 60_000;
const t0 = Date.parse('2026-12-14T10:00:00Z');
const iso = (ms: number) => new Date(ms).toISOString();
type Run = { path: string; started: number; ended: number; ok: boolean };
const at = (minute: number, more: Partial<Run> = {}): Run => {
	const started = more.started ?? t0 + minute * M + 2000;
	return { path: PATH, started, ended: started + 5000, ok: true, ...more };
};
const minutes = (from: number, to: number) => Array.from({ length: to - from }, (_, n) => from + n);
const read = (runs: Run[], releases: { name: string; from: number; to: number | null }[] = []) =>
	gapsOf({ runs, releases, first: { [PATH]: t0 } }, { start: t0, end: t0 + 20 * M }, t0 + 20 * M);

test('every run on time: nothing to name', () => {
	expect(read(minutes(0, 20).map((m) => at(m)))).toEqual([]);
});

test('a missed run whose slot was still taken by a late one before it says so', () => {
	const runs = minutes(0, 20)
		.filter((m) => m !== 7)
		.map((m) => (m === 6 ? at(m, { started: t0 + 6 * M + 45_000 }) : at(m)));
	expect(read(runs)).toEqual([
		{
			path: PATH,
			kind: 'missed',
			from: t0 + 7 * M,
			count: 1,
			cause: 'the run before began late, at 10:06:45, and a call within 30 s of it is refused'
		}
	]);
	// A run before it at the usual second explains nothing.
	expect(read(minutes(0, 20).flatMap((m) => (m === 7 ? [] : [at(m)])))[0]).toMatchObject({
		cause: 'nothing live recorded says why'
	});
});

test('missed runs while a release was being installed name the release, in one line', () => {
	const runs = minutes(0, 20)
		.filter((m) => m < 5 || m > 7)
		.map((m) => at(m));
	const release = { name: 'S-9', from: t0 + 4 * M + 30_000, to: t0 + 8 * M };
	const gaps = read(runs, [release]);
	expect(gaps).toMatchObject([{ from: t0 + 5 * M, count: 3, cause: 'S-9 was being installed' }]);
	expect(gapLine(gaps[0]!)).toBe(
		'/jobs/actors 2026-12-14 10:05 to 10:07 UTC, 3 runs: S-9 was being installed'
	);
	// Still being installed: it has no end yet.
	expect(read(runs, [{ ...release, to: null }])[0]).toMatchObject({ count: 3 });
	// Signed long ago and never confirmed: an installation takes minutes, so it explains nothing.
	const stuck = { ...release, from: t0 - 60 * M, to: null };
	expect(read(runs, [stuck])[0]!.cause).toBe('nothing live recorded says why');
	// Over before the gap, or begun after it, it explains nothing.
	for (const other of [
		{ ...release, from: t0, to: t0 + 4 * M },
		{ ...release, from: t0 + 9 * M, to: null }
	])
		expect(read(runs, [other])[0]!.cause).toBe('nothing live recorded says why');
});

test('different causes stay apart, and a gap still open is not named yet', () => {
	const runs = minutes(0, 19)
		.filter((m) => ![5, 6, 12].includes(m))
		.map((m) => at(m));
	const gaps = read(runs, [{ name: 'S-9', from: t0 + 6 * M, to: t0 + 6 * M + 30_000 }]);
	expect(gaps.map((g) => [(g.from - t0) / M, g.count])).toEqual([
		[5, 1],
		[6, 1],
		[12, 1],
		[19, 1]
	]);
	const early = gapsOf(
		{ runs, releases: [], first: { [PATH]: t0 } },
		{ start: t0, end: t0 + 20 * M },
		t0 + 19 * M + 30_000
	);
	expect(early.map((g) => (g.from - t0) / M)).not.toContain(19);
	// Before the first logged run nothing was logging.
	const later = gapsOf(
		{ runs, releases: [], first: { [PATH]: t0 + 10 * M } },
		{ start: t0, end: t0 + 20 * M },
		t0 + 20 * M
	);
	expect(later.map((g) => (g.from - t0) / M)).toEqual([12, 19]);
});

test('a run that failed or never ended is named; one still working is not', () => {
	const cut = (m: number) => at(m, { ended: t0 + m * M + 2000, ok: false });
	const runs = minutes(0, 20).map((m) =>
		m === 3 ? at(m, { ok: false }) : m === 8 || m === 19 ? cut(m) : at(m)
	);
	expect(read(runs)).toMatchObject([
		{
			kind: 'failed',
			from: t0 + 3 * M + 2000,
			cause: "it failed; its error is in the function's log"
		},
		{
			kind: 'unfinished',
			from: t0 + 8 * M + 2000,
			cause: 'it began and no end was logged: it was cut off or could not write'
		}
	]);
});

const quiet: WatchFacts = {
	now: t0,
	prs: [],
	lost_claims: [],
	outbox: [],
	ceilings: [{ name: 'neon_schedule_missed', used: 1, limit: 0, use: 1 }],
	quality: {
		failed: null,
		conflicts: null,
		expired: null,
		missing: null,
		before: { failed: null, conflicts: null, expired: null }
	}
};
const byName = (f: WatchFacts) => Object.fromEntries(signalsOf(f).map((s) => [s.name, s]));

test('the signals carry the cause, and an empty log is unknown, not healthy', () => {
	const gap = { path: PATH, kind: 'missed' as const, from: t0, count: 1, cause: 'why' };
	const broken = { ...gap, kind: 'failed' as const, cause: 'it failed' };
	const s = byName({ ...quiet, runs: [gap, broken] });
	expect(s['ceiling:neon_schedule_missed']).toMatchObject({
		crossed: true,
		evidence: '/jobs/actors 2026-12-14 10:00 UTC: why'
	});
	expect(s.runs_broken).toMatchObject({
		value: 1,
		crossed: true,
		evidence: '/jobs/actors 2026-12-14 10:00 UTC: it failed'
	});
	expect(byName({ ...quiet, runs: [] }).runs_broken).toMatchObject({
		value: 0,
		crossed: false,
		evidence: 'none'
	});
	for (const runs of [null, undefined])
		expect(byName({ ...quiet, runs }).runs_broken).toMatchObject({
			value: null,
			crossed: false,
			evidence: 'unknown'
		});
});

test('a stopped clock or watcher is said on reading, since neither can say it itself', () => {
	const on = { now: t0, missed: 0, last_run: t0 - M, measured_at: t0 - 5 * M };
	expect(stopped(on)).toBeNull();
	expect(stopped({ ...on, missed: 2 })).toBeNull();
	expect(stopped({ ...on, missed: 3, last_run: t0 - 4 * M })).toBe(
		'The clock has not run since 2026-12-14 09:56 UTC. The readings are from before.'
	);
	expect(stopped({ ...on, measured_at: t0 - 40 * M })).toBe(
		'The clock runs, but the watcher has measured nothing since 2026-12-14 09:20 UTC.'
	);
	// Nothing was ever logged or measured here: a local environment has no clock.
	expect(stopped({ now: t0, missed: 0, last_run: null, measured_at: null })).toBeNull();
	expect(stopped({ ...on, measured_at: null })).toBe(
		'The clock runs, but the watcher has never measured anything.'
	);
});

test('the card calls nothing healthy when the watcher stopped, and shows why a signal crossed', () => {
	const line = (crossed: boolean) => ({
		name: 'runs_broken',
		value: crossed ? 1 : 0,
		threshold: 0,
		crossed,
		evidence: 'why it broke',
		measured_at: iso(t0),
		recorded_at: null
	});
	const health = (more: Partial<PipelineHealth>): PipelineHealth => ({
		window_hours: 6,
		stopped: null,
		signals: [line(false)],
		...more
	});
	expect(healthHead(health({}))).toEqual({
		text: 'All 1 signals are within their thresholds.',
		bad: false
	});
	expect(healthHead(health({ stopped: 'The clock has not run.' }))).toEqual({
		text: 'The clock has not run.',
		bad: true
	});
	expect(healthHead(health({ signals: [line(true)] }))).toBeNull();
	// Stopped before it ever measured: there is no signal to show, and it still says so.
	expect(healthHead(health({ stopped: 'Never.', signals: [] }))?.text).toBe('Never.');
	expect(healthHead(health({ signals: [] }))).toBeNull();
	expect(healthLines(health({ signals: [line(true)] }))[0]!.why).toBe('why it broke');
});

const { run, sql, ctx } = useLocal('run-gaps');

test('a run is logged in the statement that takes its slot, so one that is cut off leaves its row', async () => {
	expect(await takeSlot(ctx, PATH)).not.toBeNull();
	const now = Date.now();
	const w = (later: number) => ({ start: now - 2 * M, end: now + later });
	const kinds = async (later: number) =>
		(await runGaps(ctx, w(later), now + later))!
			.filter((g) => g.kind !== 'missed')
			.map((g) => g.kind);
	// It may still be working; after five minutes it is not.
	expect(await kinds(M)).toEqual([]);
	expect(await kinds(6 * M)).toEqual(['unfinished']);
	// Too soon: no slot, no second row. An unscheduled job takes its slot and is not logged.
	expect(await takeSlot(ctx, PATH)).toBeNull();
	expect(await takeSlot(ctx, '/jobs/pr-facts')).not.toBeNull();
	expect(await sql('SELECT path, ok FROM job_run')).toEqual([{ path: PATH, ok: false }]);
	expect(await takeSlot(ctx, '/jobs/nowhere')).toBeNull();
});

test('a job that throws is logged as failed, and one that works as done', async () => {
	const { app } = await import('../api/index');
	const job = () => app.request(PATH, { method: 'POST' });
	const reset = async () => {
		await sql('DELETE FROM job_run');
		await sql('DELETE FROM job_slot');
	};
	const last = async () =>
		(
			await sql('SELECT ok, ended_at > started_at AS ended FROM job_run ORDER BY started_at DESC')
		)[0];
	await reset();
	expect((await job()).status).toBe(200);
	expect(await last()).toEqual({ ok: true, ended: true });
	await reset();
	await sql('ALTER TABLE actor_message RENAME TO actor_message_gone');
	expect((await job()).status).toBeGreaterThanOrEqual(500);
	await sql('ALTER TABLE actor_message_gone RENAME TO actor_message');
	expect(await last()).toEqual({ ok: false, ended: true });
	const now = Date.now() + 1000;
	expect(await runGaps(ctx, { start: now - M, end: now }, now)).toMatchObject([{ kind: 'failed' }]);
});

test('live reads the release around a gap, and health says the clock stopped', async () => {
	await sql('DELETE FROM job_run');
	expect(await runGaps(ctx, { start: t0, end: t0 + M }, t0 + M)).toBeNull();
	expect(await missedRuns(ctx, { start: t0, end: t0 + M }, t0 + M)).toBeNull();
	for (const m of [0, 1, 2, 6, 7])
		await sql('INSERT INTO job_run VALUES ($1, $2, $3, true)', [
			PATH,
			iso(t0 + m * M + 2000),
			iso(t0 + m * M + 5000)
		]);
	const hex = (c: string, n: number) => c.repeat(n);
	const [{ id }] = await sql(
		`INSERT INTO delivery.snapshot(base,policy,members,candidate,manifest,artifact,proof,state)
		 VALUES($1,$2,array[1::bigint],$3,$2,$2,$2,'green') RETURNING id::text`,
		[hex('a', 40), hex('b', 64), hex('c', 40)]
	);
	await sql(
		`INSERT INTO delivery.release(snapshot,staged,consent,receipt,observed,signed_at,observed_at)
		 VALUES($1,$2,$2,$2,$2,$3,$4)`,
		[id, hex('d', 64), iso(t0 + 2.5 * M), iso(t0 + 5.5 * M)]
	);
	const w = { start: t0, end: t0 + 8 * M };
	expect(await runGaps(ctx, w, w.end)).toEqual([
		{ path: PATH, kind: 'missed', from: t0 + 3 * M, count: 3, cause: `S-${id} was being installed` }
	]);
	expect(await missedRuns(ctx, w, w.end)).toMatchObject({ total: 3, by_path: { [PATH]: 3 } });
	expect((await run('pipeline.health')).stopped).toStartWith(
		'The clock has not run since 2026-12-14'
	);
});

test('a path the schedule no longer has neither hides a stop nor counts as one', async () => {
	await sql('DELETE FROM job_run');
	const now = Date.now();
	const log = (path: string, ago: number) =>
		sql('INSERT INTO job_run VALUES ($1, $2, $3, true)', [
			path,
			iso(now - ago),
			iso(now - ago + 1)
		]);
	await log('/jobs/retired', 20 * 24 * 60 * M);
	expect(await lastRun(ctx, now)).toEqual({ at: null, missed: 0 });
	expect(await runGaps(ctx, { start: now - M, end: now }, now)).toBeNull();
	await log(PATH, 10 * M);
	expect((await lastRun(ctx, now)).missed).toBeGreaterThanOrEqual(9);
	expect((await run('pipeline.health')).stopped).toStartWith('The clock has not run since');
});

test('the metrics name every gap of their window, so a later look still finds the cause', async () => {
	await sql('DELETE FROM job_run');
	for (const m of minutes(0, 60).filter((m) => m % 8 !== 7))
		await sql('INSERT INTO job_run VALUES ($1, $2, $3, true)', [
			PATH,
			iso(t0 + m * M + 2000),
			iso(t0 + m * M + 5000)
		]);
	const { ceilings } = await run('harness.metrics', { from: iso(t0), to: iso(t0 + 60 * M) });
	const { used, source } = ceilings.find(
		(c: { name: string }) => c.name === 'neon_schedule_missed'
	);
	expect(used).toBe(7);
	expect(source).toContain('(/jobs/actors 7)');
	expect(source).toContain('/jobs/actors 2026-12-14 10:55 UTC: nothing live recorded says why');
	// The newest five; an outage of days does not fill the page.
	expect(source).not.toContain('10:07 UTC');
	expect(source).toEndWith('; and 2 earlier');
});

test("the watcher's own pass reads the last hour's runs and traces the cause", async () => {
	const { watch } = await import('../api/ops/watch');
	const now = Date.now();
	await sql('DELETE FROM job_run');
	for (const [ago, ok] of [
		[90, false],
		[12, false],
		[2, true]
	] as const)
		await sql('INSERT INTO job_run VALUES ($1, $2, $3, $4)', [
			PATH,
			iso(now - ago * M),
			iso(now - ago * M + 900),
			ok
		]);
	const { crossed } = await watch(ctx, now);
	expect(crossed).toContain('runs_broken');
	const broken = (await run('pipeline.health')).signals.find(
		(s: { name: string }) => s.name === 'runs_broken'
	);
	// The one 90 minutes ago is not of this hour.
	expect(broken).toMatchObject({ value: 1, crossed: true });
	expect(broken.evidence).toContain("it failed; its error is in the function's log");
	const [traced] = await sql("SELECT description FROM trace WHERE subject = 'watch:runs_broken'");
	expect(traced.description).toContain('it failed');
});
