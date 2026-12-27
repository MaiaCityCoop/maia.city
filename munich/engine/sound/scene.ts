// What the listener's ears are told a few dozen times a second. All of it follows from the second
// and the place, so a film sounds the same whenever it is played.

import type { Quality } from '../part';
import type { RoomName } from './echo';

/** How much the sound thread may be given: what lasts, what strikes, drops a second, talkers. */
export type Fine = { held: number; struck: number; drops: number; talkers: number };
export const FINE: Record<Quality, Fine> = {
	high: { held: 24, struck: 48, drops: 3400, talkers: 11 },
	medium: { held: 16, struck: 32, drops: 2000, talkers: 7 },
	low: { held: 10, struck: 20, drops: 1000, talkers: 4 }
};

export type Scene = {
	/** Seconds of the film or of the visit: every drop and every step hangs on this clock. */
	time: number;
	/** Seconds until the next word; everything glides there in that time. */
	span: number;
	/** True for the one word with which the film has cut to somewhere else. */
	cut: boolean;
	fine: Fine;
	/** Where one listens, and the way one looks in radians from north, clockwise. */
	x: number;
	z: number;
	yaw: number;
	/** Metres over the street. */
	above: number;
	rain: number;
	wet: number;
	snow: number;
	/** Metres a second, and where to in the listener's own frame: right and ahead. */
	wind: number;
	windRight: number;
	windAhead: number;
	/** Leaves around: 0 none, 1 under full crowns; and how dry they are. */
	leaves: number;
	dry: number;
	/** Metal around that rain falls on, an umbrella over the head, both 0 to 1. */
	metal: number;
	cloth: number;
	/** 1 under the sky, 0 behind closed doors, between them an open window or a passage. */
	open: number;
	/** 1 with the ears under water. */
	under: number;
	/** The far town that never quite stops, in decibels. */
	hum: number;
	/** Decibels the ears turn everything up or down, as eyes get used to the dark. */
	ear: number;
	/** Metres over which the walls carry a sound, and how loud they give it back. */
	reach: number;
	/** How strongly it answers what sounds beyond it, see echo.ts. */
	edge: number;
	/** How loud its answer is to a sound inside, against the same one metre away. */
	gives: number;
	/** The name of the room whose walls answer. */
	room: RoomName;
};

export const quiet = (): Scene => ({
	...{ time: 0, span: 0.02, cut: false, fine: FINE.high, x: 0, z: 0, yaw: 0, above: 1.7 },
	...{ rain: 0, wet: 0, snow: 0, wind: 2, windRight: 1, windAhead: 0, leaves: 0, dry: 0 },
	...{
		metal: 0.5,
		cloth: 0,
		open: 1,
		under: 0,
		hum: 38,
		ear: 10,
		reach: 60,
		edge: 12,
		gives: 0.05,
		room: 'street'
	}
});

/** Numbers per source in the list: who, what, where, behind walls, six of its own, louder. */
export const WIDE = 13;
export const AT = {
	...{ id: 0, kind: 1, right: 2, up: 3, ahead: 4, behind: 5 },
	...{ a: 6, b: 7, c: 8, d: 9, louder: 10, e: 11, f: 12 }
} as const;
/** The most sources that may be told at once: those that last, and those that only strike. */
export const HELD = FINE.high.held;
export const STRUCK = FINE.high.struck;
