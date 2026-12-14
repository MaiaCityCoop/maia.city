/** What a cloud worker is started for. A new purpose gets its own bound here. */
export type Purpose = 'build' | 'review' | 'repair';

// Live owns verification. The github limits apply only to its transport.
export const CAPACITY = {
	/** I-459: starting cloud workers. How many is the task service's to say, not live's. */
	agents: {
		/**
		 * Claude's own limit on runs of one scheduled task, read off the service in I-274 (it also
		 * names 100 an hour for the whole account). Each task is one row in api/cloud-tasks.ts.
		 */
		startsPerTaskHour: 30,
		/**
		 * An agent starts one intent for one purpose once in this time. A person may sooner. Live
		 * itself starts one review for each READY and one repair for each commit sent back, whatever
		 * the time: those are bounded by the rounds (api/shared/review.ts, I-462).
		 */
		againAfterMinutes: { build: 30, review: 30, repair: 30 } satisfies Record<Purpose, number>,
		/**
		 * Starts look wrong when this many in a row were refused or never claimed by then. Until then
		 * live cannot know, so all the room of the hour may be used first.
		 */
		wrong: { inARow: 5, afterMinutes: 10 },
		/** A session that calls for the first time may be a worker live awaits this long. */
		awaitedMinutes: 60,
		/** How long one pass asks for starts. The next comes within a minute. */
		passMs: 20_000
	},
	github: {
		actionsAtOnce: 20,
		writes: { perMinute: 60, perHour: 400 }
	}
};

export function potential({ github: { writes } } = CAPACITY) {
	const minute = writes.perMinute * 60;
	return {
		github_writes_per_hour:
			minute < writes.perHour
				? { value: minute, bound: 'writes.perMinute × 60' }
				: { value: writes.perHour, bound: 'writes.perHour' }
	};
}
