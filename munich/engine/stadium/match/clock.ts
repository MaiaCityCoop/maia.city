// When football is played: every day at two and at half past seven, two halves of 45 minutes with a
// quarter of an hour between them, players warming up before, a groundsman on the grass otherwise.
// Seconds are counted from the kick-off: below 0 before it, BREAK and SECOND are seconds too.

export const KICKOFFS = [14, 19.5] as const;
export const HALF = 45 * 60;
export const BREAK = 15 * 60;
/** Kick-off of the second half and the last whistle. */
export const SECOND = HALF + BREAK;
export const END = SECOND + HALF;
/** The players come out to warm up, go in again, and walk out behind the referee. */
export const WARM_UP = -40 * 60;
export const WARM_END = -13 * 60;
export const WALK_OUT = -150;
/** After the last whistle everybody thanks the stands and leaves. */
export const EMPTY = END + 260;

/**
 * Plays a match at any hour: `match.force = 1800` shows minute 30 now and goes on from there.
 * In the address it is ?match=1800, or ?match=off for an empty pitch all day.
 */
export const match: { force: number | null; off: boolean } = { force: null, off: false };
const asked =
	typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('match');
if (asked === 'off') match.off = true;
else if (asked !== null && Number.isFinite(Number(asked))) match.force = Number(asked);

/**
 * The second of the match for the city's hour and running time, or null when nobody plays. The
 * hour is where the clock was set to, `time` the seconds that have gone by since; the same two
 * always give the same second. After an hour without a change the hour is played again.
 */
export const matchSecond = (hour: number, time: number): number | null =>
	secondWithin(hour, time, WARM_UP, EMPTY);

/** The same for whoever comes before the players and leaves after them: from one second to another. */
export function secondWithin(hour: number, time: number, from: number, to: number): number | null {
	if (match.off) return null;
	const on = ((time % 3600) + 3600) % 3600;
	if (match.force !== null) return Math.min(match.force + on, to);
	// The hour is eased when somebody turns the clock: a hundredth is where it rests.
	const now = Math.round(hour * 100) * 36 + on;
	for (const kickoff of KICKOFFS) {
		const second = now - kickoff * 3600;
		if (second >= from && second < to) return second;
	}
	return null;
}

export type Stage = 'warmup' | 'inside' | 'walkout' | 'play' | 'break' | 'after' | 'empty';
export function stageAt(second: number | null): Stage {
	if (second === null || second < WARM_UP || second >= EMPTY) return 'empty';
	if (second < WARM_END) return 'warmup';
	if (second < WALK_OUT) return 'inside';
	if (second < 0) return 'walkout';
	if (second < HALF) return 'play';
	if (second < SECOND) return 'break';
	return second < END ? 'play' : 'after';
}

/** The minute on the scoreboard, 1 to 90. */
export const minuteAt = (second: number): number =>
	second < HALF
		? Math.max(Math.floor(second / 60) + 1, 1)
		: Math.min(Math.max(Math.floor((second - BREAK) / 60) + 1, 45), 90);
