// The day of a match for whoever watches it: how full the stands are, what the curve sings, how
// long ago the last goal fell, where the ball is. Everything is worked out from the second of the
// match alone, so any second can be opened directly.
import { chance } from '../../people/random';
import { END, HALF, SECOND, secondWithin } from '../match/clock';
import { EVENTS, excitement } from '../match/events';
import { clip } from './clips';

/** Of all places that exist so many are taken when it is sold out: about 15,000 people. */
export const SOLD_OUT = 0.908;
/** Outside match hours a handful of people is about: they watch the training or eat their lunch. */
export const IDLE = 0.0006;
/** Doors open an hour and more before the game. */
export const DOORS = -75 * 60;
/** The last of them are out of the gates twenty minutes after the whistle. */
export const AWAY = END + 20 * 60;
/** The crowd's own clock: it runs from the opening of the gates until everybody has left. */
export const crowdSecond = (hour: number, time: number): number | null =>
	secondWithin(hour, time, DOORS, AWAY);

const ease = (t: number) => {
	const c = Math.min(Math.max(t, 0), 1);
	return c * c * (3 - 2 * c);
};
/** From 0 to 1 at one pace, only the first and the last share of the way slower. */
const glide = (t: number, soft = 0.08) => {
	const c = Math.min(Math.max(t, 0), 1);
	const bend = 2 * soft * (1 - soft);
	if (c < soft) return (c * c) / bend;
	return c > 1 - soft ? 1 - (1 - c) ** 2 / bend : (c - soft / 2) / (1 - soft);
};
/** How many of the places are taken, 0 to 1, at a second of the match; null when nobody is there. */
export function fullAt(second: number | null): number {
	if (second === null) return IDLE;
	const come = glide((second - DOORS) / (-DOORS - 180));
	const gone = glide((second - END - 20) / (AWAY - END - 30));
	// In the break every fifth is at the kiosks, and back before it goes on.
	const beer = Math.min(ease((second - HALF - 15) / 340), ease((SECOND - 15 - second) / 340));
	return IDLE + (SOLD_OUT - IDLE) * come * (1 - gone) * (1 - 0.2 * beer);
}
export const fullOf = (hour: number, time: number): number => fullAt(crowdSecond(hour, time));
/** Of the stewards, and of those who queue at the kiosks: the share that is there. */
export const stewardsAt = (second: number | null): number =>
	second === null ? 0 : Math.min(glide((second - DOORS) / 240), glide((AWAY - second) / 240));
export function queuesAt(second: number | null): number {
	if (second === null) return 0;
	const before = 0.4 * Math.min(ease((second + 3900) / 700), ease((-200 - second) / 400));
	return Math.max(before, breakAt(second));
}
const breakAt = (second: number): number =>
	Math.min(ease((second - HALF - 20) / 60), ease((SECOND - 30 - second) / 60));

/** What a standing curve does together for a while. */
export type Chorus = {
	/** The movement, by its number in clips.ts. */
	act: number;
	/** Share of the curve that joins in. */
	share: number;
	/** 0 to 1: it swells in from its middle and dies away. */
	swell: number;
	/** Metres they jump in time. */
	hop: number;
};
const [CLAP_UP, SING, SCARF, CLAP] = ['clapUp', 'sing', 'scarf', 'clap'].map(clip) as [
	number,
	number,
	number,
	number
];
const QUIET: Chorus = { act: CLAP, share: 0, swell: 0, hop: 0 };
/** Seconds one song lasts. */
const SONG = 26;

/** The song of a curve at a second: `side` 0 for light blue, 1 for red. */
export function chorusAt(second: number, side: 0 | 1): Chorus {
	if (second < -20 * 60 || second > END + 200) return QUIET;
	// Scarves go up when the teams walk out, and once more after the last whistle.
	for (const from of [-150, SECOND - 40, END + 25]) {
		const on = second - from;
		const long = from === -150 ? 185 : 70;
		if (on > 0 && on < long)
			return {
				act: SCARF,
				share: from < 0 ? 0.92 : 0.6,
				swell: Math.min(ease(on / 6), ease((long - on) / 6)),
				hop: 0
			};
	}
	if (second > HALF + 40 && second < SECOND - 60) return QUIET;
	const n = Math.floor(second / SONG + side * 0.4);
	const on = (second / SONG + side * 0.4 - n) * SONG;
	const luck = chance(n, 71 + side);
	const swell = Math.min(ease(on / 4), ease((SONG - on) / 3));
	if (luck < 0.3) return { act: CLAP_UP, share: 0.86, swell, hop: 0.02 };
	if (luck < 0.62) return { act: SING, share: 0.8, swell, hop: 0.05 };
	if (luck < 0.82) return { act: SING, share: 0.9, swell, hop: 0.2 };
	return { ...QUIET, act: CLAP, share: 0.22, swell };
}

/** Seconds since the last goal of a side, or a big number. */
export function sinceGoal(second: number, side: 'home' | 'guest'): number {
	let last = 9999;
	for (const e of EVENTS)
		if (e.kind === 'goal' && e.side === side && e.at <= second) last = second - e.at;
	return last;
}

/** Applause of all for the teams: they come on, they go off, it is over. */
export function applauseAt(second: number): number {
	let all = 0;
	for (const [from, long] of [
		[-120, 60],
		[-2, 9],
		[HALF + 2, 24],
		[SECOND - 45, 25],
		[END + 1, 70]
	] as const) {
		const on = second - from;
		if (on > 0 && on < long) all = Math.max(all, Math.min(ease(on / 2), ease((long - on) / 8)));
	}
	return all;
}

/** Seconds one wave needs once round the ground, and when one is tried. */
const ROUND = 19;
const WAVES = [1390, 2060, 3990, 4760] as const;
/** The wave: where it is, as an angle over the pitch, and how much of it there is. */
export function waveAt(second: number): readonly [angle: number, much: number] {
	for (const from of WAVES) {
		const on = second - from;
		const long = ROUND * 2.3;
		if (on < 0 || on > long) continue;
		// It dies when something happens on the grass.
		const heat = Math.max(excitement(second, 'home'), excitement(second, 'guest'));
		const calm = 1 - ease((heat - 0.35) / 0.3);
		const angle = Math.PI + (on / ROUND) * Math.PI * 2;
		return [angle % (Math.PI * 2), Math.min(ease(on / 2), ease((long - on) / 4)) * calm];
	}
	return [0, 0];
}

/** Everything the crowd reacts to, at one second. */
export type Mood = {
	heat: readonly [home: number, guest: number];
	goal: readonly [home: number, guest: number];
	applause: number;
	songs: readonly [Chorus, Chorus];
	wave: readonly [angle: number, much: number];
	/** Whether there is a ball to look at. */
	play: boolean;
	/** 1 in the break: many stand up, stretch, fetch a beer. */
	pause: number;
};
const CALM: Mood = {
	heat: [0, 0],
	goal: [9999, 9999],
	applause: 0,
	songs: [QUIET, QUIET],
	wave: [0, 0],
	play: false,
	pause: 0
};
export function moodAt(second: number | null): Mood {
	if (second === null) return CALM;
	return {
		heat: [excitement(second, 'home'), excitement(second, 'guest')],
		goal: [sinceGoal(second, 'home'), sinceGoal(second, 'guest')],
		applause: applauseAt(second),
		songs: [chorusAt(second, 0), chorusAt(second, 1)],
		wave: waveAt(second),
		play: (second > -3 && second < HALF + 2) || (second > SECOND - 3 && second < END + 2),
		pause: breakAt(second)
	};
}
