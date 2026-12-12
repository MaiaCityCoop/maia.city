// I-274: throughput, stage 0 of I-273: time in every stage, workers at once, what a merge costs and
// every hard ceiling with its use. From live's own records first (trace, verdicts, outbox); GitHub's
// run timing only where live has none, read through the forge. Each block names its source.
import { config } from '../config';
import { UNSIGNED } from '../intent-lifecycle';
import { getForge, type Forge, type RunTime } from '../forge';
import { BUDGET } from './forge-outbox';
import { missedRuns } from './job-runs';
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
/** The trace records that mark where an intent is, in the order its stages run (MARK_SQL reads them). */
const MARKS = [
	'delegated',
	'claimed',
	'defined',
	'pr',
	'merged',
	'proposal',
	'signed',
	'live'
] as const;
type Mark = (typeof MARKS)[number];

/** Every mark of the intents that had one in the window, up to its end (stages start earlier). */
const MARK_SQL = `WITH m AS (
	SELECT x.intent, x.at, CASE
	  WHEN x.title LIKE 'Delegated to %' THEN 'delegated'
	  WHEN x.title LIKE 'Claimed by %' THEN 'claimed'
	  WHEN x.kind = 'state' AND x.title LIKE '% -> defined' THEN 'defined'
	  WHEN x.title LIKE 'PR #% linked by its title' OR x.title LIKE 'Delegation cleared: PR #% opened' THEN 'pr'
	  WHEN x.kind = 'state' AND x.title LIKE '% -> merged' THEN 'merged'
	  WHEN x.kind = 'state' AND x.title LIKE '% -> proposal' THEN 'proposal'
	  WHEN x.kind = 'state' AND x.title LIKE '% -> shipping' THEN 'signed'
	  WHEN x.kind = 'state' AND x.title LIKE '% -> live' THEN 'live' END AS mark
	FROM (SELECT r.to_id AS intent, t.title, t.kind, t.at
	      FROM trace t JOIN ref r ON r.from_id = t.id AND r.rel = 'about'
	      JOIN intent i ON i.id = r.to_id
	      WHERE t.at < $2) x)
 SELECT intent, mark, at FROM m
 WHERE mark IS NOT NULL AND intent IN (SELECT intent FROM m WHERE mark IS NOT NULL AND at >= $1)`;

/** Each stage: from one mark to the next one of the same intent (the latest start before its end). */
export const STAGES = {
	waiting: ['delegated', 'claimed'],
	define: ['claimed', 'defined'],
	working: ['defined', 'pr'],
	pr_open: ['pr', 'merged'],
	// The unsigned stretch of the lifecycle: from merged to proposal.
	to_proposal: UNSIGNED,
	to_signed: ['proposal', 'signed'],
	to_live: ['signed', 'live']
} as const satisfies Record<string, readonly [Mark, Mark]>;

type Event = { intent: string; mark: Mark; at: number };

/** Count, median and p80 hours of a list of durations. */
function spread(ms: number[]) {
	const sorted = [...ms].sort((a, b) => a - b);
	return {
		count: sorted.length,
		median_hours: sorted.length ? hours(rank(sorted, 0.5)!) : null,
		p80_hours: sorted.length ? hours(rank(sorted, 0.8)!) : null
	};
}

/** Per intent, the marks in time order. */
function byIntent(events: Event[]) {
	const out = new Map<string, Event[]>();
	for (const e of events) out.set(e.intent, [...(out.get(e.intent) ?? []), e]);
	for (const list of out.values()) list.sort((a, b) => a.at - b.at);
	return out;
}

/** The durations of a stage whose end falls in the window. */
function stageTimes(intents: Map<string, Event[]>, [from, to]: readonly [Mark, Mark], w: Win) {
	const out: number[] = [];
	for (const list of intents.values())
		list.forEach((e, i) => {
			if (e.mark !== to || e.at < w.start || e.at >= w.end) return;
			const start = list.slice(0, i).findLast((s) => s.mark === from);
			if (start) out.push(e.at - start.at);
		});
	return out;
}

