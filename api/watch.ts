// I-271: the pipeline watcher's pure core. Every signal live measures about its own pipeline is
// computed here, from facts read elsewhere (api/ops/watch.ts), against a threshold that is code
// beside it. A signal crosses when its value is above its threshold; an unknown value (null) never
// crosses and says unknown. No database, no clock: a gate computes each signal from fixtures.
import { ADAPTERS } from './actors';
import { QUIET_MS, WHY } from './stall';

/** A crossed signal is traced at most once in this window. */
export const WINDOW_MS = 6 * 3_600_000;
/** A PR becomes stale after two quiet intervals. */
export const STALE_MS = 2 * QUIET_MS;

/** Each signal's threshold: it crosses when its value is above this. */
export const THRESHOLDS = {
	/**
	 * Leases that ran out while held in the last day on an intent with no PR, question or unmet need:
	 * an abandoned session (I-351; 0 on 2026-12-10 05-10 UTC, after I-280).
	 */
	claims_expired: 6,
	/** Open intent PRs with unfinished work or requested changes, untouched for STALE_MS. */
	pr_unworked: 0,
	/** Open intent PRs that conflict on GitHub or in Live composition, untouched for STALE_MS. */
	conflict_untaken: 0,
	/** Open intent PRs with a failed check and no fix pushed for STALE_MS. */
	red_unfixed: 0,
	/** Minutes the oldest unsent outbox row of an adapter has waited (parked rows aside). */
	outbox_waiting: 30,
	/** I-402: writes a service refused and the outbox parked: each one needs a cause fixed. */
	outbox_parked: 0,
	/** Each hard ceiling's use in the last hour (harness.metrics' ceilings). */
	ceiling: 0.8,
	/** Scheduled runs in the last hour that failed or never ended. */
	runs_broken: 0,
	/** I-473: ticking actor kinds whose periodic work is more than TICK_LATE_MS overdue. */
	ticks_overdue: 0,
	snapshot: 0
} as const;
export const change = (now: number | null, before: number | null) =>
	now === null || before === null ? null : now - before;
/** I-447: what the clock did not do: slots without a run (count in a row), or one broken run. */
export type Gap = {
	path: string;
	kind: 'missed' | 'failed' | 'unfinished';
	from: number;
	count: number;
	cause: string;
	/** A release explains it: named, and no alarm. */
	expected?: true;
};
const minute = (at: number) => new Date(at).toISOString().slice(11, 16);
const moment = (at: number) => `${new Date(at).toISOString().slice(0, 10)} ${minute(at)}`;
/** "/jobs/actors 2026-12-14 10:05 to 10:07 UTC, 3 runs: S-9 was being installed". */
export const gapLine = (g: Gap) =>
	`${g.path} ${
		g.count > 1
			? `${moment(g.from)} to ${minute(g.from + (g.count - 1) * 60_000)} UTC, ${g.count} runs`
			: `${moment(g.from)} UTC`
	}: ${g.cause}`;

/** How many gaps a line names. */
const NAMED = 3;
/** The newest gaps, those nothing excuses first, and how many more there are. */
export function nameGaps(gaps: Gap[]) {
	const newest = [...gaps].sort(
		(a, b) => Number(!!a.expected) - Number(!!b.expected) || b.from - a.from
	);
	const named = newest.slice(0, NAMED).map(gapLine);
	if (gaps.length > NAMED) named.push(`and ${gaps.length - NAMED} more`);
	return named.join('; ');
}

/** Slots the clock may be behind before it counts as stopped, and how long a watch may be due. */
const CLOCK_BEHIND = 3;
const WATCH_DUE_MS = 25 * 60_000;
/**
 * I-447: whether the clock or the watcher on it has stopped. It is said when health is read, because
 * neither can report its own stop. Null where nothing was ever logged or measured: no clock runs there.
 */
