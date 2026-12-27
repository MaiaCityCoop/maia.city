// What birds find to do where they stay: by mood, on land and on the water.
import type { Act } from '../birds/acts';

/** What a flock is up to at a stop. `watch` is a heron's way: standing, for as long as it takes. */
export type Mood = 'graze' | 'rest' | 'bathe' | 'loaf' | 'feed' | 'beg' | 'watch';

/** Acts by mood, on land and on water: what, how often, how many seconds. */
export type Habit = readonly (readonly [act: Act, often: number, least: number, most: number])[];
export const LAND: Record<Mood, Habit> = {
	graze: [
		['graze', 9, 9, 26],
		['alert', 2, 2, 6],
		['preen', 1, 6, 13],
		['go', 1.5, 2, 5]
	],
	rest: [
		['rest', 5, 20, 45],
		['sleep', 4, 25, 60],
		['preen', 3, 8, 20],
		['go', 2, 3, 8],
		['alert', 1, 2, 5],
		['flap', 0.5, 2.4, 2.8]
	],
	bathe: [['preen', 1, 8, 20]],
	loaf: [
		['go', 3, 3, 9],
		['preen', 2, 7, 14],
		['alert', 1, 2, 5]
	],
	feed: [
		['peck', 6, 5, 14],
		['go', 2, 2, 5]
	],
	beg: [
		['peck', 3, 3, 8],
		['alert', 3, 2, 6],
		['go', 2, 2, 5]
	],
	watch: [
		['go', 8, 15, 45],
		['alert', 4, 8, 25],
		['preen', 2, 9, 22]
	]
};
export const WATER: Record<Mood, Habit> = {
	graze: [
		['dip', 5, 6.8, 13.6],
		['upend', 3, 6.2, 12.4],
		['go', 4, 4, 12]
	],
	rest: [
		['sleep', 4, 25, 60],
		['preen', 2, 8, 18],
		['go', 3, 6, 16]
	],
	bathe: [
		['dip', 5, 3.4, 6.8],
		['flap', 3, 2.4, 2.8],
		['preen', 4, 6, 15],
		['go', 2, 3, 7]
	],
	loaf: [
		['go', 8, 8, 22],
		['preen', 2, 6, 14],
		['dip', 2, 3.4, 6.8],
		['flap', 0.6, 2.4, 2.8]
	],
	feed: [
		['upend', 4, 6.2, 18.6],
		['dip', 4, 3.4, 10.2],
		['go', 4, 4, 10]
	],
	beg: [
		['go', 6, 3, 8],
		['peck', 4, 2, 5],
		['rush', 0.8, 1.2, 1.8]
	],
	watch: [
		['go', 6, 10, 30],
		['alert', 3, 5, 15]
	]
};
