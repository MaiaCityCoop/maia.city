// What somebody on the road needs to be able to take another one along: who they are in the
// traffic, how many of them stop, and where a guest sits. One small file for each kind says it.
import type { Kind } from '../../traffic/sim/kinds';
import type { Body } from '../crowd';
import type { Place, Room, Way } from '../offer';

export type Taker = {
	/** The name the walker's words use. */
	kind: string;
	/** Which vehicle of the traffic it is; or which one it takes the place of, unseen, where the
	 * traffic knows no such vehicle. */
	from: readonly Kind[];
	stranger?: boolean;
	/** The share of them who stop for somebody. */
	willing: number;
	/** Seconds from standing until one can get in, and from sitting until it may go. */
	opens: number;
	settles: number;
	/** Two wheels lean into a curve. */
	leans: boolean;
	body(kind: Kind): Body;
	room(kind: Kind): Room;
};

export type Box = { length: number; width: number; height: number };

/** The inside of something one only sits in or on: one place, and ways that lead to it. */
export const saddle = (box: Box, seat: Place, doors: readonly Way[]): Room => ({
	...{ length: box.length, width: box.width, height: box.height },
	floor: { half: 0.4, back: -box.length / 2, front: box.length / 2, up: 0, ceiling: 4 },
	seats: [seat],
	doors: doors.map((door) => ({ ...door, to: 0, kerb: true })),
	open: { front: false, back: false }
});
