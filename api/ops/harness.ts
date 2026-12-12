// I-74: the harness measures itself. Four numbers over a time window, computed only from what the
// board already records: state records in the trace, the judge's verdicts and the claims.
// I-274: and throughput (api/ops/throughput.ts): every stage, cost per merge, every ceiling.
import * as z from 'zod';
import { defineOp } from './registry';
import { qualityOf, rates } from './quality';
import { firstJudgeGreen, targetsOf } from './targets';
import { DAY, hours, rank, ratio, throughput } from './throughput';

export const harnessOps = [
	defineOp({
		name: 'harness.metrics',
		kind: 'query',
		description:
			"Live delivery rates use recorded admissions, conflict-free verified revisions and observed release membership. How the harness itself performs in a window (default the last 7 days; from and to as ISO times): idea to live (hours from an intent's creation to its move to live: count, median, p80), revert rate (intents handed back after a red main or next, per merge), gate failure rate (failed verdicts per verdict, on PRs and on main) and expired claims (leases that ran out while still held on an intent with no PR, no open question and no unmet need: a worker that died, I-351). I-274: flow (merged and live per day; hours in each stage, waiting, define, working, pr_open, to_proposal, to_signed, to_live, count, median and p80; workers at once, peak and average), cost_per_merge (gate verdicts, CI minutes, worker minutes from claim to merge, fix rounds), ceilings (each hard limit, its busiest use in the window and where that comes from) and nearest (the ceiling closest to its limit). I-302: quality beside speed: merged_per_day, revert_rate, red_mains (main commits with a failed verdict), main_gate_failures, expired_claims, unmeasured_on_main (gates main must measure with no verdict on its last two judged commits), the same numbers for the window just before (before) and rising (each that rose since, and unmeasured_on_main when any): a rise is a signal, like a ceiling. I-309: targets (each of I-309's throughput targets: name, value, rule, met, null when nothing measures it, and source; first_judge_green is the share of PRs whose first judged commit passed every verdict). I-273: runner_queue (each sampled job's wait for a runner, created to started, from the jobs of the newest completed runs: jobs, median_seconds, p80_seconds, source; runner_queue_seconds is its p80). From the trace, verdicts, claims and the outbox; CI minutes and Actions at once from GitHub's run timing (null without a forge).",
		input: z.object({ from: z.iso.datetime().optional(), to: z.iso.datetime().optional() }),
		run: async (ctx, { from, to }) => {
			const end = to ? new Date(to) : new Date();
			const start = from ? new Date(from) : new Date(end.getTime() - 7 * DAY);
			const window = [start.toISOString(), end.toISOString()];
			const [live, r, more, first] = await Promise.all([
				ctx.db.query<{ ms: string }>(
					`SELECT (extract(epoch FROM t.at - i.created_at) * 1000)::bigint AS ms
					 FROM trace t JOIN ref r ON r.from_id = t.id AND r.rel = 'about'
					 JOIN intent i ON i.id = r.to_id
					 WHERE t.kind = 'state' AND t.title LIKE '% -> live' AND t.at >= $1 AND t.at < $2`,
					window
				),
				rates(ctx, window),
				throughput(ctx, { start: start.getTime(), end: end.getTime() }, window),
				firstJudgeGreen(ctx, window)
			]);
			const durations = live.map((x) => Number(x.ms)).sort((a, b) => a - b);
			const quality = await qualityOf(ctx, { start: start.getTime(), end: end.getTime() }, r);
			return {
				from: window[0],
				to: window[1],
				idea_to_live: {
					count: durations.length,
					median_hours: durations.length ? hours(rank(durations, 0.5)!) : null,
					p80_hours: durations.length ? hours(rank(durations, 0.8)!) : null
				},
				revert_rate: { merged: r.merged, reverted: r.reverted, rate: ratio(r.reverted, r.merged) },
				gate_failure_rate: {
					pr: { verdicts: r.pr, failed: r.pr_failed, rate: ratio(r.pr_failed, r.pr) },
					main: { verdicts: r.main, failed: r.main_failed, rate: ratio(r.main_failed, r.main) }
				},
				expired_claims: r.expired,
				...more,
				quality,
				targets: targetsOf({ ...more, quality, first })
			};
		}
	})
];
