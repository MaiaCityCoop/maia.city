// I-447: what live's clock did not do is named with its cause, from the run log and the releases.
import { afterAll, expect, test } from 'bun:test';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { compile } from 'svelte/compiler';
import { render } from 'svelte/server';
import {
	beginRun,
	endRun,
	gapsOf,
	lastRun,
	missedRuns,
	runGaps,
	takeSlot
} from '../api/ops/job-runs';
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
	expect(gaps).toMatchObject([
		{ from: t0 + 5 * M, count: 3, cause: 'S-9 was installed around then', expected: true }
	]);
	expect(gapLine(gaps[0]!)).toBe(
		'/jobs/actors 2026-12-14 10:05 to 10:07 UTC, 3 runs: S-9 was installed around then'
	);
	// Still being installed: it has no end yet.
	expect(read(runs, [{ ...release, to: null }])[0]).toMatchObject({ count: 3 });
	// Signed long ago and never confirmed: an installation takes minutes, so it explains nothing.
	const stuck = { ...release, from: t0 - 60 * M, to: null };
	expect(read(runs, [stuck])[0]!.cause).toBe('nothing live recorded says why');
	// Over before the gap, or begun after it, it explains nothing.
	for (const other of [
		{ ...release, from: t0, to: t0 + 2 * M },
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

test('a tick a moment early is the run of its minute, not a late one of the minute before', () => {
	const early = (m: number) => at(m, { started: t0 + m * M - 20 });
	expect(read(minutes(0, 20).map((m) => (m === 7 ? early(m) : at(m))))).toEqual([]);
	// Every tick early, the first of them just before the window.
	expect(read(minutes(0, 20).map(early))).toEqual([]);
	// Two seconds early is another run: this minute's own is missing.
	const runs = minutes(0, 20).map((m) => (m === 7 ? at(m, { started: t0 + m * M - 2000 }) : at(m)));
	expect(read(runs)[0]).toMatchObject({
		from: t0 + 7 * M,
		cause: expect.stringContaining('began late')
	});
});

test('just after a release was confirmed it still explains a gap, a while later it does not', () => {
	const release = { name: 'S-9', from: t0 + 2 * M, to: t0 + 5 * M };
	const without = (missing: number) =>
		read(
			minutes(0, 20).flatMap((m) => (m === missing ? [] : [at(m)])),
			[release]
		)[0]!;
	expect(without(5)).toMatchObject({ expected: true });
	expect(without(6)).toMatchObject({ expected: true });
	expect(without(8).expected).toBeUndefined();
});

test('a run cut off by a release names it, and is expected then; a failed one never is', () => {
	const cut = at(6, { ended: t0 + 6 * M + 2000, ok: false });
	const runs = minutes(0, 20).map((m) => (m === 6 ? cut : at(m)));
	const release = { name: 'S-9', from: t0 + 6 * M + 10_000, to: t0 + 6 * M + 50_000 };
	expect(read(runs, [release])).toEqual([
		{
			path: PATH,
			kind: 'unfinished',
			from: t0 + 6 * M + 2000,
			count: 1,
			cause: 'it began and no end was logged; S-9 was installed around then',
			expected: true
		}
	]);
	const failed = runs.map((r) => (r === cut ? at(6, { ok: false }) : r));
	expect(read(failed, [release])[0]).toEqual({
		path: PATH,
		kind: 'failed',
		from: t0 + 6 * M + 2000,
		count: 1,
		cause: "it failed; its error is in the function's log"
	});
});

test('the window is closed at its start and open at its end', () => {
	const w = { start: t0 + 5 * M, end: t0 + 10 * M };
	const gaps = (runs: Run[]) =>
		gapsOf({ runs, releases: [], first: { [PATH]: t0 } }, w, t0 + 60 * M).map((g) => [
			g.kind,
			(g.from - t0) / M
		]);
	const all = minutes(0, 20);
	expect(gaps(all.filter((m) => ![4, 5, 9, 10].includes(m)).map((m) => at(m)))).toEqual([
		['missed', 5],
		['missed', 9]
	]);
	// A broken run counts in the window it began in.
	const broken = (started: number) =>
		gaps([...all.map((m) => at(m)), { path: PATH, started, ended: started + 1, ok: false }]);
	expect(broken(w.start - 1)).toEqual([]);
	expect(broken(w.start)).toEqual([['failed', 5]]);
	expect(broken(w.end - 1)).toHaveLength(1);
	expect(broken(w.end)).toEqual([]);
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

test('a gap a release explains is named and raises no alarm, so it cannot hide a real one', () => {
	const gap = (m: number, expected?: true) => ({
		path: PATH,
		kind: 'missed' as const,
		from: t0 + m * M,
		count: 1,
		cause: expected ? 'S-9 was installed around then' : 'nothing live recorded says why',
		...(expected && { expected })
	});
	const signal = (runs: WatchFacts['runs']) =>
		byName({ ...quiet, runs })['ceiling:neon_schedule_missed']!;
	expect(signal([gap(1, true)])).toMatchObject({ value: 0, crossed: false });
	expect(signal([gap(1, true)]).evidence).toContain('S-9 was installed around then');
	expect(signal([gap(1, true), gap(9)])).toMatchObject({ crossed: true });
	// The unexplained one is named first, whatever came after it.
	expect(
		signal([gap(1), gap(2, true), gap(3, true), gap(4, true), gap(5, true)]).evidence
	).toStartWith('/jobs/actors 2026-12-14 10:01 UTC: nothing live recorded says why');
	const cut = { ...gap(1, true), kind: 'unfinished' as const };
	expect(byName({ ...quiet, runs: [cut] }).runs_broken).toMatchObject({ value: 0, crossed: false });
});

test('a signal names three gaps and counts the rest, however they alternate', () => {
	const kinds = ['missed', 'failed'] as const;
	const runs = minutes(0, 60).map((m) => ({
		path: PATH,
		kind: kinds[m % 2]!,
		from: t0 + m * M,
		count: 1,
		cause: 'why'
	}));
	const s = byName({ ...quiet, runs });
	for (const name of ['ceiling:neon_schedule_missed', 'runs_broken']) {
		expect(s[name]!.evidence.match(/UTC/g)).toHaveLength(3);
		expect(s[name]!.evidence).toEndWith('; and 27 more');
	}
	expect(s.runs_broken!.value).toBe(30);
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
	// The log cannot be read: that is said, and what the watcher's own readings still show.
	const blind = { ...on, last_run: undefined };
	expect(stopped(blind)).toBe(
		'The run log cannot be read, so missed and failed runs are not seen.'
	);
	expect(stopped({ ...blind, measured_at: t0 - 40 * M })).toBe(
		'The run log cannot be read, so missed and failed runs are not seen. The watcher has measured nothing since 2026-12-14 09:20 UTC.'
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

test('a run is logged as it begins, so one that is cut off leaves its row', async () => {
	const started = await takeSlot(ctx, PATH);
	await beginRun(ctx, PATH, started!);
	const now = Date.now();
	const w = (later: number) => ({ start: now - 2 * M, end: now + later });
	const kinds = async (later: number) =>
		(await runGaps(ctx, w(later), now + later))!
			.filter((g) => g.kind !== 'missed')
			.map((g) => g.kind);
	// It may still be working; after five minutes it is not.
	expect(await kinds(M)).toEqual([]);
	expect(await kinds(6 * M)).toEqual(['unfinished']);
	// Too soon: no slot. An unscheduled job takes its slot and is not logged.
	expect(await takeSlot(ctx, PATH)).toBeNull();
	await beginRun(ctx, '/jobs/pr-facts', (await takeSlot(ctx, '/jobs/pr-facts'))!);
	expect(await sql('SELECT path, ok FROM job_run')).toEqual([{ path: PATH, ok: false }]);
	expect(await takeSlot(ctx, '/jobs/nowhere')).toBeNull();
});

test('a run log that is missing or refuses to be written stops no job, and health says so', async () => {
	const { app } = await import('../api/index');
	const { JOBS } = await import('../api/jobs');
	const all = async () => {
		await sql('DELETE FROM job_slot');
		const status: Record<string, number> = {};
		for (const path of Object.keys(JOBS).reverse())
			status[path] = (await app.request(path, { method: 'POST' })).status;
		return status;
	};
	const worked = Object.fromEntries(Object.keys(JOBS).map((p) => [p, 200]));
	expect({ ...(await all()), '/jobs/actors': 200 }).toEqual(worked);
	await sql('ALTER TABLE job_run RENAME TO job_run_gone');
	try {
		expect(await all()).toEqual(worked);
		const health = await run('pipeline.health');
		expect(health.stopped).toStartWith('The run log cannot be read');
		expect(health.signals.length).toBeGreaterThan(5);
		const by = Object.fromEntries(health.signals.map((s: { name: string }) => [s.name, s]));
		expect(by.runs_broken).toMatchObject({ value: null, evidence: 'unknown' });
		expect(by['ceiling:neon_schedule_missed']).toMatchObject({ value: null, evidence: 'unknown' });
		expect((await run('harness.metrics')).ceilings).toContainEqual(
			expect.objectContaining({ name: 'neon_schedule_missed', used: null })
		);
	} finally {
		await sql('ALTER TABLE job_run_gone RENAME TO job_run');
	}
	await sql(
		`CREATE FUNCTION refuse() RETURNS trigger LANGUAGE plpgsql AS $$BEGIN RAISE 'full'; END$$`
	);
	await sql(
		'CREATE TRIGGER refuse BEFORE INSERT ON job_run FOR EACH ROW EXECUTE FUNCTION refuse()'
	);
	try {
		expect(await all()).toEqual(worked);
	} finally {
		await sql('DROP TRIGGER refuse ON job_run');
		await sql('DROP FUNCTION refuse()');
	}
});

test('a run whose beginning could not be logged is logged by its end, and old rows go, only old ones', async () => {
	await sql('DELETE FROM job_run');
	await sql('DELETE FROM job_slot');
	const day = 24 * 60 * M;
	for (const days of [31, 29, 1])
		await sql('INSERT INTO job_run VALUES ($1, $2, $3, true)', [
			PATH,
			iso(Date.now() - days * day),
			iso(Date.now() - days * day + 1)
		]);
	const started = (await takeSlot(ctx, PATH))!;
	await endRun(ctx, { path: PATH, started, ok: true });
	const rows = await sql(
		'SELECT started_at, ended_at > started_at AS ended, ok FROM job_run ORDER BY 1'
	);
	expect(rows.map((r) => Math.round((Date.now() - Date.parse(r.started_at)) / day))).toEqual([
		29, 1, 0
	]);
	expect(rows[2]).toMatchObject({ ended: true, ok: true });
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

test('health says since when the watcher measured nothing while the clock runs', async () => {
	await sql('DELETE FROM job_run');
	for (const m of minutes(0, 5))
		await sql('INSERT INTO job_run VALUES ($1, $2, $3, true)', [
			PATH,
			iso(Date.now() - m * M),
			iso(Date.now() - m * M + 1)
		]);
	const { watch } = await import('../api/ops/watch');
	await watch(ctx);
	expect((await run('pipeline.health')).stopped).toBeNull();
	await sql("UPDATE watch_signal SET measured_at = measured_at - interval '40 minutes'");
	expect((await run('pipeline.health')).stopped).toStartWith(
		'The clock runs, but the watcher has measured nothing since'
	);
});

test('a job logs its beginning before it works: if its end is never written, that row is what is left', async () => {
	const { app } = await import('../api/index');
	await sql('DELETE FROM job_run');
	await sql('DELETE FROM job_slot');
	// The end is an update of the row the beginning wrote; here it never arrives.
	await sql(
		`CREATE FUNCTION lose() RETURNS trigger LANGUAGE plpgsql AS $$BEGIN RETURN NULL; END$$`
	);
	await sql('CREATE TRIGGER lose BEFORE UPDATE ON job_run FOR EACH ROW EXECUTE FUNCTION lose()');
	try {
		expect((await app.request(PATH, { method: 'POST' })).status).toBe(200);
	} finally {
		await sql('DROP TRIGGER lose ON job_run');
		await sql('DROP FUNCTION lose()');
	}
	expect(await sql('SELECT ok, ended_at = started_at AS open FROM job_run')).toEqual([
		{ ok: false, open: true }
	]);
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
		{
			path: PATH,
			kind: 'missed',
			from: t0 + 3 * M,
			count: 3,
			cause: `S-${id} was installed around then`,
			expected: true
		}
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
	// The newest three; an outage of days does not fill the page.
	expect(source).not.toContain('10:07 UTC');
	expect(source).toEndWith('; and 4 more');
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

const dir = mkdtempSync(join(import.meta.dir, '../node_modules/.cache-panel-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

test('the panel draws the stop as an alert, and under a crossed signal its cause', async () => {
	const built = await Bun.build({
		entrypoints: ['src/lib/PipelinePanel.svelte'],
		outdir: dir,
		target: 'bun',
		external: ['svelte', 'svelte/*'],
		plugins: [
			{
				name: 'svelte',
				setup(b) {
					// Answers stand in for the two ops the panel reads.
					b.onResolve({ filter: /\/data\.svelte$/ }, () => ({ path: 'data', namespace: 'stub' }));
					b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({
						contents: `export const op = (name) => globalThis.panel[name];
							export const query = (read) => ({ value: read(), error: null, loading: false });`,
						loader: 'js'
					}));
					b.onLoad({ filter: /\.svelte$/ }, ({ path }) => ({
						contents: compile(readFileSync(path, 'utf8'), { generate: 'server', filename: path }).js
							.code,
						loader: 'js'
					}));
				}
			}
		]
	});
	const Panel = (await import(built.outputs[0]!.path)).default;
	const draw = (stop: string | null, crossed: boolean) => {
		Object.assign(globalThis, {
			panel: {
				'pipeline.health': {
					window_hours: 6,
					stopped: stop,
					signals: [
						{
							name: 'runs_broken',
							value: Number(crossed),
							threshold: 0,
							crossed,
							evidence: 'it was cut off',
							measured_at: iso(t0),
							recorded_at: null
						}
					]
				}
			}
		});
		return render(Panel, { props: {} }).body;
	};
	expect(draw('The clock has not run.', false)).toMatch(
		/<p(?=[^>]*class="[^"]*crossed)(?=[^>]*role="alert")[^>]*>The clock has not run\.<\/p>/
	);
	expect(draw('The clock has not run.', false)).not.toContain('within their thresholds');
	expect(draw(null, true)).toMatch(
		/runs broken: 1[\s\S]*<p class="text-sm[^"]*">it was cut off<\/p>/
	);
	expect(draw(null, false)).toMatch(/<p(?![^>]*alert)[^>]*>All 1 signals are within/);
});
