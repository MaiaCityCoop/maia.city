// I-277: live keeps a log of its Neon scheduled runs. The job router writes one row per run (path,
// started, ended, ok). I-335: the JOBS table (api/jobs.ts) is the one source; neon.ts's triggers are built
// from it, and SCHEDULE and MIN_INTERVAL_S below are views of it, never copies.
import { JOBS } from '../jobs';
import { log } from '../log';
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
