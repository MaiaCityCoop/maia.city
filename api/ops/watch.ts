// I-271: the pipeline watcher. Neon's schedule (/jobs/watch, every 10 minutes) reads live's own
// records into facts, computes every signal (api/watch.ts) and keeps each one's last value
// (watch_signal). A crossed threshold writes a trace record on the intents concerned (or a pipeline
// record, subject watch:<signal>) and fires the watcher: one cloud worker run, through the outbox
// under the task's budget, whose text carries the crossed signals and their evidence as data. Each
// signal fires at most once per WINDOW_MS; an agent is spent only on an anomaly.
import * as z from 'zod';
import { getFire } from '../cloud-worker';
import { needs } from '../stall';
import { signalsOf, WINDOW_MS, watcherText, type Signal, type WatchFacts } from '../watch';
import { send } from './forge-outbox';
import { lostClaims, rates } from './quality';
import { appendTrace } from './intents';
import { defineOp, type OpContext } from './registry';
import { factsOf, openPrs } from './stall-sweep';
import { DAY, ratio, throughput } from './throughput';

const HOUR = 3_600_000;
const iso = (ms: number) => new Date(ms).toISOString();
const span = (from: number, to: number) => [iso(from), iso(to)];

/** Live's records as the watch's facts, at this moment. */
async function readFacts(ctx: OpContext, now: number): Promise<WatchFacts> {
	const [prs, lost, week, outbox, t] = await Promise.all([
		openPrs(ctx),
		lostClaims(ctx, span(now - DAY, now)),
		rates(ctx, span(now - 7 * DAY, now)),
		ctx.db.query<{
			adapter: string;
			created_at: string;
			key: string;
			parked: boolean;
			error: string | null;
		}>(
			`SELECT adapter, created_at, key, parked_at IS NOT NULL AS parked, error
			 FROM forge_outbox WHERE sent_at IS NULL`
		),
		throughput(ctx, { start: now - HOUR, end: now }, span(now - HOUR, now))
	]);
	return {
		now,
		// The sweep's rule, without its hour of quiet after a wake: stalled is stalled.
		prs: prs.map((r) => {
			const f = factsOf({ ...r, woken_at: null }, now);
			return {
				intent: r.id,
				name: r.name,
				pr: r.pr_number,
				why: needs(f, now),
				pushed_at: Date.parse(f.pushedAt)
			};
		}),
		lost_claims: lost,
		outbox: outbox.map((o) => ({
			adapter: o.adapter,
			created_at: new Date(o.created_at).getTime(),
			key: o.key,
			parked: o.parked,
			error: o.error
		})),
		ceilings: t.ceilings,
		revert_rate: ratio(week.reverted, week.merged),
		gate_failure_rate: ratio(week.pr_failed, week.pr),
		main_gate_failure_rate: ratio(week.main_failed, week.main)
	};
}

/** Keeps every signal's last reading; answers when each one last fired. */
async function store(ctx: OpContext, signals: Signal[], now: number) {
	const rows = await ctx.db.query<{ name: string; fired_at: string | null }>(
		`INSERT INTO watch_signal (name, position, value, threshold, crossed, evidence, measured_at)
		 SELECT u.name, u.position, u.value, u.threshold, u.crossed, u.evidence, $7::timestamptz
		 FROM unnest($1::text[], $2::int[], $3::float8[], $4::float8[], $5::bool[], $6::text[])
		   AS u(name, position, value, threshold, crossed, evidence)
		 ON CONFLICT (name) DO UPDATE SET position = excluded.position, value = excluded.value,
		   threshold = excluded.threshold, crossed = excluded.crossed, evidence = excluded.evidence,
		   measured_at = excluded.measured_at
		 RETURNING name, fired_at`,
		[
			signals.map((s) => s.name),
			signals.map((_, i) => i),
			signals.map((s) => s.value),
			signals.map((s) => s.threshold),
			signals.map((s) => s.crossed),
			signals.map((s) => s.evidence),
			iso(now)
		]
	);
	return new Map(rows.map((r) => [r.name, r.fired_at ? new Date(r.fired_at).getTime() : null]));
}

/** One watch: every signal measured and kept; the ones newly due traced and the watcher fired once. */
export async function watch(ctx: OpContext, now = Date.now()) {
	const signals = signalsOf(await readFacts(ctx, now));
	const fired = await store(ctx, signals, now);
	const crossed = signals.filter((s) => s.crossed);
	// A held watcher still records health. Do not mark an alert fired when it cannot be sent.
	if (!getFire()) return { crossed: crossed.map((s) => s.name), fired: [] };
	const due = crossed.filter((s) => {
		const at = fired.get(s.name);
		return at == null || now - at >= WINDOW_MS;
	});
	for (const s of due)
		await appendTrace(ctx, {
			about: s.about,
			kind: 'measured',
			title: `Watch: ${s.name} is ${s.value}, above its threshold ${s.threshold}`,
			description: s.evidence.slice(0, 280),
			outcome: 'open',
			subject: `watch:${s.name}`,
			data: s
		});
	if (due.length) {
		await send(ctx, { kind: 'fire', intent: 'watch', text: watcherText(due) });
		await ctx.db.query('UPDATE watch_signal SET fired_at = $2 WHERE name = ANY($1::text[])', [
			due.map((s) => s.name),
			iso(now)
		]);
	}
	return { crossed: crossed.map((s) => s.name), fired: due.map((s) => s.name) };
}

export const watchOps = [
	defineOp({
		name: 'pipeline.health',
		kind: 'query',
		description: `I-271: the pipeline watcher's last reading of every signal live measures about its own pipeline (claims expired while held with no PR, question or unmet need, named in the evidence, stalled intent PRs by kind, outbox rows waiting per service, each ceiling's use, revert rate and gate failure rates on PRs and on main): name, value, threshold, crossed (value above threshold; null is unknown, never crossed), evidence, measured_at and fired_at (when a crossing last fired the watcher, at most once per window_hours). Neon's schedule (/jobs/watch) measures them every 10 minutes; empty before its first run.`,
		input: z.object({}),
		run: async (ctx) => ({
			window_hours: WINDOW_MS / HOUR,
			signals: (
				await ctx.db.query<{
					name: string;
					value: number | null;
					threshold: number;
					crossed: boolean;
					evidence: string;
					measured_at: string;
					fired_at: string | null;
				}>(
					`SELECT name, value, threshold, crossed, evidence, measured_at, fired_at
					 FROM watch_signal ORDER BY position, name`
				)
			).map((s) => ({
				...s,
				measured_at: new Date(s.measured_at).toISOString(),
				fired_at: s.fired_at ? new Date(s.fired_at).toISOString() : null
			}))
		})
	})
];
