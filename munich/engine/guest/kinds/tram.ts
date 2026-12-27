// The tram: through the open door on the right, onto a floor a step over the street. There is a
// pole on either side of every door.
import type { Cabin } from '../../move/ride';

export const tram = {
	takes: 1.15,
	high: 2.05,
	poles: (cabin: Cabin) =>
		cabin.doors.flatMap(({ at, wide, side }) =>
			[1, -1].map(
				(end) => [side * (cabin.floor.half - 0.42), at[2] + end * (wide / 2 + 0.2)] as const
			)
		)
};
