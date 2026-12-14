// I-101: scheduled jobs. Neon's schedule trigger (neon.ts, built from the JOBS table, api/jobs.ts)
// calls them. Each runs only what is due, takes no input and returns counts only. I-308: Neon's
// schedule sends no secret, so a job is open to anyone, but no oftener than its least interval: a
// call sooner answers 429 with nothing done. I-277: every run is logged. I-335: each path runs its
// op through the one door (api/ops/index.ts runJob) as the schedule's declared principal, which
// holds the jobs and nothing else. An unknown path falls through to 404.
import { Hono } from 'hono';
import { JOBS } from '../jobs';
import { runJob } from '../ops';

export const jobs = new Hono();

for (const path of Object.keys(JOBS))
	jobs.on(['GET', 'POST'], path.slice('/jobs'.length), async (c) => {
		const ran = await runJob(path);
		return ran ? c.json(ran.result as never) : c.json({ error: 'too_soon' }, 429);
	});
