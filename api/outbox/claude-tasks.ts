// The outbox's cloud worker adapter (I-250): fires of the worker's scheduled tasks, under the
// tasks' own budget and pause; a write to GitHub never waits for it.
import { CAPACITY } from '../capacity';
import { adapter } from './adapter';

/** I-250, I-285: a fire naming the intent it starts or wakes; I-287: did is its trace title. */
export type FireWrite = { kind: 'fire'; intent: string; text: string; did?: string };

const tasks = () => import('../ops/fire-tasks');

export const claudeTasks = adapter<FireWrite>({
	budget: {
		perMinute: CAPACITY.cloudWorker.firesPerMinute,
		perHour: CAPACITY.cloudWorker.firesPerHour
	},
	reachable: async () => !!(await import('../cloud-worker')).getFire(),
	// I-287: fires also stay within what the worker tasks have left this hour, together; the task
	// with the most left takes each, and its answer names the task.
	room: async (ctx) => (await tasks()).taskRoom(ctx),
	sent: async (ctx, rows) => (await tasks()).traceStarts(ctx, rows),
	kinds: {
		fire: {
			key: (w) => `fire:${w.intent}`,
			deliver: async (ctx, w, left, rowId) => ({
				task: await (await tasks()).deliverFire(ctx, w, left, rowId)
			})
		}
	}
});