/** Work spans: from the first claim after the previous merge to the merge (or the window's end). */
function workSpans(intents: Map<string, Event[]>, w: Win) {
	const spans: { start: number; end: number; merged: boolean }[] = [];
	for (const list of intents.values()) {
		let start: number | null = null;
		for (const e of list) {
			if (e.mark === 'claimed' && start === null) start = e.at;
			if (e.mark === 'merged' && start !== null) {
				spans.push({ start, end: e.at, merged: true });
				start = null;
			}
		}
		if (start !== null) spans.push({ start, end: w.end, merged: false });
	}
	return spans;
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
async function runTimes(since: number): Promise<RunTime[] | null> {
	const forge = getForge();
	if (!forge?.runTimes) return null;
	const key = Math.floor(since / RUNS_TTL);
	const cache = runCache.get(forge) ?? new Map();
	runCache.set(forge, cache);
	const hit = cache.get(key);
	if (hit && Date.now() - hit.at < RUNS_TTL) return hit.runs;
	const runs = await forge.runTimes(since);
	cache.set(key, { at: Date.now(), runs });
	return runs;
}

/** What throughput reads: the marks, PR verdicts, fix rounds, the outbox and GitHub's run timing. */
async function read(ctx: OpContext, w: Win, window: string[]) {
	const [events, verdicts, fixes, outbox, runs, missed] = await Promise.all([
		ctx.db.query<{ intent: string; mark: Mark; at: string }>(MARK_SQL, window),
		ctx.db.query<{ n: number }>(
			`SELECT count(*)::int AS n FROM verdict WHERE pr_number IS NOT NULL AND at >= $1 AND at < $2`,
			window
		),
		ctx.db.query<{ n: number }>(
			`SELECT count(*)::int AS n FROM trace WHERE title LIKE 'Fix round%' AND at >= $1 AND at < $2`,
			window
		),
		ctx.db.query<{
			adapter: string;
			sent_at: string | null;
			attempts: number;
			task: string | null;
		}>(
			`SELECT adapter, sent_at, attempts, task FROM (
			    SELECT adapter, coalesce(sent_at, CASE WHEN task IS NOT NULL THEN parked_at END) AS sent_at,
			           attempts, task, created_at FROM forge_outbox
			 ) charges
			 WHERE (sent_at >= $1 AND sent_at < $2) OR (attempts > 0 AND created_at >= $1 AND created_at < $2)`,
			window
		),
		runTimes(w.start),
		missedRuns(ctx, w)
	]);
	return {
		events: events.map((e) => ({ ...e, at: new Date(e.at).getTime() })),
		verdicts: verdicts[0]!.n,
		fixes: fixes[0]!.n,
		outbox,
		runs,
		missed
	};
}
type Read = Awaited<ReturnType<typeof read>>;

/** Merged and live per day, hours in each stage, workers at once. */
function flowOf(r: Read, w: Win) {
	const intents = byIntent(r.events);
	const count = (m: Mark) =>
		r.events.filter((e) => e.mark === m && e.at >= w.start && e.at < w.end).length;
	const days = (w.end - w.start) / DAY;
	const spans = workSpans(intents, w);
	const busy = spans.reduce(
		(n, s) => n + Math.max(0, Math.min(s.end, w.end) - Math.max(s.start, w.start)),
		0
	);
	return {
		merged: count('merged'),
		live: count('live'),
		merged_per_day: round(count('merged') / days, 2),
		live_per_day: round(count('live') / days, 2),
		stages: Object.fromEntries(
			Object.entries(STAGES).map(([k, pair]) => [k, spread(stageTimes(intents, pair, w))])
		) as Record<keyof typeof STAGES, ReturnType<typeof spread>>,
		workers: { peak: peak(spans, w), average: round(busy / (w.end - w.start), 2) },
		spans,
		source:
			'the trace: delegated, claimed, state moves and PR links; a worker is busy from its claim to the merge'
	};
}

/** Gate verdicts, CI minutes, worker minutes and fix rounds per merge. */
function costOf(r: Read, w: Win, merged: number, spans: ReturnType<typeof workSpans>) {
	const per = (n: number, places = 1) => (merged ? round(n / merged, places) : null);
	const ci = r.runs?.filter((x) => x.started >= w.start && x.started < w.end) ?? null;
	const ciMs = ci?.reduce((n, x) => n + (x.ended === null ? 0 : x.ended - x.started), 0) ?? 0;
	const done = spans.filter((s) => s.merged && s.end >= w.start && s.end < w.end);
	const github = "GitHub's run timing through the forge";
	return {
		merges: merged,
		gate_verdicts: per(r.verdicts),
		ci_minutes: ci ? per(ciMs / 60_000) : null,
		worker_minutes: done.length
			? round(done.reduce((n, s) => n + s.end - s.start, 0) / done.length / 60_000, 1)
			: null,
		fix_rounds: per(r.fixes, 2),
		source: `verdicts and 'Fix round' records on live; worker minutes from claim to merge; CI minutes from ${ci ? github : 'nowhere (no forge here)'}`
	};
}

const missedBy = (by: Record<string, number>) =>
	Object.keys(by).length
		? ` (${Object.entries(by)
				.map(([p, n]) => `${p} ${n}`)
				.join(', ')})`
		: '';

const OUTBOX = 'the outbox (includes unconfirmed reserved starts)';

/** I-287: the busiest worker task's fires in an hour; one sent before tasks were named went to the first. */
function busiestTask(r: Read) {
	const { tasks } = config.cloudWorker;
	const times = (id: string) =>
		r.outbox
			.filter((o) => o.adapter === 'claudeTasks' && o.sent_at && (o.task ?? tasks[0].id) === id)
			.map((o) => new Date(o.sent_at!).getTime())
			.sort((a, b) => a - b);
	return Math.max(...tasks.map((t) => busiest(times(t.id), 3_600_000)));
}

/** Every hard ceiling with its busiest use in the window. */
function ceilingsOf(r: Read, w: Win): Ceiling[] {
	const sent = (adapter: string) =>
		r.outbox
			.filter((o) => o.adapter === adapter && o.sent_at)
			.map((o) => new Date(o.sent_at!).getTime())
			.sort((a, b) => a - b);
	const refused = (adapter: string) =>
		r.outbox.filter((o) => o.adapter === adapter && o.attempts > 0).length;
	const fires = busiest(sent('claudeTasks'), 3_600_000);
	const cw = config.cloudWorker;
	const perTask = busiestTask(r);
	const github = sent('github');
	const now = Date.now();
	const actions = r.runs
		? peak(
				r.runs.map((x) => ({ start: x.started, end: x.ended ?? now })),
				w
			)
		: null;
	return [
		ceiling(
			'worker_fires_per_hour',
			fires,
			cw.firesPerHour,
			`${OUTBOX}: starts charged in the busiest hour`,
			refused('claudeTasks')
		),
		ceiling(
			'claude_task_per_hour',
			perTask,
			cw.taskPerHour,
			`${OUTBOX}: the busiest task's fires against Claude's limit per task`
		),
		ceiling(
			'claude_account_per_hour',
			fires,
			cw.accountPerHour,
			`${OUTBOX}: our fires only; the account's other runs are not seen`
		),
		ceiling(
			'github_writes_per_minute',
			busiest(github, 60_000),
			BUDGET.perMinute,
			`${OUTBOX}: writes sent in the busiest minute; refused counts those GitHub paused`,
			refused('github')
		),
		ceiling(
			'github_writes_per_hour',
			busiest(github, 3_600_000),
			BUDGET.perHour,
			`${OUTBOX}: writes sent in the busiest hour`,
			refused('github')
		),
		ceiling(
			'actions_at_once',
			actions,
			config.github.actionsAtOnce,
			actions === null
				? 'unknown: no forge here'
				: "GitHub's run timing through the forge: workflow runs at once (each is at least one job)"
		),
		ceiling(
			'neon_schedule_missed',
			r.missed?.total ?? null,
			0,
			r.missed === null
				? 'unknown: the job run log is empty'
				: `the job run log: cron slots with no run${missedBy(r.missed.by_path)}`
		)
	];
}

/** I-274: flow, cost per merge, and every ceiling with the nearest named. */
export async function throughput(ctx: OpContext, w: Win, window: string[]) {
	const r = await read(ctx, w, window);
	const { spans, ...flow } = flowOf(r, w);
	const ceilings = ceilingsOf(r, w);
	const nearest = ceilings
		.filter((c) => c.use !== null)
		.reduce<Ceiling | null>((a, c) => (!a || c.use! > a.use! ? c : a), null);
	return {
		flow,
		cost_per_merge: costOf(r, w, flow.merged, spans),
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
			: 'unknown: no forge here'
	};
}
