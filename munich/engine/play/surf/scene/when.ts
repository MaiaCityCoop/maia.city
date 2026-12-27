// Who rides when. The wave is taken in turns from both banks: a turn every 36 seconds, each ride
// 19 to 30 of them. From the second alone follow the rider, the queues and who is on the way back.
import type { Season, Weather } from '../../../../film/types';
import { chance } from './dice';

/** Seconds from one jump to the next, and when the ride of number 0 begins. */
export const TURN = 36;
export const FIRST = -12;
/** Seconds from the first step to standing on the wave. */
export const JUMP = 2.2;
/** Seconds one falls, is under water and drifts, climbs out. */
export const FALL = 1.1;
export const ADRIFT = 5.4;
export const CLIMB = 3.2;

export type Side = 'west' | 'east';
export type Crowd = {
	west: number;
	east: number;
	first: Side;
	watchers: number;
	/** Warm enough to sit over the water; the beam lies there only then. */
	mild: boolean;
};

/** How many surfers belong to each bank (one of them rides), and how many people watch. */
export function crowdOf(season: Season, weather: Weather, hour: number): Crowd {
	const [west, east, watchers] = {
		spring: [4, 5, 0.6],
		summer: [3, 8, 1],
		autumn: [6, 3, 0.55],
		winter: [4, 2, 0.14]
	}[season] as [number, number, number];
	const light = Math.min(Math.max((hour - 5.2) / 2.8, 0), Math.max((22.6 - hour) / 1.6, 0), 1);
	const warm = Math.min(Math.max((hour - 7.5) / 4.5, 0), Math.max((21.5 - hour) / 3, 0), 1);
	const dull = { rain: 0.25, storm: 0, snow: 0.6, fog: 0.6, overcast: 0.9 } as Partial<
		Record<Weather, number>
	>;
	const share = light * (weather === 'storm' ? 0 : weather === 'rain' ? 0.7 : 1);
	const few = (n: number) => (share > 0 ? Math.max(Math.round(n * share), 1) : 0);
	return {
		...{ west: few(west), east: few(east), first: season === 'summer' ? 'east' : 'west' },
		watchers: watchers * warm * (dull[weather] ?? 1),
		mild: season === 'summer' || season === 'spring'
	};
}

/** Turns put off because the player was on the wave: from which ride on, by how many seconds. */
const late: { from: number; by: number }[] = [];
const lateOf = (ride: number): number => {
	for (let i = late.length - 1; i >= 0; i--) if (late[i]!.from <= ride) return late[i]!.by;
	return 0;
};
/** The next ride, and all after it, waits until a second. Nothing else ever changes the round. */
export function putOff(time: number): void {
	const next = rideNow(time) + 1;
	const by = lateOf(next) + time - beginOf(next);
	if (by <= lateOf(next)) return;
	const last = late.at(-1);
	if (last?.from === next) last.by = by;
	else late.push({ from: next, by });
	// Whoever is still on the way back rode in one of the last twenty turns.
	if (late.length > 20) late.shift();
}
/** As if nobody had ever put anything off. */
export const onTime = (): void => {
	late.length = 0;
};
export const beginOf = (ride: number): number => FIRST + ride * TURN + lateOf(ride);
/** Seconds a ride lasts once one stands. The one of number 0 is long: films begin with it. */
export const lastsOf = (ride: number): number => (ride === 0 ? 26 : 19 + 11 * chance(ride, 5));
export function rideNow(time: number): number {
	let ride = Math.floor((time - FIRST) / TURN);
	while (late.length && beginOf(ride) > time) ride--;
	return ride;
}

const sideOf = (ride: number, crowd: Crowd): Side => {
	if (!crowd.west) return 'east';
	if (!crowd.east) return 'west';
	const other: Side = crowd.first === 'east' ? 'west' : 'east';
	return ride % 2 === 0 ? crowd.first : other;
};
/** Rides of the same bank before this one, counted through all time. */
const ownCount = (ride: number, crowd: Crowd): number =>
	crowd.west && crowd.east ? Math.floor(ride / 2) : ride;
const rideOf = (count: number, side: Side, crowd: Crowd): number =>
	crowd.west && crowd.east ? count * 2 + (side === crowd.first ? 0 : 1) : count;

export type Part = {
	/** Place in the queue, 0 is next; and since when. */
	rank: number;
	since: number;
	/** The number of the last ride, and seconds since it began. */
	ride: number;
	age: number;
};
const mod = (a: number, n: number) => ((a % n) + n) % n;
/** Where surfer `i` of a bank with `n` surfers is in the round at a second. */
export function partOf(
	side: Side,
	i: number,
	n: number,
	crowd: Crowd,
	time: number,
	out: Part
): Part {
	let now = rideNow(time);
	// The last ride that began from this bank.
	while (sideOf(now, crowd) !== side) now--;
	const count = ownCount(now, crowd);
	out.rank = mod(i - count - 1, n);
	out.since = time - beginOf(now);
	const own = count - mod(count - i, n);
	out.ride = rideOf(own, side, crowd);
	out.age = time - beginOf(out.ride);
	return out;
}
/** Whoever rides at a second: the bank and the number of the surfer, or null on an empty wave. */
export function riderNow(
	time: number,
	crowd: Crowd
): { side: Side; i: number; ride: number } | null {
	if (crowd.west + crowd.east === 0) return null;
	const ride = rideNow(time);
	const age = time - beginOf(ride) - JUMP;
	if (age < 0 || age > lastsOf(ride)) return null;
	const side = sideOf(ride, crowd);
	return { side, i: mod(ownCount(ride, crowd), crowd[side]), ride };
}
/** Whoever fell last: the ride, when it ended, and seconds since. */
export function fellNow(
	time: number,
	crowd: Crowd
): { side: Side; ride: number; end: number; age: number } | null {
	if (crowd.west + crowd.east === 0) return null;
	const ride = rideNow(time);
	const end = beginOf(ride) + JUMP + lastsOf(ride);
	return time < end ? null : { side: sideOf(ride, crowd), ride, end, age: time - end };
}
