// The evening in a hall, told as a plain function of the clock: when the band plays, when it gives
// the sign and every glass goes up, what a table does together, and what each guest does meanwhile.
// No three.js in here. `time` is in seconds and `hour` the time of day; the same two always give the
// same picture, and after ROUND seconds everything begins anew.
import { TENTS } from '../../site';
import { hallOf } from '../lay';
import { fullAt as filled, merryAt, placesOf } from '../seats';
import { luck } from '../tables';
import { clip, CLIPS, ROUND, SLOT } from './clips';

/** From one sign of the band to the next: two songs, the sign, and a pause to drink in. */
export const CYCLE = 40 * SLOT;
const SONG = 15;
const SIGN = 2 * SONG;
/** Slots of the sign: glasses up and singing, still up, and the clink with the long draught. */
const SIGNS = 3;
/** Beats a minute of the waltz and of the march; both fill a slot with whole bars. */
export const TEMPO = { waltz: 96, march: 128 } as const;

export type Music = {
	song: 'waltz' | 'march' | 'sign' | 'pause' | 'dinner' | 'silent';
	/** Seconds since it began, and how loud it is, 0 to 1. */
	since: number;
	loud: number;
};
const wrap = (v: number, by: number) => ((v % by) + by) % by;
/** Every hall has a clock of its own, so that not all of them raise their glasses at once. */
export const hallClock = (hall: number, time: number): number =>
	wrap(time + hall * 5 * SLOT, ROUND);

export function musicAt(hall: number, time: number, hour: number): Music {
	const t = wrap(hallClock(hall, time), CYCLE);
	const k = Math.floor(t / SLOT);
	if (hour < 11.5 || hour > 22.75) return { song: 'silent', since: 0, loud: 0 };
	if (k >= SIGN && k < SIGN + SIGNS) return { song: 'sign', since: t - SIGN * SLOT, loud: 1 };
	if (k >= SIGN + SIGNS) return { song: 'pause', since: t - (SIGN + SIGNS) * SLOT, loud: 0 };
	const since = t % (SONG * SLOT);
	if (hour < 17) return { song: 'dinner', since, loud: 0.45 };
	return { song: k < SONG ? 'waltz' : 'march', since, loud: 0.85 };
}
/** Whether the players have their instruments going, and until when on the hall's clock. */
export function bandAt(t: number, hour: number): { plays: boolean; until: number } {
	const into = wrap(t, CYCLE);
	const end = (SIGN + SIGNS) * SLOT;
	const plays = into < end && hour > 11.5 && hour < 22.75;
	return { plays, until: t + (into < end ? end : CYCLE) - into };
}

/** Last round at half past ten: after that nobody gets a full glass any more. */
export const LAST = 22.5;

/** How full the hall is, 0 to 1: at half past eleven the last guest has gone. */
export const fullAt = (hour: number): number =>
	hour < 10 || hour > 23.5 ? 0 : Math.max(filled(hour) - 0.08 * Math.max(hour - 22.8, 0) ** 2, 0);
/** Children go home at eight, and somebody else comes to sit there. */
export const BEDTIME = 20;

/** Litres somebody has had. Those of noon go home by three; whoever comes then starts anew. */
export function litresOf(seed: number, hour: number): number {
	const since = hour - (hour < 15 ? 10.3 : 15.2) - 0.8 * luck(seed, 21);
	return Math.min(Math.max(since, 0) * (0.4 + 0.5 * luck(seed, 22)), 4.5);
}
/** 0 sober, 1 as merry as one gets here: red cheeks, slow eyes, everybody's friend. */
export const merryOf = (seed: number, hour: number): number =>
	Math.min(litresOf(seed, hour) / 3.2, 1);

