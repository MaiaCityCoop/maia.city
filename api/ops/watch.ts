// Pipeline health is advisory. Record crossings with the affected intents in one transaction.
import * as z from 'zod';
import { needs } from '../stall';
import { signalsOf, stopped, WINDOW_MS, type Signal, type WatchFacts } from '../watch';
import { transaction } from './tx';
import { lostClaims, qualityOf } from './quality';
import { appendTrace } from './trace';
import { defineOp, type OpContext } from './registry';
import { log } from '../log';
import { tickFacts } from './actor-ticks';
import { lastRun, runGaps } from './job-runs';
import { factsOf, openPrs } from './stall-sweep';
import { DAY, ceilingUsage } from './throughput';

const HOUR = 3_600_000;
const iso = (ms: number) => new Date(ms).toISOString();
const span = (from: number, to: number) => [iso(from), iso(to)];

/** Live's records as the watch's facts, at this moment. */
async function readFacts(ctx: OpContext, now: number): Promise<WatchFacts> {
	const hour = { start: now - HOUR, end: now };
	const [prs, lost, quality, outbox, ceilings, runs, ticks] = await Promise.all([
		openPrs(ctx),
		lostClaims(ctx, span(now - DAY, now)),
		qualityOf(ctx, span(now - 7 * DAY, now), span(now - 14 * DAY, now - 7 * DAY)),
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
		ceilingUsage(ctx, hour, span(now - HOUR, now)),
		runGaps(ctx, hour, now),
		tickFacts(ctx).catch((error: unknown) => {
			log('warn', 'watch.ticks_unreadable', { error });
			return null;
		})
	]);
	return {
		now,
		prs: prs.map((r) => {
			const f = factsOf(r, now);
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
		ceilings,
		runs,
		ticks,
		quality
	};
}

/** Keeps every signal's last reading; answers when each one was last recorded. */
async function store(ctx: OpContext, signals: Signal[], now: number) {
	const rows = await ctx.db.query<{ name: string; recorded_at: string | null }>(
		`INSERT INTO watch_signal (name, position, value, threshold, crossed, evidence, measured_at)
		 SELECT u.name, u.position, u.value, u.threshold, u.crossed, u.evidence, $7::timestamptz
		 FROM unnest($1::text[], $2::int[], $3::float8[], $4::float8[], $5::bool[], $6::text[])
		   AS u(name, position, value, threshold, crossed, evidence)
		 ON CONFLICT (name) DO UPDATE SET position = excluded.position, value = excluded.value,
		   threshold = excluded.threshold, crossed = excluded.crossed, evidence = excluded.evidence,
		   measured_at = excluded.measured_at
		 RETURNING name, fired_at AS recorded_at`,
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
	return new Map(
		rows.map((r) => [r.name, r.recorded_at ? new Date(r.recorded_at).getTime() : null])
	);
}

export async function watch(ctx: OpContext, now = Date.now()) {
	const signals = signalsOf(await readFacts(ctx, now));
	return transaction(ctx, async (ctx) => {
		const previous = await store(ctx, signals, now);
		const crossed = signals.filter((s) => s.crossed);
		const due = crossed.filter((s) => {
			const at = previous.get(s.name);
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
			await ctx.db.query('UPDATE watch_signal SET fired_at = $2 WHERE name = ANY($1::text[])', [
				due.map((s) => s.name),
				iso(now)
			]);
		}
		return { crossed: crossed.map((s) => s.name), recorded: due.map((s) => s.name) };
	});
}

/**
 * I-473: whether the clock or the watcher on it has stopped, read outside the clock: by
 * pipeline.health and by /health, which a person's board and any outside monitor read. A store
 * that cannot be read says so; it never reads as running.
 */
export async function clockStopped(ctx: Pick<OpContext, 'db'>, now = Date.now()) {
	const measuredAt = async () => {
		try {
			const [r] = await ctx.db.query<{ at: string | null }>(
				'SELECT max(measured_at) AS at FROM watch_signal'
			);
			return r?.at ? new Date(r.at).getTime() : null;
		} catch (error) {
			log('warn', 'watch.unread', { error });
			return undefined;
		}
	};
	const [last, measured] = await Promise.all([lastRun(ctx, now), measuredAt()]);
	if (measured === undefined)
		return "The watcher's readings cannot be read, so a stopped clock is not seen.";
	return stopped({ now, missed: last.missed, last_run: last.at, measured_at: measured });
}

export const watchOps = [
	defineOp({
		name: 'pipeline.health',
		kind: 'query',
		description:
			'Latest advisory readings, thresholds and evidence. recorded_at is the last time the crossing was traced, at most once per window_hours. stopped says since when the clock or the watcher itself has not run, or null: the readings are then old. No sessions are started.',
		input: z.object({}),
		run: async (ctx) => {
			const now = Date.now();
			const [rows, halt] = await Promise.all([
				ctx.db.query<{
					name: string;
					value: number | null;
					threshold: number;
					crossed: boolean;
					evidence: string;
					measured_at: string;
					recorded_at: string | null;
				}>(
					`SELECT name, value, threshold, crossed, evidence, measured_at, fired_at AS recorded_at
					 FROM watch_signal WHERE measured_at = (SELECT max(measured_at) FROM watch_signal)
 ORDER BY position, name`
				),
				clockStopped(ctx, now)
			]);
			const signals = rows.map((s) => ({
				...s,
				measured_at: new Date(s.measured_at).toISOString(),
				recorded_at: s.recorded_at ? new Date(s.recorded_at).toISOString() : null
			}));
			return {
				window_hours: WINDOW_MS / HOUR,
				stopped: halt,
				signals
			};
		}
	})
];
