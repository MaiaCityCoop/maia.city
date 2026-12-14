// I-277: live keeps a log of its Neon scheduled runs, so missed runs can be counted. The job router
// writes one row per run (path, started, ended, ok); what did not run is read from it (I-447). I-335: the JOBS table (api/jobs.ts) is the one source; neon.ts's triggers are built
// from it, and SCHEDULE and MIN_INTERVAL_S below are views of it, never copies.
import { JOBS } from '../jobs';
import { log } from '../log';
import type { Gap } from '../watch';
import type { OpContext } from './registry';

/** Each scheduled path and its cron, as the JOBS table (and so neon.ts's triggers) say. */
export const SCHEDULE: Record<string, string> = Object.fromEntries(
	Object.entries(JOBS).flatMap(([path, j]) => (j.cron ? [[path, j.cron]] : []))
);

const KEEP_MS = 30 * 86_400_000;

/** I-308: the least time between two runs of each job path (JOBS' minInterval). */
export const MIN_INTERVAL_S: Record<string, number> = Object.fromEntries(
	Object.entries(JOBS).map(([path, j]) => [path, j.minInterval])
);

/**
 * Takes the path's slot when its last run began at least MIN_INTERVAL_S ago (or never): answers when
 * this run began, else null. One statement, so two callers at once cannot both take it. The time is
 * text, to the microsecond, because it names the run's row in the log.
 */
export async function takeSlot(ctx: OpContext, path: string): Promise<string | null> {
	const interval = MIN_INTERVAL_S[path];
	if (interval === undefined) return null;
	const [taken] = await ctx.db.query<{ started: string }>(
		`INSERT INTO job_slot (path, at) VALUES ($1, now())
		 ON CONFLICT (path) DO UPDATE SET at = now()
		 WHERE job_slot.at <= now() - make_interval(secs => $2)
		 RETURNING at::text AS started`,
		[path, interval]
	);
	return taken?.started ?? null;
}

/** The log records the runs and never stops one: a row that cannot be written is only warned about. */
async function logRun(ctx: OpContext, path: string, text: string, values: unknown[]) {
	if (!(path in SCHEDULE)) return;
	try {
		await ctx.db.query(text, values);
	} catch (e) {
		log('warn', 'job_run.unlogged', { path, error: (e as Error).message });
	}
}

/** Logs a scheduled run as it begins, not ended yet (I-447): cut off, it leaves its row, not a hole. */
export const beginRun = (ctx: OpContext, path: string, started: string) =>
	logRun(
		ctx,
		path,
		`INSERT INTO job_run (path, started_at, ended_at, ok) VALUES ($1, $2::timestamptz, $2::timestamptz, false)
		 ON CONFLICT (path, started_at) DO NOTHING`,
		[path, started]
	);

/**
 * Writes how a scheduled run ended, its whole row if its beginning could not be logged, and drops what
 * is older than 30 days, in one statement.
 */
export const endRun = (ctx: OpContext, run: { path: string; started: string; ok: boolean }) =>
	logRun(
		ctx,
		run.path,
		`WITH gone AS (DELETE FROM job_run WHERE started_at < now() - make_interval(secs => $4))
		 INSERT INTO job_run (path, started_at, ended_at, ok)
		 VALUES ($1, $2::timestamptz, greatest(clock_timestamp(), $2::timestamptz + interval '1 millisecond'), $3)
		 ON CONFLICT (path, started_at) DO UPDATE SET ended_at = excluded.ended_at, ok = excluded.ok`,
		[run.path, run.started, run.ok, KEEP_MS / 1000]
	);

/** One field of a cron (minute or hour): *, n, a-b, with an optional /step, comma separated. */
function field(spec: string, max: number): Set<number> {
	const out = new Set<number>();
	for (const part of spec.split(',')) {
		const [range = '', stepText] = part.split('/');
		const step = stepText === undefined ? 1 : Number(stepText);
		const [lo, hi] =
			range === '*'
				? [0, max]
				: range.includes('-')
					? range.split('-').map(Number)
					: [Number(range), Number(range)];
		if (![lo, hi, step].every(Number.isInteger) || step < 1 || lo! < 0 || hi! > max || lo! > hi!)
			throw new Error(`cron field not understood: ${spec}`);
		for (let v = lo!; v <= hi!; v += step) out.add(v);
	}
	return out;
}