export function stopped(f: {
	now: number;
	missed: number;
	/** Undefined: the run log cannot be read. */
	last_run: number | null | undefined;
	measured_at: number | null;
}): string | null {
	const at = (ms: number) => `${moment(ms)} UTC`;
	const overdue = f.measured_at !== null && f.now - f.measured_at > WATCH_DUE_MS;
	if (f.last_run === undefined)
		return `The run log cannot be read, so missed and failed runs are not seen.${
			overdue ? ` The watcher has measured nothing since ${at(f.measured_at!)}.` : ''
		}`;
	if (f.last_run === null) return null;
	if (f.missed >= CLOCK_BEHIND)
		return `The clock has not run since ${at(f.last_run)}. The readings are from before.`;
	if (f.measured_at === null) return 'The clock runs, but the watcher has never measured anything.';
	return overdue
		? `The clock runs, but the watcher has measured nothing since ${at(f.measured_at)}.`
		: null;
}

/** I-473: one ticking actor kind as the watch reads it (times in ms). */
export type Tick = {
	kind: string;
	every_s: number;
	/** When its last tick was handled without an error; null when none was. */
	last_ok: number | null;
	/** When its first tick ever was due; null when none was ever kept. */
	first: number | null;
	/** The newest error of a tick after the last good one; null when none failed since. */
	error: string | null;
};
/**
 * How late a tick's work may be before it counts as overdue: five failed attempts take about eight
 * minutes, and a pass may run behind. A kind's own interval (every_s) comes on top.
 */
export const TICK_LATE_MS = 30 * 60_000;
/**
 * I-473: since when a kind's work is due: every_s after its last good tick, else since its first
 * tick. A failed tick is handled (dead) and the next waits every_s, and a deploy brings a pending
 * tick forward, so neither the pending tick nor a dead one says how late the work is.
 * A kind with no tick at all is not late here: keepTicks runs on the clock, which runs_broken and
 * stopped watch.
 */
export const tickDue = (t: Tick) => (t.last_ok !== null ? t.last_ok + t.every_s * 1000 : t.first);
/** The kinds whose work is overdue at now, the longest overdue first. */
export function overdueTicks(ticks: Tick[], now: number) {
	return ticks
		.filter((t) => {
			const due = tickDue(t);
			return due !== null && now - due > TICK_LATE_MS;
		})
		.sort((a, b) => tickDue(a)! - tickDue(b)!);
}
/** "billing due since 2026-12-14 10:05 UTC, last error: refused" */
export const tickLine = (t: Tick) =>
	`${t.kind} due since ${moment(tickDue(t)!)} UTC${t.last_ok === null ? ', never handled' : ''}${
		t.error ? `, last error: ${t.error.slice(0, 120)}` : ''
	}`;

const watched = ['failed', 'conflicts', 'expired'] as const;
type Counts = Record<(typeof watched)[number], number | null>;

/** One open intent PR and why it needs attention (needs(), api/stall.ts), or null. */
export type PrState = {
	intent: string;
	name: string;
	pr: number;
	why: string | null;
	pushed_at: number;
};

/** What the watch reads, as plain values. */
export type WatchFacts = {
	now: number;
	prs: PrState[];
	/** The intents whose claim ran out in the last day with nothing pending (I-351). */
	lost_claims: { intent: string; name: string }[];
	/** Every unsent outbox row; a parked one (I-402) with its key and the service's error. */
	outbox: {
		adapter: string;
		created_at: number;
		key?: string;
		parked?: boolean;
		error?: string | null;
	}[];
	ceilings: { name: string; used: number | null; limit: number; use: number | null }[];
	/** What the clock did not do in the last hour; null when its log is empty or cannot be read. */
	runs?: Gap[] | null;
	/** I-473: every ticking actor kind; null when the inbox cannot be read. */
	ticks?: Tick[] | null;
	quality: Counts & { before: Counts; missing: string[] | null };
};

export type Signal = {
	name: string;
	value: number | null;
	threshold: number;
	crossed: boolean;
	/** The intents it is about; empty for a pipeline signal. */
	about: string[];
	evidence: string;
};

const signal = (
	name: string,
	value: number | null,
	threshold: number,
	evidence: string,
	about: string[] = []
): Signal => ({
	name,
	value,
	threshold,
	crossed: value !== null && value > threshold,
	about,
	evidence
});

/** Which PR signal a needs() reason belongs to. */
function prKind(why: string): 'pr_unworked' | 'conflict_untaken' | 'red_unfixed' {
	if (why === WHY.conflict || why === WHY.composition) return 'conflict_untaken';
	if (why === WHY.quiet || why === WHY.review) return 'pr_unworked';
	return 'red_unfixed';
}

