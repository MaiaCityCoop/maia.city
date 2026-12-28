// Every scheduled job, in one table. neon.ts builds its triggers from it (a job with a cron
// is scheduled), the job router mounts each path (api/routes/jobs.ts), job-runs.ts reads the crons
// for its log and the least intervals for its slot, and each job is an op only the schedule holds
// (api/ops/jobs.ts, api/access/capabilities/job.json). Pure data: neon.ts imports it.

export type Job = {
	/** The op the schedule runs (as SYSTEMS.schedule, through runOp). */
	op: string;
	/**
	 * The least seconds between two runs, about half the schedule's period: a job is public
	 * (Neon's schedule sends no secret) and reads third parties, so a call sooner does nothing.
	 */
	minInterval: number;
	/** Neon's schedule (UTC minute and hour); none: called by another pass, never scheduled. */
	cron?: string;
	/** The schedule on next instead: seldom, so its database sleeps between (Neon: 5 idle minutes). */
	cronNext?: string;
};

export const JOBS: Record<string, Job> = {
	// The actor engine's pass, then the outbox; then every ticking actor's next tick.
	'/jobs/actors': {
		op: 'job.actors',
		minInterval: 30,
		cron: '* * * * *',
		cronNext: '7 * * * *'
	}
};