type Kept = { tables: Set<number>; others: number };
const kept = new Map<number, Kept>();
/** The tables of a hall at which a place is kept for the walker, and the share of all the others. */
function keptIn(hall: number): Kept {
	let own = kept.get(hall);
	if (!own) {
		const h = hallOf(TENTS[hall]!);
		const free = placesOf(h).filter((p) => p.free);
		const tables = new Set(free.map((p) => p.table));
		own = { tables, others: 1 - tables.size / h.tables.length };
		kept.set(hall, own);
	}
	return own;
}
/** Whether a table is up on its benches by now; most tables go together. Where the walker may sit
 * everybody stays seated, or they would clink their glass with an apron; the others make up for it. */
export const tableStands = (hall: number, table: number, hour: number): boolean => {
	const { tables, others } = keptIn(hall);
	return !tables.has(table) && luck(hall * 977 + table, 31) < (merryAt(hour) * 1.12) / others;
};
const stands = (g: Guest, hour: number) =>
	!g.child && tableStands(g.hall, g.table, hour) && luck(g.seed, 32) < 0.93;

export type Guest = {
	hall: number;
	table: number;
	seat: number;
	bench: -1 | 0 | 1;
	/** How many sit on a bench here. */
	per: number;
	seed: number;
	child: boolean;
};
/** One movement of one person: from when to when, and which. */
export type Turn = { clip: number; from: number; to: number };

const C = Object.fromEntries(CLIPS.map(({ name }) => [name, clip(name)])) as Record<string, number>;

/** What a table does together in one of its slots. */
type Scene = 'own' | 'toast' | 'story' | 'laugh' | 'sing';
function sceneOf(g: Guest, k: number, singing: boolean, merry: number): Scene {
	// The merrier the hall, the more stories go round, and a laugh follows each.
	const tale = 0.92 - 0.06 * merry;
	const id = g.hall * 977 + g.table;
	const roll = (n: number) => luck(id, wrap(n, ROUND / SLOT), 33);
	const toasts = 0.09 + 0.07 * merry;
	if (roll(k) < toasts) return 'toast';
	if (roll(k - 1) > tale) return 'laugh';
	if (roll(k) > tale) return 'story';
	const song = Math.floor(k / 5);
	return singing && luck(id, song, 34) < 0.25 + 0.6 * merry ? 'sing' : 'own';
}
/** How many slots go by between two draughts of somebody. */
const thirst = (seed: number) => 7 + Math.floor(luck(seed, 41) * 7);
const drinksNow = (g: Guest, k: number) =>
	!g.child && wrap(k + Math.floor(luck(g.seed, 42) * 97), thirst(g.seed)) === 0;

/** Alone among the others: the same for a few slots, or one would fidget. */
function alone(g: Guest, k: number, hour: number): string {
	if (hour > 19 && !g.child && luck(g.seed, 71) < 1 / 330) return 'sleep';
	if (drinksNow(g, k)) return 'drink';
	// Beer makes laughers: hardly one of the first litre, every fifth of the third.
	if (!g.child && luck(g.seed, k, 72) < 0.05 + 0.15 * merryOf(g.seed, hour)) return 'laugh';
	const some = 3 + Math.floor(luck(g.seed, 43) * 4);
	const roll = luck(g.seed, Math.floor((k + luck(g.seed, 44) * some) / some), 45);
	const meal = hour < 14.5 || (hour > 17.5 && hour < 20) ? 0.2 : 0.07;
	if (roll < meal) return 'eat';
	if (roll < 0.4) return 'talk';
	if (roll < 0.62) return g.child ? 'listen' : 'hold';
	return roll < 0.68 ? 'cheek' : 'listen';
}
function upThere(g: Guest, k: number, scene: Scene, music: boolean): string {
	if (scene === 'toast') return 'toasts';
	if (drinksNow(g, k)) return 'draught';
	if (!music) {
		// The band rests: applause, a draught, arms round each other until it goes on.
		const roll = luck(g.seed, k, 57);
		return roll < 0.34 ? 'claps' : roll < 0.6 ? 'draught' : 'arms';
	}
	const roll = luck(g.hall * 977 + g.table, Math.floor(k / 6), 46);
	const own = roll * 0.75 + 0.25 * luck(g.seed, Math.floor(k / 6), 47);
	return own < 0.34
		? 'swing'
		: own < 0.52
			? 'sing'
			: own < 0.74
				? 'arms'
				: own < 0.84
					? 'claps'
					: 'dance';
}
function down(g: Guest, k: number, scene: Scene, hour: number): string {
	if (g.child) return alone(g, k, hour);
	if (scene === 'toast' && luck(g.seed, k, 48) < 0.95) return 'toast';
	if (scene === 'laugh') return luck(g.seed, k, 49) < 0.8 ? 'laugh' : 'hold';
	if (scene === 'story') {
		// One tells it, the others lean in.
		const teller = Math.floor(luck(g.table, k, 50) * g.per * 2);
		return g.seat + (g.bench > 0 ? g.per : 0) === teller ? 'tell' : 'listen';
	}
	if (scene === 'sing') {
		const roll = luck(g.hall * 977 + g.table, Math.floor(k / 5), 51);
		return roll < 0.55 ? 'linked' : roll < 0.8 ? 'clap' : 'slap';
	}
	return alone(g, k, hour);
}

