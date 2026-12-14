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
 * this run began, else null. One statement, so two callers at once cannot both take it. A scheduled
 * run is logged in the same one (I-447), not ended yet: cut off, it leaves its row and not a hole.
 * The time is text, to the microsecond, because it names the row.
 */
export async function takeSlot(ctx: OpContext, path: string): Promise<string | null> {
	const interval = MIN_INTERVAL_S[path];
	if (interval === undefined) return null;
	const [taken] = await ctx.db.query<{ started: string }>(
		`WITH slot AS (
		   INSERT INTO job_slot (path, at) VALUES ($1, now())
		   ON CONFLICT (path) DO UPDATE SET at = now()
		   WHERE job_slot.at <= now() - make_interval(secs => $2)
		   RETURNING path, at
		 ), logged AS (
		   INSERT INTO job_run (path, started_at, ended_at, ok) SELECT path, at, at, false FROM slot WHERE $3
		   ON CONFLICT (path, started_at) DO NOTHING
		 ) SELECT at::text AS started FROM slot`,
		[path, interval, path in SCHEDULE]
	);
	return taken?.started ?? null;
}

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

/** Writes how a scheduled run ended and drops what is older than 30 days, in one statement. */
export async function endRun(
	ctx: OpContext,
	run: { path: string; started: string; ok: boolean }
): Promise<void> {
	if (!(run.path in SCHEDULE)) return;
	try {
		await ctx.db.query(
			`WITH gone AS (DELETE FROM job_run WHERE started_at < now() - make_interval(secs => $4))
			 UPDATE job_run SET ok = $3,
			   ended_at = greatest(clock_timestamp(), started_at + interval '1 millisecond')
			 WHERE path = $1 AND started_at = $2::timestamptz`,
			[run.path, run.started, run.ok, KEEP_MS / 1000]
		);
	} catch (e) {
		log('warn', 'job_run.unlogged', { path: run.path, error: (e as Error).message });
	}
}

type Run = { path: string; started: number; ended: number; ok: boolean };
type Release = { name: string; from: number; to: number | null };
/** No pass takes this long; a run with no end after it was cut off. */
const CUT_OFF_MS = 5 * 60_000;
/** An installation takes minutes; one signed longer ago and not confirmed explains no missed run. */
const INSTALL_MS = 30 * 60_000;
/** The paths the schedule has today; the log may still hold older ones. */
const SCHEDULED = Object.keys(SCHEDULE);

/** Why a slot had no run, from what live recorded around it. */
function causeOf(
	slot: { at: number; until: number },
	path: string,
	before: Run | undefined,
	releases: Release[]
) {
	const least = MIN_INTERVAL_S[path]!;
	if (before && before.started + least * 1000 > slot.at)
		return `the run before began late, at ${new Date(before.started).toISOString().slice(11, 19)}, and a call within ${least} s of it is refused`;
	const release = releases.find(
		(r) => r.from < slot.until && Math.min(r.to ?? Infinity, r.from + INSTALL_MS) > slot.at
	);
	return release ? `${release.name} was being installed` : 'nothing live recorded says why';
}

/** The path's closed slots from its first logged run on that no run began in. */
function missedIn(path: string, runs: Run[], releases: Release[], from: number, to: number) {
	const gaps: Gap[] = [];
	let i = 0;
	let last: { until: number } | undefined;
	for (const s of slots(SCHEDULE[path]!, from, to)) {
		while (i < runs.length && runs[i]!.started < s.at) i++;
		if (s.until > to || (i < runs.length && runs[i]!.started < s.until)) continue;
		const cause = causeOf(s, path, runs[i - 1], releases);
		const open = gaps.at(-1);
		if (open && last?.until === s.at && open.cause === cause) open.count++;
		else gaps.push({ path, kind: 'missed', from: s.at, count: 1, cause });
		last = s;
	}
	return gaps;
}

/**
 * I-447: what the clock did not do in the window, oldest first: slots no run began in, runs that
 * failed and runs that never ended. The one place this is derived, from the run log and the releases.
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
			const broken = runs.flatMap((r): Gap[] => {
				if (r.ok || r.started < w.start) return [];
				const at = { path, from: r.started, count: 1 };
				if (r.ended > r.started)
					return [
						{ ...at, kind: 'failed', cause: "it failed; its error is in the function's log" }
					];
				return now - r.started > CUT_OFF_MS
					? [
							{
								...at,
								kind: 'unfinished',
								cause: 'it began and no end was logged: it was cut off or could not write'
							}
						]
					: [];
			});
			const from = Math.max(w.start, f.first[path]!);
			return [...missedIn(path, runs, f.releases, from, to), ...broken];
		})
		.sort((a, b) => a.from - b.from);
}

/** The gaps in the window, or null when the log holds no run at all. */
export async function runGaps(
	ctx: OpContext,
	w: { start: number; end: number },
	now = Date.now()
): Promise<Gap[] | null> {
	const ms = (at: string) => new Date(at).getTime();
	const iso = (at: number) => new Date(at).toISOString();
	// The run before the window may explain its first slot.
	const window = [iso(w.start - CUT_OFF_MS), iso(w.end)];
	const [first, runs, releases] = await Promise.all([
		ctx.db.query<{ path: string; at: string }>(
			'SELECT path, min(started_at) AS at FROM job_run WHERE path = ANY($1::text[]) GROUP BY path',
			[SCHEDULED]
		),
		ctx.db.query<{ path: string; started_at: string; ended_at: string; ok: boolean }>(
			`SELECT path, started_at, ended_at, ok FROM job_run WHERE started_at >= $1 AND started_at < $2`,
			window
		),
		ctx.db.query<{ name: string; signed_at: string; observed_at: string | null }>(
			`SELECT 'S-' || snapshot AS name, signed_at, observed_at FROM delivery.release
			 WHERE signed_at < $2 AND (observed_at IS NULL OR observed_at > $1)`,
			window
		)
	]);
	if (!first.length) return null;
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

/** The closed slots in the window without a run, counted per path and named; null when the log holds no run at all. */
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

/** When the clock last ran and how many of its slots have closed since, at most an hour of them. */
export async function lastRun(ctx: OpContext, now = Date.now()) {
	const [row] = await ctx.db.query<{ path: string; at: string }>(
		`SELECT path, max(started_at) AS at FROM job_run WHERE path = ANY($1::text[])
		 GROUP BY path ORDER BY at LIMIT 1`,
		[SCHEDULED]
	);
	if (!row) return { at: null, missed: 0 };
	const at = new Date(row.at).getTime();
	const since = slots(SCHEDULE[row.path]!, at + 1, Math.min(now, at + 3_600_000));
	return { at, missed: since.filter((s) => s.until <= now).length };
}