/** A cron of minute and hour (UTC); day, month and weekday must be *. Answers whether a minute matches. */
export function cronMatcher(cron: string): (at: number) => boolean {
	const parts = cron.trim().split(/\s+/);
	if (parts.length !== 5 || parts.slice(2).some((p) => p !== '*'))
		throw new Error(`cron not understood: ${cron}`);
	const minutes = field(parts[0]!, 59);
	const hours = field(parts[1]!, 23);
	return (at) => {
		const d = new Date(at);
		return minutes.has(d.getUTCMinutes()) && hours.has(d.getUTCHours());
	};
}

/** The cron's slots from start to end (minutes), each with the next slot as its end. */
export function slots(cron: string, start: number, end: number): { at: number; until: number }[] {
	const match = cronMatcher(cron);
	const times: number[] = [];
	for (let t = Math.ceil(start / 60_000) * 60_000; t < end + 2 * 86_400_000; t += 60_000) {
		if (!match(t)) continue;
		times.push(t);
		if (t >= end) break;
	}
	return times.slice(0, -1).map((at, i) => ({ at, until: times[i + 1]! }));
}

type Run = { path: string; started: number; ended: number; ok: boolean };
type Release = { name: string; from: number; to: number | null };
/** No pass takes this long; a run with no end after it was cut off. */
const CUT_OFF_MS = 5 * 60_000;
/** A tick this much before its minute is that minute's run. */
const EARLY_MS = 1000;
/** An installation takes minutes; one signed longer ago and not confirmed explains nothing. */
const INSTALL_MS = 30 * 60_000;
/** The schedule needs a moment to come back after a release was confirmed. */
const SETTLE_MS = 2 * 60_000;
/** The paths the schedule has today; the log may still hold older ones. */
const SCHEDULED = Object.keys(SCHEDULE);

/** The release being installed in this time, or just before it, if any. */
const releaseIn = (releases: Release[], from: number, until: number) =>
	releases.find(
		(r) => r.from < until && Math.min(r.to ?? Infinity, r.from + INSTALL_MS) + SETTLE_MS > from
	);
const installed = (r: Release) => `${r.name} was installed around then`;

/** Why a slot had no run, from what live recorded around it; a release is expected to cost some. */
function causeOf(
	slot: { at: number; until: number },
	path: string,
	before: Run | undefined,
	releases: Release[]
): Pick<Gap, 'cause' | 'expected'> {
	const release = releaseIn(releases, slot.at, slot.until);
	if (release) return { cause: installed(release), expected: true };
	const least = MIN_INTERVAL_S[path]!;
	if (before && before.started + least * 1000 > slot.at)
		return {
			cause: `the run before began late, at ${new Date(before.started).toISOString().slice(11, 19)}, and a call within ${least} s of it is refused`
		};
	return { cause: 'nothing live recorded says why' };
}

/** The path's closed slots from its first logged run on that no run began in. */
function missedIn(path: string, runs: Run[], releases: Release[], from: number, to: number) {
	const gaps: Gap[] = [];
	let i = 0;
	let last: { until: number } | undefined;
	for (const s of slots(SCHEDULE[path]!, from, to)) {
		while (i < runs.length && runs[i]!.started + EARLY_MS < s.at) i++;
		if (s.until > to || (i < runs.length && runs[i]!.started + EARLY_MS < s.until)) continue;
		const why = causeOf(s, path, runs[i - 1], releases);
		const open = gaps.at(-1);
		if (open && last?.until === s.at && open.cause === why.cause) open.count++;
		else gaps.push({ path, kind: 'missed', from: s.at, count: 1, ...why });
		last = s;
	}
	return gaps;
}

/** What went wrong with a run that did begin, or null: it ended well, or may still be working. */
function brokenRun(r: Run, releases: Release[], now: number): Gap | null {
	if (r.ok) return null;
	const at = { path: r.path, from: r.started, count: 1 };
	if (r.ended > r.started)
		return { ...at, kind: 'failed', cause: "it failed; its error is in the function's log" };
	if (now - r.started <= CUT_OFF_MS) return null;
	const cause = 'it began and no end was logged';
	const release = releaseIn(releases, r.started, r.started + 60_000);
	return release
		? { ...at, kind: 'unfinished', cause: `${cause}; ${installed(release)}`, expected: true }
		: { ...at, kind: 'unfinished', cause: `${cause}: it was cut off or could not write` };
}

/**
 * I-447: what the clock did not do from the window's start up to its end, oldest first: slots no run
 * began in, runs that failed and runs that never ended. The one place this is derived, from the run
 * log and the releases.
 */