/** What a guest does at a second of the hall's own clock. */
export function turnAt(g: Guest, time: number, hour: number): Turn {
	const t = wrap(time, ROUND);
	const turn = turnOf(g, t, hour);
	return { clip: turn.clip, from: turn.from + time - t, to: turn.to + time - t };
}
function turnOf(g: Guest, t: number, hour: number): Turn {
	const up = stands(g, hour);
	const merry = merryAt(hour) / 0.65;
	const start = Math.floor(t / CYCLE) * CYCLE + SIGN * SLOT;
	const music = hour > 11.5 && hour < 22.75;
	const i = Math.floor((t - start) / SLOT);
	if (music && i >= 0 && i < SIGNS && !g.child) {
		const name = i < SIGNS - 1 ? (up ? 'sing' : 'raise') : up ? 'toasts' : 'toast';
		// The first arm goes up at once, the last one after a second.
		const late = i ? 0.12 * luck(g.seed, 52) : 1.1 * luck(g.seed, 53);
		const from = start + i * SLOT + late;
		if (t >= from || i) return { clip: C[name]!, from, to: start + (i + 1) * SLOT };
	}
	const off = luck(g.hall * 977 + g.table, 54) * SLOT;
	const slot = Math.floor((t - off) / SLOT);
	const k = wrap(slot, ROUND / SLOT);
	const singing = music && hour > 16.5 && t - start < 0;
	const scene = sceneOf(g, k, singing, merry);
	const plays = t < start + SIGNS * SLOT;
	const name = up ? upThere(g, k, scene, plays) : down(g, k, scene, hour);
	// People of one table are not one machine.
	const late = scene === 'toast' ? 0.16 * luck(g.seed, k, 55) : luck(g.seed, k, 55);
	return { clip: C[name]!, from: slot * SLOT + off + late, to: (slot + 1) * SLOT + off };
}

/** Draughts in a litre. */
export const GULPS = 22;
/** How full somebody's glass is in a slot, 1 to 0; it only sinks with a draught. */
export function levelOf(g: Guest, t: number, hour: number): number {
	const every = thirst(g.seed);
	const n = Math.floor((wrap(t, ROUND) / SLOT + Math.floor(luck(g.seed, 42) * 97) - 0.5) / every);
	const had = wrap(n + Math.floor(luck(g.seed, 56) * GULPS), GULPS);
	const full = 1 - had / GULPS;
	return hour > LAST + 0.1 ? Math.min(full, Math.max(0.6 - (hour - LAST) * 0.8, 0)) : full;
}

/** The two movements the shader needs to go from one to the other: this one and the next, or the
 * one before and this. */
export type Now = { a: Turn; b: Turn };
export function nowOf(g: Guest, t: number, hour: number): Now {
	const now = turnAt(g, t, hour);
	if (t - now.from < (now.to - now.from) * 0.55)
		return { a: turnAt(g, Math.min(now.from, t) - 1.3, hour), b: now };
	return { a: now, b: turnAt(g, now.to + 1.3, hour) };
}
export { merryAt };