const ago = (ms: number) => `${Math.round(ms / 360_000) / 10}h`;

function prSignals(f: WatchFacts): Signal[] {
	const stale = f.prs.filter((p) => p.why && f.now - p.pushed_at > STALE_MS);
	return (['pr_unworked', 'conflict_untaken', 'red_unfixed'] as const).map((k) => {
		const of = stale.filter((p) => prKind(p.why!) === k);
		const evidence = of.length
			? of
					.map((p) => `#${p.pr} (${p.name}): ${p.why}, no push for ${ago(f.now - p.pushed_at)}`)
					.join('; ')
			: 'none';
		return signal(
			k,
			of.length,
			THRESHOLDS[k],
			evidence,
			of.map((p) => p.intent)
		);
	});
}

function outboxSignals(f: WatchFacts): Signal[] {
	const parked = f.outbox.filter((o) => o.parked);
	const waiting = (Object.keys(ADAPTERS) as string[]).map((a) => {
		const rows = f.outbox.filter((o) => o.adapter === a && !o.parked);
		const oldest = rows.length ? Math.min(...rows.map((o) => o.created_at)) : null;
		const minutes = oldest === null ? 0 : Math.round((f.now - oldest) / 60_000);
		return signal(
			`outbox_waiting:${a}`,
			minutes,
			THRESHOLDS.outbox_waiting,
			`${rows.length} unsent, the oldest waiting ${minutes} min`
		);
	});
	return [
		...waiting,
		signal(
			'outbox_parked',
			parked.length,
			THRESHOLDS.outbox_parked,
			parked.length
				? parked.map((o) => `${o.adapter} ${o.key}: ${o.error ?? 'refused'}`).join('; ')
				: 'none'
		)
	];
}

function ticksSignal(f: WatchFacts): Signal {
	if (!f.ticks) return signal('ticks_overdue', null, THRESHOLDS.ticks_overdue, 'unknown');
	const late = overdueTicks(f.ticks, f.now);
	return signal(
		'ticks_overdue',
		late.length,
		THRESHOLDS.ticks_overdue,
		late.map(tickLine).join('; ') || 'none'
	);
}

export function signalsOf(f: WatchFacts): Signal[] {
	const q = f.quality;
	const missed = f.runs?.filter((g) => g.kind === 'missed') ?? [];
	const broken = f.runs?.filter((g) => g.kind !== 'missed');
	const alarming = (gaps: Gap[]) => gaps.filter((g) => !g.expected).length;
	return [
		signal(
			'claims_expired',
			f.lost_claims.length,
			THRESHOLDS.claims_expired,
			f.lost_claims.length
				? `${f.lost_claims.length} leases ran out in the last day with no PR, question or unmet need: ${f.lost_claims.map((c) => c.name).join(', ')}`
				: 'none',
			f.lost_claims.map((c) => c.intent)
		),
		...prSignals(f),
		...outboxSignals(f),
		...f.ceilings.map((c) => {
			const name = `ceiling:${c.name}`;
			if (c.name === 'neon_schedule_missed' && missed.length)
				return signal(name, alarming(missed) ? c.use : 0, THRESHOLDS.ceiling, nameGaps(missed));
			return signal(
				name,
				c.use,
				THRESHOLDS.ceiling,
				c.used === null ? 'unknown' : `used ${c.used} of ${c.limit} in the last hour`
			);
		}),
		signal(
			'runs_broken',
			broken ? alarming(broken) : null,
			THRESHOLDS.runs_broken,
			broken ? nameGaps(broken) || 'none' : 'unknown'
		),
		ticksSignal(f),

		...watched.map((k) => {
			const delta = change(q[k], q.before[k]);
			return signal(
				'snapshot_' + k,
				delta,
				THRESHOLDS.snapshot,
				delta === null ? 'unknown' : `${q[k]} in seven days, previously ${q.before[k]}`
			);
		}),
		signal(
			'snapshot_missing',
			q.missing?.length ?? null,
			THRESHOLDS.snapshot,
			q.missing === null ? 'unknown' : q.missing.join(', ') || 'none'
		)
	];
}
