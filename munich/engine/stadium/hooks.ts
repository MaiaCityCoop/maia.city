// What the building, the match and the crowd tell each other. The building makes the place and its
// light; whoever plays or watches in it is a Guest, listed in guests.ts, and lives in the stadium's
// own metres (plan/frame.ts): its object hangs in a group that is already turned and set down.
import type { Object3D, Vector3 } from 'three';
import type { Frame } from '../part';
import type { Kit } from '../parts';
import type { Shades } from './build/shades';

/** What stands on the scoreboard. `minute` counts from kick-off; before it and after it: null. */
export type Score = { home: number; guest: number; minute: number | null; text?: string };

/** What a guest gets when it is made. */
export type Host = {
	kit: Pick<Kit, 'renderer' | 'height' | 'now' | 'asks'>;
	/**
	 * Soft shadows of the four masts under everybody on the grass, all in one drawing: each frame
	 * begin(), then stand(x, z, tall, wide, y) for every player and the ball, then end().
	 */
	shades: Shades;
};

/** What a guest gets with every frame. */
export type Look = {
	frame: Frame;
	/** The eye in the stadium's metres, and how far it is from the middle of the pitch. */
	eye: Vector3;
	far: number;
	/** The city's clock, 0 to 24: everything that moves is a function of this and the season. */
	hour: number;
	/** 0 by day, 1 when the masts are lit. */
	flood: number;
};

export type Guest = {
	object: Object3D;
	update(look: Look): void;
	dispose(): void;
	/** The match says what the board shows. */
	score?(hour: number): Score;
	/** The match says how full the stands are, 0 to 1: seats fold down where somebody sits. */
	full?(hour: number): number;
	/** The match says how hard the nets shake, 0 to 1: goal in the west, goal in the east. */
	nets?(hour: number): readonly [number, number];
};

/** Making one may take many frames: yield as often as some milliseconds have passed. */
export type Make = (host: Host) => Guest | Generator<unknown, Guest>;
