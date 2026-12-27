// What the match tells everybody who does not play: the crowd, the scoreboard, the sound. All of
// it is known beforehand and is a pure function of the match's second (clock.ts: `matchSecond`).
//
//   excitement(second)          0 calm to 1 everybody on their feet, for the whole stadium
//   excitement(second, 'home')  the same for those who hope for light blue; 'guest' for the red
//   mood(second, side)          -1 crushed to 1 jubilant, after goals
//   eventsBetween(from, to)     goals, chances, fouls, whistles ... with place and side
//   scoreAt(second)             goals of home and guest
//   ballSide(second)            where the ball is along the pitch, -1 west goal to 1 east goal
//
// `side` of an event is whose it is: who scored, had the chance, wins the corner or the free kick.
import { END } from './clock';
import { STORY, TIDE, TIDE_STEP } from './story';

export type Side = 'home' | 'guest';
export type Kind =
	| 'kickoff'
	| 'half'
	| 'end'
	| 'goal'
	| 'chance'
	| 'save'
	| 'post'
	| 'corner'
	| 'foul'
	| 'card'
	| 'offside'
	| 'throwin'
	| 'goalkick';
export type MatchEvent = {
	/** Second of the match. */
	at: number;
	kind: Kind;
	side: Side;
	/** Where on the pitch, in the stadium's metres. */
	x: number;
	z: number;
	/** How loud the stadium gets, 0 to 1. */
	loud: number;
	/** Whether the referee whistles. */
	whistle: boolean;
};

const LOUD: Record<Kind, number> = {
	...{ goal: 1, chance: 0.75, save: 0.8, post: 0.9, corner: 0.45, foul: 0.4, card: 0.55 },
	...{ kickoff: 0.6, half: 0.4, end: 0.8, offside: 0.3, throwin: 0.12, goalkick: 0.1 }
};
const WHISTLED = new Set<Kind>(['kickoff', 'half', 'end', 'goal', 'foul', 'card', 'offside']);

export const EVENTS: readonly MatchEvent[] = STORY.map(([at, kind, side, x, z]) => ({
	...{ at, kind: kind as Kind, side: side ? 'guest' : 'home', x, z },
	...{ loud: LOUD[kind as Kind], whistle: WHISTLED.has(kind as Kind) }
}));

const firstFrom = (second: number): number => {
	let [low, high] = [0, EVENTS.length];
	while (low < high) {
		const middle = (low + high) >> 1;
		if (EVENTS[middle]!.at < second) low = middle + 1;
		else high = middle;
	}
	return low;
};
/** Everything from one second up to, but not at, another. */
export const eventsBetween = (from: number, to: number): readonly MatchEvent[] =>
	EVENTS.slice(firstFrom(from), firstFrom(to));

export function scoreAt(second: number): readonly [home: number, guest: number] {
	const score: [number, number] = [0, 0];
	for (const { at, kind, side } of EVENTS)
		if (kind === 'goal' && at <= second) score[side === 'home' ? 0 : 1]++;
	return score;
}

/** How close to a goal play is: below 0 the guests attack, above 0 light blue, -1 to 1. */
function tide(second: number): number {
	const at = Math.min(Math.max(second / TIDE_STEP, 0), TIDE.length - 1);
	const read = (i: number) => (parseInt(TIDE[Math.min(i, TIDE.length - 1)]!, 36) - 17) / 17;
	const whole = Math.floor(at);
	return read(whole) + (read(whole + 1) - read(whole)) * (at - whole);
}
/** Light blue plays towards the east first and towards its own curve after the break. */
export const ballSide = (second: number): number =>
	tide(second) * (second < END / 2 + 450 ? 1 : -1);

/** Seconds a stadium needs to rise to an event it saw, and to calm down after it. */
const RISE = 0.7;
const calm = (kind: Kind) => (kind === 'goal' ? 22 : kind === 'end' ? 30 : 4.5);

export function excitement(second: number, side?: Side): number {
	if (second < -150 || second > END + 240) return 0.05;
	const now = tide(second);
	const own = side === 'home' ? now : side === 'guest' ? -now : 0;
	// Those who defend are tense too, but it is the attackers' side that rises.
	const near = side ? Math.max(own, -own * 0.6) : Math.abs(now);
	let all = 0.12 + 0.42 * Math.max(near, 0) ** 1.6;
	for (const e of eventsBetween(second - 90, second + 1.2)) {
		const gone = second - e.at;
		// One sees a goal coming a second before it falls.
		const up = Math.min(Math.max((gone + 1.2) / (1.2 + RISE), 0), 1);
		const mine = !side || e.side === side ? 1 : e.kind === 'goal' ? 0.12 : 0.6;
		const down = gone > 0 ? Math.exp(-gone / calm(e.kind)) : 1;
		all = Math.max(all, e.loud * mine * up * down);
	}
	return Math.min(all, 1);
}

/** -1 to 1: joy of those who scored, silence of the others, for a minute and a half. */
export function mood(second: number, side: Side): number {
	let sum = 0;
	for (const e of eventsBetween(second - 120, second)) {
		if (e.kind !== 'goal') continue;
		const gone = second - e.at;
		sum += (e.side === side ? 1 : -1) * Math.min(gone / 0.6, 1) * Math.exp(-gone / 35);
	}
	return Math.min(Math.max(sum, -1), 1);
}
