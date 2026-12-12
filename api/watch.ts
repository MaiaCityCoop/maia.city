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
	/** Open intent PRs that conflict with main, untouched for STALE_MS. */
	conflict_untaken: 0,
	/** Open intent PRs with a failed check and no fix pushed for STALE_MS. */
	red_unfixed: 0,
	/** Minutes the oldest unsent outbox row of an adapter has waited (parked rows aside). */
	outbox_waiting: 30,
	/** I-402: writes a service refused and the outbox parked: each one needs a cause fixed. */
	outbox_parked: 0,
	/** Each hard ceiling's use in the last hour (harness.metrics' ceilings). */
	ceiling: 0.8,
	/** Intents handed back after a red main or next, per merge, in 7 days (3.4% on 2026-12-10). */
	revert_rate: 0.1,
	/** Failed gate verdicts per verdict on PRs, in 7 days (0.8% on 2026-12-10). */
	gate_failure_rate: 0.05,
	/** Failed gate verdicts per verdict on main, in 7 days: a red main (2 of 8,422 on 2026-12-10). */
	main_gate_failure_rate: 0.001
} as const;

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
	revert_rate: number | null;
	gate_failure_rate: number | null;
	main_gate_failure_rate: number | null;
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
	if (why === WHY.conflict) return 'conflict_untaken';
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

/**
 * Every signal, in a fixed order: claims, PRs, the outbox, each ceiling, then the rates. Safety
 * (reverts, red gates on PRs and main, expired claims) is watched like the ceilings: speed never
 * trades against it.
 */
export function signalsOf(f: WatchFacts): Signal[] {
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
		...f.ceilings.map((c) =>
			signal(
				`ceiling:${c.name}`,
				c.use,
				THRESHOLDS.ceiling,
				c.used === null ? 'unknown' : `used ${c.used} of ${c.limit} in the last hour`
			)
		),
		signal(
			'revert_rate',
			f.revert_rate,
			THRESHOLDS.revert_rate,
			'intents handed back after a red main or next, per merge, in 7 days'
		),
		signal(
			'gate_failure_rate',
			f.gate_failure_rate,
			THRESHOLDS.gate_failure_rate,
			'failed gate verdicts per verdict on PRs, in 7 days'
		),
		signal(
			'main_gate_failure_rate',
			f.main_gate_failure_rate,
			THRESHOLDS.main_gate_failure_rate,
			'failed gate verdicts per verdict on main, in 7 days: speed never trades against safety'
		)
	];
}