export function gapsOf(
	f: { runs: Run[]; releases: Release[]; first: Record<string, number> },
	w: { start: number; end: number },
	now: number
): Gap[] {
	const to = Math.min(w.end, now);
	return Object.keys(f.first)
		.flatMap((path) => {
			const runs = f.runs.filter((r) => r.path === path).sort((a, b) => a.started - b.started);
			const broken = runs
				.filter((r) => r.started >= w.start && r.started < w.end)
				.flatMap((r) => brokenRun(r, f.releases, now) ?? []);
			const from = Math.max(w.start, f.first[path]!);
			return [...missedIn(path, runs, f.releases, from, to), ...broken];
		})
		.sort((a, b) => a.from - b.from);
}

/** Reads the run log; where that fails it is warned about and the answer is undefined: not seen. */
async function seen<T>(read: Promise<T>): Promise<T | undefined> {
	try {
		return await read;
	} catch (e) {
		log('warn', 'job_run.unread', { error: (e as Error).message });
		return undefined;
	}
}

/** The gaps in the window, or null when the log holds no run at all or cannot be read. */
export async function runGaps(
	ctx: OpContext,
	w: { start: number; end: number },
	now = Date.now()
): Promise<Gap[] | null> {
	const ms = (at: string) => new Date(at).getTime();
	const iso = (at: number) => new Date(at).toISOString();
	// The run before the window may explain its first slot.
	const window = [iso(w.start - CUT_OFF_MS), iso(w.end)];
	const read = await seen(
		Promise.all([
			ctx.db.query<{ path: string; at: string }>(
				'SELECT path, min(started_at) AS at FROM job_run WHERE path = ANY($1::text[]) GROUP BY path',
				[SCHEDULED]
			),
			ctx.db.query<{ path: string; started_at: string; ended_at: string; ok: boolean }>(
				`SELECT path, started_at, ended_at, ok FROM job_run WHERE started_at >= $1 AND started_at < $2`,
				window
			)
		])
	);
	if (!read?.[0].length) return null;
	const [first, runs] = read;
	const releases = await ctx.db.query<{
		name: string;
		signed_at: string;
		observed_at: string | null;
	}>(
		`SELECT 'S-' || snapshot AS name, signed_at, observed_at FROM delivery.release
		 WHERE signed_at < $2 AND (observed_at IS NULL OR observed_at > $1)`,
		window
	);
	return gapsOf(
		{
			first: Object.fromEntries(first.map((f) => [f.path, ms(f.at)])),
			runs: runs.map((r) => ({
				path: r.path,
				started: ms(r.started_at),
				ended: ms(r.ended_at),
				ok: r.ok
			})),
			releases: releases.map((r) => ({
				name: r.name,
				from: ms(r.signed_at),
				to: r.observed_at ? ms(r.observed_at) : null
			}))
		},
		w,
		now
	);
}

/** The closed slots in the window without a run, counted per path and named; null when runGaps is. */
export async function missedRuns(
	ctx: OpContext,
	w: { start: number; end: number },
	now = Date.now()
): Promise<{ total: number; by_path: Record<string, number>; gaps: Gap[] } | null> {
	const gaps = (await runGaps(ctx, w, now))?.filter((g) => g.kind === 'missed');
	if (!gaps) return null;
	const by_path: Record<string, number> = {};
	for (const g of gaps) by_path[g.path] = (by_path[g.path] ?? 0) + g.count;
	return { total: gaps.reduce((n, g) => n + g.count, 0), by_path, gaps };
}

/**
 * When the clock last ran (null: never logged, undefined: the log cannot be read) and how many of its
 * slots have closed since, at most an hour of them.
 */
export async function lastRun(ctx: Pick<OpContext, 'db'>, now = Date.now()) {
	const rows = await seen(
		ctx.db.query<{ path: string; at: string }>(
			`SELECT path, max(started_at) AS at FROM job_run WHERE path = ANY($1::text[])
			 GROUP BY path ORDER BY at LIMIT 1`,
			[SCHEDULED]
		)
	);
	if (!rows) return { at: undefined, missed: 0 };
	const [row] = rows;
	if (!row) return { at: null, missed: 0 };
	const at = new Date(row.at).getTime();
	const since = slots(SCHEDULE[row.path]!, at + 1, Math.min(now, at + 3_600_000));
	return { at, missed: since.filter((s) => s.until <= now).length };
}
