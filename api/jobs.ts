// I-335: every scheduled job, in one table. neon.ts builds its triggers from it (a job with a cron
// is scheduled), the job router mounts each path (api/routes/jobs.ts), job-runs.ts reads the crons
// for its log and the least intervals for its slot, and each job is an op only the schedule holds
// (api/ops/jobs.ts, api/access/capabilities/job.json). Pure data: neon.ts imports it.

export type Job = {
	/** The op the schedule runs (as SYSTEMS.schedule, through runOp). */
	op: string;
	/**
	 * I-308: the least seconds between two runs, about half the schedule's period: a job is public
	 * (Neon's schedule sends no secret) and reads third parties, so a call sooner does nothing.
	 */
	minInterval: number;
	/** Neon's schedule (UTC minute and hour); none: called by another pass, never scheduled. */
	cron?: string;
	companion?: string;
};

export const JOBS: Record<string, Job> = {
	// I-261, I-267: the actor engine's pass, then the outbox; then every ticking actor's next tick.
	'/jobs/actors': {
		op: 'job.actors',
		companion: '/jobs/watch',
		minInterval: 30,
		cron: '* * * * *'
	},
	// I-457: a delivery job ended, so the next step may start now and not at the next full minute.
	'/jobs/advance': { op: 'job.advance', minInterval: 5 },
	// I-220: every open PR's state read again; job.watch refreshes before sampling.
	'/jobs/pr-facts': { op: 'job.pr_facts', minInterval: 300 },
	// I-271: the actors pass and manual calls share this ten-minute watch slot.
	'/jobs/watch': { op: 'job.watch', minInterval: 600 }
};
