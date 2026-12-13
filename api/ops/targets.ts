import { compare, parseRule } from '../gates';
import type { Ceiling } from './throughput';

type Measured = {
	delivery: { verified_per_hour: number | null } | null;
	quality: { missing: string[] | null };
	runner_queue: { p80_seconds: number | null; source: string };
	ceilings: Ceiling[];
};

// Compare unrounded window rates. Observation is a separate measurement.
// Branch costs, revert rates and first-PR verdicts have no equivalent target.
export function targetsOf({ delivery, quality, runner_queue, ceilings }: Measured) {
	const actions = ceilings.find((c) => c.name === 'actions_at_once');
	const target = (name: string, rule: string, value: number | null, source: string) => {
		const { op, target: limit } = parseRule(rule);
		return { name, rule, value, source, met: value === null ? null : compare(value, op, limit) };
	};
	return [
		target(
			'verified_per_hour',
			'>= 60',
			delivery?.verified_per_hour ?? null,
			'Live verified revisions per hour'
		),
		target(
			'actions_at_once',
			'<= 20',
			actions?.used ?? null,
			actions?.source ?? 'Actions timing unavailable'
		),
		target('runner_queue_seconds', '< 30', runner_queue.p80_seconds, runner_queue.source),
		target(
			'missing',
			'== 0',
			quality.missing?.length ?? null,
			'Missing checks against the active Live policy'
		)
	];
}
