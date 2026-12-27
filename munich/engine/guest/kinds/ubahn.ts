// The U-Bahn: doors on both sides, of which only those at the platform open. A pole stands in the
// middle between two doors that face each other.
import type { Cabin } from '../../move/ride';

export const ubahn = {
	takes: 1,
	high: 1.98,
	poles: (cabin: Cabin) =>
		cabin.doors
			.filter(({ side }) => side === 1)
			.flatMap(({ at }) => [[0.28, at[2] + 0.62] as const, [-0.28, at[2] - 0.62] as const])
};
