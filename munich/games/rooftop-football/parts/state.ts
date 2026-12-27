// Who is on the roof, what the match is about, and the numbers that several parts change.
import type { ClipName } from '../../../modules/door/contract';
import type { Colour, Person, Player, Thing } from '../../../modules/door/script';

export type Spot = { x: number; z: number };
/** Where somebody goes, how fast, and where they look once they are there. */
export type Aim = Spot & { fast?: number; yaw?: number };
/** A kick that is on its way: the foot meets the ball at `at`. */
export type Plan = {
	at: number;
	dx: number;
	dz: number;
	speed: number;
	up: number;
	curl?: number;
};
/** Anybody on the pitch: which way they play, how they move, how long until they kick again. */
export type Kicker = Spot & {
	id: number;
	side: number;
	vx: number;
	vz: number;
	yaw: number;
	cool: number;
	held?: number;
	plan?: Plan | null;
	you?: boolean;
	p?: Person;
};
export type Friend = Kicker & {
	p: Person;
	to: Aim;
	held: number;
	clip?: ClipName;
	rest?: ClipName;
};
export type You = Kicker & { you: true; one: Player };
export type Start = Spot & { side: number; looks: number; legs: Colour; shirt: Colour };

/** 'idle' without you, 'down' with the ball in the street, 'bring', then 'line', 'play', 'done'. */
export type Mode = 'idle' | 'down' | 'bring' | 'line' | 'play' | 'over' | 'done';
type Game = Record<'since' | 'over' | 'clock' | 'still' | 'starts' | 'call' | 'power', number> & {
	mode: Mode;
	charging: boolean;
	/** Who has the ball, who touched it last, and you, once you are in the team. */
	own: Kicker | null;
	last: Kicker | null;
	you: You | null;
	ball: Thing | null;
};
export const game: Game = {
	mode: 'idle',
	...{ since: 0, over: 24, clock: 0, still: 0, starts: -1 },
	...{ own: null, last: null, you: null },
	...{ call: 0, power: 0, charging: false, ball: null }
};
