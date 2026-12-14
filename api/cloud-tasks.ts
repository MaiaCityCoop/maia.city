// I-459: the scheduled Claude tasks live starts cloud workers with; each start is its own session. One POST per ask,
// never repeated here: the run API has no idempotency key, so a second ask could be a second session.
import { CAPACITY } from './capacity';
import { credential, egress, type SecretName } from './services';

const RUN_API = 'https://api.anthropic.com/v1/claude_code/routines';
/** One row per scheduled task. Another row is more room: each takes its own starts an hour. */
const TASKS = [
	{ place: '1', id: 'trig_01CDpCSTw3HzbKjYNHE81kqi', credential: 'cloudWorkerFire' },
	{ place: '2', id: 'trig_015gg5CxjJ1bETdQSabGSHnx', credential: 'cloudWorkerFire2' },
	{ place: '3', id: 'trig_01FJT3NQJdgoWa7wzLbD7tTj', credential: 'cloudWorkerFire3' }
] as const satisfies { place: string; id: string; credential: SecretName }[];

/** The tasks this environment holds a token for, and what the service lets each start an hour. */
export const readyPlaces = () =>
	TASKS.filter((t) => credential(t.credential)).map(({ place }) => ({
		place: place as string,
		perHour: CAPACITY.agents.startsPerTaskHour
	}));

/** started, refused with the status it said, or unknown: it may have started. */
export type Asked =
	| { outcome: 'started' }
	| { outcome: 'unknown' }
	| { outcome: 'refused'; status: number };

/** Answers that say the service did not take the request. Any other failure leaves it open. */
const REFUSED = [400, 401, 403, 404, 410, 422, 429];

export async function askForWorker(place: string, text: string): Promise<Asked> {
	const task = TASKS.find((t) => t.place === place);
	const token = task && credential(task.credential);
	if (!token) return { outcome: 'refused', status: 401 };
	try {
		const res = await egress('claudeTasks', `${RUN_API}/${task.id}/fire`, {
			method: 'POST',
			headers: {
				authorization: `Bearer ${token}`,
				'anthropic-version': '2023-06-01',
				'anthropic-beta': 'experimental-cc-routine-2026-04-01',
				'content-type': 'application/json'
			},
			body: JSON.stringify({ text }),
			redirect: 'error'
		});
		// The body is never read: nothing it says may reach a log, a trace or an answer.
		await res.body?.cancel();
		if (res.ok) return { outcome: 'started' };
		return REFUSED.includes(res.status)
			? { outcome: 'refused', status: res.status }
			: { outcome: 'unknown' };
	} catch {
		// No answer is not a refusal. The error is dropped, it could quote the request.
		return { outcome: 'unknown' };
	}
}
