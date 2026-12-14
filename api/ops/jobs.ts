// I-335: every scheduled job is an op, run through runOp by the schedule's declared system principal
// (api/ops/index.ts runJob), so authorization and the observed log line are the same door as
// everyone's. Each takes no input and answers counts only (I-101). The table is api/jobs.ts.
import * as z from 'zod';
import { run as runActors } from './actors';
import { wake } from './advance';
import { keepTicks } from './actor-ticks';
import { refreshOpen } from './github-events';
import { defineOp, type OpContext } from './registry';
import { config } from '../config';
import { inspectGuards } from './live-guards';
import { driveAll } from './self-drive';
import { carryOut } from './starts';
import { watch } from './watch';

const job = (name: string, description: string, run: (ctx: OpContext) => Promise<unknown>) =>
	defineOp({ name, kind: 'mutation', description, input: z.object({}), run: (ctx) => run(ctx) });

export const jobOps = [
	job(
		'job.actors',
		"I-261: the actor engine's pass (due messages within a time budget, then the outbox sends what waits); I-267: then every ticking actor's next tick is kept.",
		async (ctx) => ({
			...(await runActors(ctx, { budgetMs: 30_000 })),
			ticks: await keepTicks(ctx),
			// I-462: every finished intent takes its next step, the review of a delegated one included.
			drive: await driveAll(ctx),
			// I-459: decisions that waited for room. It starts nothing nobody decided.
			starts: (await carryOut(ctx)).started
		})
	),
	job(
		'job.advance',
		'I-457: what the delivery state asks for is started now; the minute clock stays the fallback. I-462: a verification that just ended red goes back to its builder first.',
		async (ctx) => {
			await driveAll(ctx);
			return wake(ctx);
		}
	),
	job(
		'job.pr_facts',
		'I-220: every open PR read again, in case a GitHub delivery was lost.',
		refreshOpen
	),
	job(
		'job.watch',
		'I-271: Record pipeline signals and trace threshold crossings for manual review.',
		async (ctx) => {
			const [, result] = await Promise.all([
				config.github.acceptSnapshots ? inspectGuards(ctx) : null,
				refreshOpen(ctx).then(() => watch(ctx))
			]);
			return result;
		}
	)
];
