// The S-Bahn: wider doors, and a grip beside each of them.
import type { Cabin } from '../../move/ride';

export const sbahn = {
	takes: 1.05,
	high: 1.98,
	poles: (cabin: Cabin) =>
		cabin.doors.flatMap(({ at, wide, side }) =>
			[1, -1].map((end) => [side * 0.82, at[2] + end * (wide / 2 + 0.12)] as const)
		)
};
