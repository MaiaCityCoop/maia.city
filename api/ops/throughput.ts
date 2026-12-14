import { log } from '../log';
import { config } from '../config';
import type { Forge, RunTime } from '../forge';
import { BUDGET } from './forge-outbox';
import { missedRuns } from './job-runs';
import { type Gap, gapLine } from '../watch';
import type { OpContext } from './registry';

export const DAY = 86_400_000;

/** The value at a fraction of the sorted list (nearest rank), or null when it is empty. */
export function rank(sorted: number[], q: number): number | null {
	if (!sorted.length) return null;
	return sorted[Math.min(sorted.length - 1, Math.ceil(q * sorted.length) - 1)];
}
export const ratio = (n: number, of: number) => (of ? Math.round((n / of) * 1000) / 1000 : null);
export const hours = (ms: number) => Math.round((ms / 3_600_000) * 10) / 10;
export const round = (n: number, places: number) => Math.round(n * 10 ** places) / 10 ** places;
/** Count, median and p80 hours of a list of durations. */
function spread(ms: number[]) {
	const sorted = [...ms].sort((a, b) => a - b);
	return {
		count: sorted.length,
		median_hours: sorted.length ? hours(rank(sorted, 0.5)!) : null,
		p80_hours: sorted.length ? hours(rank(sorted, 0.8)!) : null
	};
}

/** The most spans open at one moment, within the window. */
function peak(spans: { start: number; end: number }[], w: Win) {
	const edges = spans
		.map((s) => ({ start: Math.max(s.start, w.start), end: Math.min(s.end, w.end) }))
		.filter((s) => s.end > s.start)
		.flatMap((s) => [
			{ at: s.start, d: 1 },
			{ at: s.end, d: -1 }
		])
		.sort((a, b) => a.at - b.at || a.d - b.d);
	let open = 0;
	let most = 0;
	for (const e of edges) most = Math.max(most, (open += e.d));
	return most;
}

/** The most times within any span of the given length (sorted ascending). */
function busiest(times: number[], span: number) {
	let most = 0;
	for (let i = 0, j = 0; j < times.length; j++) {
		while (times[j]! - times[i]! >= span) i++;
		most = Math.max(most, j - i + 1);
	}
	return most;
}

export type Win = { start: number; end: number };

/** One hard limit and how much of it the window used at its busiest; null where nothing records it. */
export type Ceiling = {
	name: string;
	used: number | null;
	limit: number;
	use: number | null;
	refused?: number;
	source: string;
};
const ceiling = (
	name: string,
	used: number | null,
	limit: number,
	source: string,
	refused?: number
): Ceiling => ({
	name,
	used,
	limit,
	// A limit of 0 (nothing may be missed) is met at 0 and reached at any use.
	use: used === null ? null : limit ? ratio(used, limit) : Math.min(used, 1),
	...(refused === undefined ? {} : { refused }),
	source
});

/** GitHub's run timing, read once per forge and window start (to the ten minutes), read-only. */
const RUNS_TTL = 10 * 60_000;
const runCache = new WeakMap<Forge, Map<number, { at: number; runs: RunTime[] }>>();
async function runTimes(ctx: OpContext, since: number): Promise<RunTime[] | null> {
	const forge = ctx.ports.forge;
	if (!forge) return null;
	const key = Math.floor(since / RUNS_TTL);
	const cache = runCache.get(forge) ?? new Map();
	runCache.set(forge, cache);
	const hit = cache.get(key);
	if (hit && Date.now() - hit.at < RUNS_TTL) return hit.runs;
	const values = await forge.runTimes(since).catch(() => {
		log('warn', 'throughput.timing_unavailable');
		return null;
	});
	if (!values) return null;
	// A run may appear on both sides of a page boundary. Inconsistent samples
	// are not a complete cost record.
	const unique = new Map<number, RunTime>();
	for (const r of values) {
		const prior = unique.get(r.id);
		unique.set(
			r.id,
			prior && (prior.jobMs !== r.jobMs || prior.started !== r.started || prior.ended !== r.ended)
				? { ...r, jobMs: undefined }
				: r
		);
	}
	const runs = [...unique.values()];
	cache.set(key, { at: Date.now(), runs });
	return runs;
}

