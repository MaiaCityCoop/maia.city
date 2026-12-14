// I-466: who may start a scheduled job. Neon removes every X-Neon-* header a caller sends and sets
// this one on its own trigger calls, so its presence is the proof; its value is no secret
// (neon.com/docs/compute/functions/triggers/overview). A proof that stops arriving must not stop the
// clock: mail, delivery and every tick hang on it. So the door is shut while the proof is known to
// arrive. Neon calls every minute and keeps it shut; nobody outside can open it.
import { getAdapters } from '../adapters';
import { config } from '../config';
import { log } from '../log';

export const FROM_NEON = 'x-neon-trigger-invocation-id';

/** The row of job_slot that says when Neon last proved a call; no job has this path. */
const PROVED = 'neon';
/** Five calls missed: from then on jobs run as they did before there was a proof, and it is logged. */
const SHUT_FOR_S = 300;

/** Whether this call may start the job. Off Neon no schedule calls and nothing proves anything. */
export async function fromSchedule(path: string, headers: Headers): Promise<boolean> {
	if (!config.onNeon) return true;
	const { db } = getAdapters();
	if (headers.get(FROM_NEON)) {
		await db.query(
			`INSERT INTO job_slot (path, at) VALUES ($1, now())
			 ON CONFLICT (path) DO UPDATE SET at = now()`,
			[PROVED]
		);
		return true;
	}
	const proved = await db.query(
		`SELECT 1 FROM job_slot WHERE path = $1 AND at > now() - make_interval(secs => $2)`,
		[PROVED, SHUT_FOR_S]
	);
	if (proved.length) return false;
	log('error', 'jobs.unproved', { path });
	return true;
}
