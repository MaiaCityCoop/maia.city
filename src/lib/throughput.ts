import { plural } from './format';

type Target = { name: string; value: number | null; met: boolean | null; rule: string };
type Ceiling = { name: string; used: number | null; limit: number; use: number | null };
export type Throughput = {
	to: string;
	delivery: {
		admitted: number;
		verified: number;
		observed: number;
		releases: number;
		verified_per_hour: number | null;
		observed_per_hour: number | null;
	} | null;
	quality: {
		failed: number | null;
		conflicts: number | null;
		expired: number | null;
		expired_claims: number;
		missing: string[] | null;
		rising: string[];
	};
	latency: Record<'verification' | 'signing' | 'observation', { median_hours: number | null }>;
	runner_queue: { p80_seconds: number | null };
	cost_per_verified: { ci_minutes: number | null; checks: number | null };
	ceilings: Ceiling[];
	nearest: string | null;
	targets: Target[];
};

const labels: Record<string, string> = {
	verified_per_hour: 'verified per hour',
	actions_at_once: 'Actions runs at once',
	runner_queue_seconds: 'runner wait p80 (s)',
	missing: 'missing checks',
	failed: 'failed batches',
	conflicts: 'conflicts',
	expired: 'expired leases',
	expired_claims: 'expired claims',
	github_writes_per_minute: 'GitHub writes a minute',
	github_writes_per_hour: 'GitHub writes an hour',
	neon_schedule_missed: 'Neon schedule runs missed'
};

// Keep a rate just below the hourly goal visibly below it.
const rate = (n: number | null) =>
	n === null ? '—' : n > 0 && n < 0.01 ? '<0.01' : Math.floor(n * 100) / 100;

export function targetsLine(targets: Target[]) {
	const measured = targets.filter((t) => t.met !== null);
	if (!measured.length) return 'No targets measured';
	const missed = measured.filter((t) => !t.met);
	return [
		`${measured.length - missed.length} of ${measured.length} measured targets met`,
		...missed.map(
			(t) =>
				`${labels[t.name]} ${t.name === 'verified_per_hour' ? rate(t.value) : t.value} (${t.rule})`
		)
	].join(' · ');
}

function qualityLine(q: Throughput['quality']) {
	const rising = q.rising.filter((k) => k !== 'missing').map((k) => labels[k] ?? k);
	return [
		q.failed === null ? null : plural(q.failed, 'failed batch', 'failed batches'),
		q.conflicts === null ? null : plural(q.conflicts, 'conflict'),
		q.expired === null ? null : plural(q.expired, 'expired lease'),
		plural(q.expired_claims, 'expired claim'),
		q.missing === null ? 'coverage unknown' : plural(q.missing.length, 'missing check'),
		rising.length ? 'Up from previous window — ' + rising.join(', ') : null
	]
		.filter(Boolean)
		.join(' · ');
}

export function throughputLines(t: Throughput): string[] {
	const { delivery: d, cost_per_verified: cost } = t;
	const medians = Object.entries(t.latency).flatMap(([stage, { median_hours: h }]) =>
		h === null ? [] : [stage + ' ' + (h === 0 ? '<0.1' : h) + ' h']
	);
	const near = t.ceilings.find((x) => x.name === t.nearest);
	return [
		d
			? `${rate(d.verified_per_hour)} verified per hour · ${rate(d.observed_per_hour)} observed live per hour`
			: 'Live delivery unavailable',
		qualityLine(t.quality),
		...(d
			? [
					`${d.admitted} admitted · ${d.verified} verified · ${d.observed} live across ${plural(d.releases, 'release')}`,
					...(medians.length ? ['Median times · ' + medians.join(' · ')] : []),
					`${cost.checks ?? '—'} checks and ${cost.ci_minutes ?? '—'} CI minutes per verified revision`
				]
			: []),
		t.runner_queue.p80_seconds === null
			? 'Runner wait unavailable'
			: `Runner wait p80 · ${t.runner_queue.p80_seconds} s`,
		targetsLine(t.targets),
		near && near.use !== null
			? `Nearest limit · ${labels[near.name] ?? near.name} · ${near.used} of ${near.limit} (${Math.round(near.use * 100)}%)`
			: 'No ceiling measured'
	];
}
