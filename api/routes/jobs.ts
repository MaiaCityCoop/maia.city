// I-101: scheduled jobs. Neon's schedule trigger (neon.ts, built from the JOBS table, api/jobs.ts)
// calls them. Each runs only what is due, takes no input and returns counts only. I-466: on Neon a
// job starts only for the schedule itself (api/ops/schedule-door.ts); anyone else answers 401 with
// nothing done. I-308: and no oftener than its least interval: a call sooner answers 429. I-277:
// every run is logged. I-335: each path runs its op through the one door (api/ops/index.ts runJob)
// as the schedule's declared principal, which holds the jobs and nothing else. An unknown path, and
// anything but a POST, falls through to 404.
import { Hono } from 'hono';
import { JOBS } from '../jobs';
import { fromSchedule, runJob } from '../ops';

export const jobs = new Hono();

/**
 * I-457: a finished delivery job and the signing page ask live for its next step. The call carries no
 * order: live reads its own state and decides, at most every five seconds.
 */
const ANYONE = '/jobs/advance';

for (const path of Object.keys(JOBS))
	jobs.post(path.slice('/jobs'.length), async (c) => {
		if (path !== ANYONE && !(await fromSchedule(path, c.req.raw.headers)))
			return c.json({ error: 'schedule_only' }, 401);
		const ran = await runJob(path);
		return ran ? c.json(ran.result as never) : c.json({ error: 'too_soon' }, 429);
	});
