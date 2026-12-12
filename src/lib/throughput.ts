// I-274: the Dashboard's Throughput card, from harness.metrics: how much moves, where it waits, what
// a merge costs, and which hard ceiling is nearest. Plain TypeScript, so a gate reads it.

type Spread = { count: number; median_hours: number | null; p80_hours: number | null };
export type Ceiling = {
	name: string;
	used: number | null;
	limit: number;
	use: number | null;
	refused?: number;
	source: string;
};
export type Throughput = {
	delivery?: {
		admitted: number;
		verified: number;
		verified_per_hour: number | null;
		observed: number;
		releases: number;
		conflicts: number;
		failed: number;
		expired: number;
	} | null;
	flow: {
		merged_per_day: number;
		live_per_day: number;
		stages: Record<string, Spread>;
		workers: { peak: number; average: number };
	};
	cost_per_merge: {
		merges: number;
		gate_verdicts: number | null;
		ci_minutes: number | null;
		worker_minutes: number | null;
		fix_rounds: number | null;
	};
	ceilings: Ceiling[];
	nearest: string | null;
	/** I-302: quality beside speed, and which of it rose since the window before. */
	quality?: {
		revert_rate: number;
		red_mains: number;
		main_gate_failures: number;
		expired_claims: number;
		unmeasured_on_main: string[];
		rising: string[];
	};
	/** I-309: the throughput targets. */
	targets?: Target[];
};

/** I-309: one throughput target, measured; met is null when nothing measures it. */
export type Target = {
	name: string;
	value: number | null;
	rule: string;
	met: boolean | null;
	source: string;
};

export const TARGET_LABEL: Record<string, string> = {
	merged_per_day: 'merges a day',
	actions_at_once: 'Actions runs at once',
	runner_queue_seconds: 'runner queue s',
	ci_minutes_per_merge: 'CI min per merge',
	gate_verdicts_per_merge: 'verdicts per merge',
	fix_rounds_per_merge: 'fix rounds per merge',
	first_judge_green: 'first judge runs green',
	revert_rate: 'revert rate',
	unmeasured_on_main: 'gates unmeasured on main'
};

/** I-309: how many measured targets are met, and each one missed with its value and rule. */
export function targetsLine(targets: Target[]): string {
	const measured = targets.filter((t) => t.met !== null);
	const missed = measured.filter((t) => !t.met);
	const head = `Targets (I-309): ${measured.length - missed.length} of ${measured.length} measured met`;
	return missed.length
		? `${head}; missed: ${missed.map((t) => `${TARGET_LABEL[t.name] ?? t.name} ${t.value} (${t.rule})`).join(', ')}`
		: head;
}

export const QUALITY_LABEL: Record<string, string> = {
	revert_rate: 'reverts',
	red_mains: 'red mains',
	main_gate_failures: 'gate failures on main',
	expired_claims: 'expired claims',
	unmeasured_on_main: 'gates unmeasured on main'
};

/** I-302: the quality line that always stands beside merges per day; what rose is named. */
export function qualityLine(q: NonNullable<Throughput['quality']>): string {
	const parts = [
		`${Math.round(q.revert_rate * 1000) / 10}% reverts`,
		`${q.red_mains} red mains`,
		`${q.main_gate_failures} gate failures on main`,
		`${q.expired_claims} expired claims`,
		...(q.unmeasured_on_main.length
			? [`${q.unmeasured_on_main.length} gates unmeasured on main`]
			: [])
	];
	const up = q.rising.map((k) => QUALITY_LABEL[k] ?? k);
	return `Quality: ${parts.join(', ')}${up.length ? `; rising: ${up.join(', ')}` : ''}`;
}

export const CEILING_LABEL: Record<string, string> = {
	github_writes_per_minute: 'GitHub writes a minute',
	github_writes_per_hour: 'GitHub writes an hour',
	actions_at_once: 'Actions runs at once',
	neon_schedule_missed: 'Neon schedule runs missed'
};

export const STAGE_LABEL: Record<string, string> = {
	waiting: 'Waiting',
	define: 'Define',
	working: 'Working',
	pr_open: 'PR open',
	to_proposal: 'To proposal',
	to_signed: 'To signed',
	to_live: 'To live'
};

const or = (n: number | null, unit: string) => (n === null ? `? ${unit}` : `${n} ${unit}`);

/** The stage with the longest median: where work waits most. */
export function slowestStage(t: Throughput): [string, Spread] | null {
	return (
		Object.entries(t.flow.stages)
			.filter(([, s]) => s.median_hours !== null)
			.sort(([, a], [, b]) => b.median_hours! - a.median_hours!)[0] ?? null
	);
}

/** The card's lines, in reading order; the last names the nearest ceiling and its use. */
export function throughputLines(t: Throughput): string[] {
	const d = t.delivery;
	if (d)
		return [
			`${d.verified_per_hour ?? '—'} verified per hour`,
			`${d.admitted} admitted · ${d.verified} verified · ${d.observed} live`,
			`${d.releases} observed releases · ${d.conflicts} conflicts`,
			`${d.failed} failed batches · ${d.expired} expired leases`
		];
	const c = t.cost_per_merge;
	const slow = slowestStage(t);
	const near = t.ceilings.find((x) => x.name === t.nearest);
	return [
		`${t.flow.merged_per_day} merged and ${t.flow.live_per_day} live a day`,
		...(t.quality ? [qualityLine(t.quality)] : []),
		slow
			? `Slowest stage: ${STAGE_LABEL[slow[0]] ?? slow[0]}, median ${slow[1].median_hours} h`
			: 'No stage finished yet',
		`Workers at once: ${t.flow.workers.peak} at the peak, ${t.flow.workers.average} on average`,
		`Per merge: ${or(c.gate_verdicts, 'verdicts')}, ${or(c.ci_minutes, 'CI min')}, ${or(c.worker_minutes, 'worker min')}, ${or(c.fix_rounds, 'fix rounds')}`,
		...(t.targets ? [targetsLine(t.targets)] : []),
		near
			? `Nearest ceiling: ${CEILING_LABEL[near.name] ?? near.name}, ${near.used} of ${near.limit} (${Math.round(near.use! * 100)}%)`
			: 'No ceiling measured'
	];
}