async function usage(ctx: OpContext, w: Win, window: string[]) {
	const [outbox, runs, missed] = await Promise.all([
		ctx.db.query<{
			sent_at: string | null;
			attempts: number;
		}>(
			`SELECT sent_at,attempts FROM forge_outbox WHERE adapter='github' AND
 ((sent_at >= $1 AND sent_at < $2) OR (sent_at IS NULL AND attempts>0 AND created_at >= $1 AND created_at < $2))`,
			window
		),
		runTimes(ctx, w.start),
		missedRuns(ctx, w)
	]);
	return { outbox, runs, missed };
}
type Read = Awaited<ReturnType<typeof usage>>;
export async function ceilingUsage(ctx: OpContext, w: Win, window: string[]) {
	return ceilingsOf(await usage(ctx, w, window), w);
}

/** How many gaps the metrics name: the newest ones. */
const NAMED = 5;
/** " (/jobs/actors 2): <each gap and its cause>; and 3 earlier", or nothing. */
function missedBy({ by_path, gaps }: { by_path: Record<string, number>; gaps: Gap[] }) {
	if (!gaps.length) return '';
	const counts = Object.entries(by_path).map(([p, n]) => `${p} ${n}`);
	const named = gaps.slice(-NAMED).map(gapLine);
	if (gaps.length > NAMED) named.push(`and ${gaps.length - NAMED} earlier`);
	return ` (${counts.join(', ')}): ${named.join('; ')}`;
}

const OUTBOX = 'the GitHub outbox';
function ceilingsOf(r: Read, w: Win): Ceiling[] {
	const github = r.outbox
		.flatMap((o) => (o.sent_at ? [new Date(o.sent_at).getTime()] : []))
		.sort((a, b) => a - b);
	const refused = r.outbox.filter((o) => o.attempts > 0).length;
	const now = Date.now();
	const actions = r.runs
		? peak(
				r.runs.map((x) => ({ start: x.started, end: x.ended ?? now })),
				w
			)
		: null;
	return [
		ceiling(
			'github_writes_per_minute',
			busiest(github, 60_000),
			BUDGET.perMinute,
			`${OUTBOX}: writes sent in the busiest minute; refused counts those GitHub paused`,
			refused
		),
		ceiling(
			'github_writes_per_hour',
			busiest(github, 3_600_000),
			BUDGET.perHour,
			`${OUTBOX}: writes sent in the busiest hour`,
			refused
		),
		ceiling(
			'actions_at_once',
			actions,
			config.github.actionsAtOnce,
			actions === null
				? 'unknown: no Forge timing'
				: "GitHub's run timing through the forge: workflow runs at once (each is at least one job)"
		),
		ceiling(
			'neon_schedule_missed',
			r.missed?.total ?? null,
			0,
			r.missed === null
				? 'unknown: the job run log is empty'
				: `the job run log: cron slots with no run${missedBy(r.missed)}`
		)
	];
}

