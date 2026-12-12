// I-335: every scheduled job is an op, run through runOp by the schedule's declared system principal
// (api/ops/index.ts runJob), so authorization and the observed log line are the same door as
// everyone's. Each takes no input and answers counts only (I-101). The table is api/jobs.ts.
import * as z from 'zod';
import { run as runActors } from './actors';
import { keepTicks } from './actor-ticks';
import { refreshOpen } from './github-events';
import { defineOp, type OpContext } from './registry';
import { config } from '../config';
import { inspectGuards } from './live-guards';
import { watch } from './watch';

const job = (name: string, description: string, run: (ctx: OpContext) => Promise<unknown>) =>
	defineOp({ name, kind: 'mutation', description, input: z.object({}), run: (ctx) => run(ctx) });

export const jobOps = [
	job(
		'job.actors',
		"I-261: the actor engine's pass (due messages within a time budget, then the outbox sends what waits); I-267: then every ticking actor's next tick is kept.",
		async (ctx) => ({
			...(await runActors(ctx, { budgetMs: 30_000 })),
			ticks: await keepTicks(ctx)
		})
	),
	job(
		'job.pr_facts',
		'I-220: every open PR read again, in case a GitHub delivery was lost.',
		refreshOpen
	),
	job(
		'job.watch',
		'I-271: the pipeline watch: every signal measured, a crossed one traced and the watcher fired.',
		async (ctx) => {
			const [, result] = await Promise.all([
				config.github.acceptSnapshots ? inspectGuards(ctx) : null,
				refreshOpen(ctx).then(() => watch(ctx))
			]);
			return result;
		}
	)
];
