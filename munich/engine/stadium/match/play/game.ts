// Who plays, and everything the simulation knows at one moment. A team is eleven spots in a shape;
// `deep` runs from the last line (0) to the front (1), `side` is metres from the middle.
import { SECOND, WARM_UP } from '../clock';
import { type Ball, still, TICK } from './flight';
import { Dice } from './exact';

export type Line = 'keeper' | 'back' | 'middle' | 'front';
export type Team = 0 | 1;

export type Player = {
	id: number;
	team: Team;
	/** On the shirt. */
	number: number;
	line: Line;
	deep: number;
	side: number;
	x: number;
	z: number;
	vx: number;
	vz: number;
	/** The way the chest looks, one metre long. */
	fx: number;
	fz: number;
	/** Metres a second at most, and how well somebody kicks, 0 to 1. */
	top: number;
	skill: number;
	/** Metres run so far; it tires. */
	run: number;
	/** Where to, and how fast. */
	tx: number;
	tz: number;
	pace: number;
	/** What the eyes and the chest turn to while going slowly. */
	lx: number;
	lz: number;
	/** No tackle, no touch, on the ground before these seconds. */
	calm: number;
	busy: number;
	down: number;
	/** A run behind the last line until this second. */
	dash: number;
	/** The free spot chosen lately, and until when it is good. */
	ox: number;
	oz: number;
	until: number;
};

export type Touch =
	| 'pass'
	| 'long'
	| 'cross'
	| 'shot'
	| 'dribble'
	| 'trap'
	| 'header'
	| 'chest'
	| 'tackle'
	| 'slide'
	| 'block'
	| 'throwin'
	| 'throw'
	| 'punt'
	| 'save'
	| 'catch'
	| 'place'
	| 'pick'
	| 'fall'
	| 'joy';
/** Something done with the ball or the body: who, when, where the ball was. */
export type Act = {
	at: number;
	who: number;
	what: Touch;
	x: number;
	y: number;
	z: number;
	/** Where it goes: metres a second. */
	vx: number;
	vy: number;
	vz: number;
};
export type Told = { at: number; kind: string; side: Team; x: number; z: number };

export type Restart = {
	kind: 'kickoff' | 'throwin' | 'goalkick' | 'corner' | 'freekick' | 'penalty';
	team: Team;
	x: number;
	z: number;
	taker: number;
	/** The whistle, the earliest kick, and when the taker has set the ball down. */
	since: number;
	from: number;
	placed: number;
	/** Whether the new ball has been thrown in by a ball boy. */
	sent: boolean;
};

/** 4-4-2: light blue. */
const HOME: readonly (readonly [number, Line, number, number])[] = [
	[1, 'keeper', -1, 0],
	[2, 'back', 0.04, 21],
	[4, 'back', 0, 7],
	[5, 'back', 0, -7],
	[3, 'back', 0.04, -21],
	[7, 'middle', 0.55, 24],
	[6, 'middle', 0.36, 7],
	[8, 'middle', 0.46, -7],
	[11, 'middle', 0.55, -24],
	[9, 'front', 1, 6],
	[10, 'front', 0.9, -7]
];
/** 4-2-3-1: red. */
const GUEST: readonly (readonly [number, Line, number, number])[] = [
	[1, 'keeper', -1, 0],
	[20, 'back', 0.08, 22],
	[4, 'back', 0, 7],
	[5, 'back', 0, -7],
	[21, 'back', 0.08, -22],
	[6, 'middle', 0.32, 7],
	[8, 'middle', 0.36, -8],
	[17, 'middle', 0.64, 23],
	[25, 'middle', 0.64, 0],
	[10, 'middle', 0.62, -23],
	[9, 'front', 1, 0]
];

export const REFEREE = 22;
/** Assistants on the main stand's side and on the other. */
export const FLAGS = [23, 24] as const;
export const EVERYBODY = 25;

export class Game {
	readonly dice: Dice;
	readonly players: Player[] = [];
	ball: Ball = still(0, 0);
	/** Whoever the ball belongs to, or -1; and in whose hands it is. */
	holder = -1;
	hands = -1;
	/** Who touched it last. */
	last = 9;
	team: Team = 0;
	/** The pass on its way: from whom to whom, and who stood offside when it left. */
	pass: { from: number; to: number; at: number; off: boolean[]; shot: boolean } | null = null;
	/** Opponents that have had their try at this kick. */
	tried = new Set<number>();
	restart: Restart | null = null;
	/** Celebration after a goal: who scored and until when. */
	joy: { who: number; until: number } | null = null;
	inNet = false;
	acts: Act[] = [];
	told: Told[] = [];
	/** Of light blue and red: below 0 they defend, above they attack, eased. */
	wave: [number, number] = [0, 0];
	now = WARM_UP;
	private ticks = 0;
	/** Who brings the ball out of the net, or -1. */
	fetch = -1;

	constructor(readonly seed: number) {
		this.dice = new Dice(seed);
		[HOME, GUEST].forEach((shape, team) =>
			shape.forEach(([number, line, deep, side]) =>
				this.add(team as Team, number, line, deep, side)
			)
		);
		for (let i = 0; i < 3; i++) this.add(0, 0, 'middle', 0, 0);
	}
	private add(team: Team, number: number, line: Line, deep: number, side: number): void {
		const { dice, players } = this;
		const fast = line === 'keeper' ? 7 : line === 'front' ? 8.7 : 8.2;
		players.push({
			...{ id: players.length, team, number, line, deep, side, x: 7.5, z: 44, vx: 0, vz: 0 },
			...{ fx: 0, fz: -1, top: fast + dice.within(-0.35, 0.3), skill: dice.within(0.35, 0.95) },
			...{
				run: 0,
				tx: 0,
				tz: 0,
				pace: 0,
				lx: 0,
				lz: 0,
				calm: -1e4,
				busy: -1e4,
				down: -1e4,
				dash: -1e4
			},
			...{ ox: 0, oz: 0, until: -1e4 }
		});
	}

	/** A twentieth of a second goes by; counted, so that no sum of small steps drifts. */
	tick(): void {
		this.ticks++;
		this.now = WARM_UP + this.ticks * TICK;
	}
	/** Which way a team plays: towards the east 1, towards the west -1. They change after the break. */
	dir(team: Team): 1 | -1 {
		const first = this.now < SECOND - 300;
		return (team === 0) === first ? 1 : -1;
	}
	act(who: number, what: Touch): void {
		const { x, y, z, vx, vy, vz } = this.ball;
		this.acts.push({ at: this.now, who, what, x, y, z, vx, vy, vz });
	}
	tell(kind: string, side: Team, x = this.ball.x, z = this.ball.z): void {
		this.told.push({ at: this.now, kind, side, x, z });
	}
	/** The offside line for attackers of a team, in their own frame: metres towards the goal. */
	offside(team: Team): number {
		const d = this.dir(team);
		let [first, second] = [-99, -99];
		for (const p of this.players) {
			if (p.id >= REFEREE || p.team === team) continue;
			const u = p.x * d;
			if (u > first) [first, second] = [u, first];
			else if (u > second) second = u;
		}
		return Math.max(second, this.ball.x * d, 0);
	}
}