// End each duration at its own event. A release may include several green
// snapshots. Its members share one signing and one observation.
type Timing = { kind: 'verification' | 'signing' | 'observation' | 'live'; ms: number | null };
type Job = { kind: 'job'; run_id: string | null; checks: number | null };
// Count red attempts too. Expiry before dispatch used no verifier job.
// Read costs and completed members together so a new green cannot skew the ratio.
const TIMING = `WITH observed AS (
 SELECT m.intent,min(r.observed_at) AS at FROM delivery.release r
 CROSS JOIN LATERAL jsonb_to_recordset(r.members) AS m(intent uuid)
 WHERE r.observed IS NOT NULL AND r.observed_at<$2 GROUP BY m.intent
), events(kind,started,ended) AS (
 SELECT 'live',i.created_at,o.at FROM observed o JOIN intent i ON i.id=o.intent
 UNION ALL
 SELECT 'verification',c.admitted_at,j.finished_at FROM delivery.snapshot j
 CROSS JOIN LATERAL unnest(j.members) m(id) JOIN delivery.change c ON c.id=m.id
 WHERE j.state='green' AND m.id<>ALL(j.conflicts)
 UNION ALL
 SELECT 'signing',e.recorded_at,r.signed_at FROM delivery.release r
 JOIN delivery.stage_evidence e USING(snapshot) WHERE r.receipt IS NOT NULL
 UNION ALL
 SELECT 'observation',signed_at,observed_at FROM delivery.release WHERE observed IS NOT NULL
)
SELECT kind, CASE WHEN started<=ended THEN (extract(epoch FROM ended-started)*1000)::float8 END AS ms,
 NULL::text AS run_id,NULL::int AS checks
 FROM events WHERE ended>=$1 AND ended<$2
 UNION ALL
 SELECT 'job',NULL,run_id,CASE WHEN jsonb_typeof(readings)='array'
 THEN nullif(jsonb_array_length(readings),0) END AS checks
 FROM delivery.snapshot WHERE finished_at>=$1 AND finished_at<$2
 AND (state IN ('green','red') OR (state='expired' AND requested_at IS NOT NULL))`;

function cost(jobs: Job[], runs: RunTime[] | null, verified: number) {
	const ms = new Map(
		(runs ?? []).map((r) => [String(r.id), r.ended === null ? undefined : r.jobMs])
	);
	const ids = new Set(jobs.map((j) => j.run_id));
	const total = (field: (j: Job) => number | null | undefined) => {
		if (!verified || !jobs.length || ids.has(null) || ids.size !== jobs.length) return null;
		let sum = 0;
		for (const job of jobs) {
			const value = field(job);
			if (value == null || !Number.isFinite(value) || value < 0) return null;
			sum += value;
		}
		return round(sum / verified, 2);
	};
	return {
		ci_minutes: total((j) => (ms.get(j.run_id!) ?? NaN) / 60000),
		checks: total((j) => j.checks)
	};
}

export async function throughput(ctx: OpContext, w: Win, window: string[]) {
	const [r, times] = await Promise.all([
		usage(ctx, w, window),
		ctx.db.query<Timing | Job>(TIMING, window)
	]);
	const durations = (kind: Timing['kind']) =>
		spread(times.flatMap((t) => (t.kind === kind && t.ms !== null ? [t.ms] : [])));
	const verified = times.filter((t) => t.kind === 'verification').length;
	const ceilings = ceilingsOf(r, w);
	const nearest = ceilings
		.filter((c) => c.use !== null)
		.reduce<Ceiling | null>((a, c) => (!a || c.use! > a.use! ? c : a), null);
	return {
		idea_to_live: durations('live'),
		latency: {
			verification: durations('verification'),
			signing: durations('signing'),
			observation: durations('observation')
		},
		cost_per_verified: cost(
			times.filter((t) => t.kind === 'job'),
			r.runs,
			verified
		),
		runner_queue: queueOf(r.runs, w),
		ceilings,
		nearest: nearest?.name ?? null
	};
}

/** I-273: each sampled job's wait for a runner, in seconds: count, median and p80. */
function queueOf(runs: RunTime[] | null, w: Win) {
	const ms = (runs ?? [])
		.filter((x) => x.started >= w.start && x.started < w.end)
		.flatMap((x) => x.queued ?? [])
		.sort((a, b) => a - b);
	const s = (q: number) => (ms.length ? round(rank(ms, q)! / 1000, 1) : null);
	return {
		jobs: ms.length,
		median_seconds: s(0.5),
		p80_seconds: s(0.8),
		source: runs
			? "GitHub's jobs through the forge: created to started, for the newest completed runs"
			: 'unknown: no Forge timing'
	};
}
