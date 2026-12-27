// Every train under the city at any second, both ways, from nothing but that second and the hour:
// the same second gives the same trains. Each is one of the day's timetable: it leaves its track's
// anchor station at that second of the hour. The city's clock may stand still while its trains
// run, so the trains of an hour come round again every hour. Nothing is allocated once it stands.
import { railOf, type Track, type Ways } from './data';
import { hourOf, type LineName, ROUND, type Slot, type Timetable } from './lines';
import { type Halt, Motion } from './motion';
import type { Rail } from './plan';

export type Side = 'left' | 'right';
export type Train = {
	/** Place of its track in Ways.tracks. */
	track: number;
	/** Its number in the day's timetable and the round it belongs to: together its name. */
	slot: number;
	turn: number;
	line: LineName;
	to: string;
	/** The row of its sign on the picture of all signs. */
	goal: number;
	/** The first and the last of the track's halts it stops at. */
	first: number;
	last: number;
	/** The second at which it came onto its track. */
	start: number;
	/** Seconds since it came onto its track, metres along it to the train's middle, and speed. */
	age: number;
	at: number;
	speed: number;
	/** Metres of train, and rigid cars. */
	long: number;
	/** The stop it stands at or goes to next, by its place in the track's halts; -1 past the last. */
	halt: number;
	/** 0 shut, 1 open. */
	left: number;
	right: number;
};

const blank = (): Train => ({
	...{ track: 0, slot: 0, turn: 0, line: '', to: '', goal: 0, first: 0, last: 0 },
	...{ start: 0, age: 0, at: 0, speed: 0, long: 0, halt: -1, left: 0, right: 0 }
});

/** Lengths: six cars of the U-Bahn; an S-Bahn of three units in the rush, of two at other hours. */
export const LONG = { u: 115.06, s3: 202.2, s2: 134.8 } as const;

/** Seconds after the wheels stand still until the doors move, and what they need to open. */
const OPENS = 1.9;
const TAKES = 2.2;
/** Where a train has platforms on both sides, the ones for getting in open this much later. */
const LATER = 4;
/** The warning sounds, then the doors shut, all before the train leaves. */
export const WARNS = 6.5;
export const SHUTS = 4.6;
const CLOSING = 2.8;

const ease = (t: number) => {
	const u = Math.min(Math.max(t, 0), 1);
	return u * u * (3 - 2 * u);
};

/** How far the doors stand open, `t` seconds after the train's start, at one of its halts. */
export function doorsAt({ arrives, leaves }: Halt, t: number, later = false): number {
	const open = ease((t - arrives - OPENS - (later ? LATER : 0)) / TAKES);
	return Math.min(open, 1 - ease((t - leaves + SHUTS) / CLOSING));
}

/**
 * A train that begins or ends at a station of the track comes out of the dark this many seconds
 * before it, or goes on into it: where the sidings lie the map does not say.
 */
const [COMES, GOES] = [30, 28];

type Run = {
	track: Track;
	motion: Motion;
	timetable: Timetable;
	/** Seconds from its start until a train leaves the anchor station. */
	anchor: number;
	rails: (Rail | undefined)[];
};

export class Trains {
	readonly runs: Run[];
	/** The trains of the last call to `to`; only the first `count` are meant. */
	readonly list: Train[] = Array.from({ length: 120 }, blank);
	count = 0;

	constructor(readonly ways: Ways) {
		this.runs = ways.tracks.map((track, i): Run => {
			const motion = new Motion(track.system, track.stops, track.line.length);
			const timetable = ways.timetables[i]!;
			const anchor = motion.halts.find((h) => h.station === timetable.anchor)!.leaves;
			const rails = track.stops.map(({ station }) => railOf(ways, track, station));
			return { track, motion, timetable, anchor, rails };
		});
	}

	/** Seconds of its run between which a train is on the track. */
	life(track: number, first: number, last: number): readonly [number, number] {
		const { halts, lasts } = this.runs[track]!.motion;
		LIFE[0] = first ? halts[first]!.arrives - COMES : 0;
		LIFE[1] = last < halts.length - 1 ? halts[last]!.leaves + GOES : lasts;
		return LIFE;
	}

	/** Works out where every train is. */
	to(time: number, hour: number): this {
		this.count = 0;
		const h = hourOf(hour);
		for (let track = 0; track < this.runs.length; track++) {
			const { timetable, anchor } = this.runs[track]!;
			for (const slot of timetable.hours[h]!) {
				const [from, until] = this.life(track, slot.first, slot.last);
				const start = slot.at - anchor;
				// The first round whose train has not yet left the track.
				let turn = Math.ceil((time - start - until) / ROUND);
				for (; start + turn * ROUND + from <= time; turn++) {
					const train = this.list[this.count];
					if (!train) return this;
					this.count++;
					this.set(train, track, slot, h);
					train.turn = turn;
					train.start = start + turn * ROUND;
					this.move(train, time - train.start);
				}
			}
		}
		return this;
	}

	private set(out: Train, track: number, slot: Slot, hour: number): void {
		out.track = track;
		out.slot = slot.id;
		out.line = slot.line;
		out.to = slot.to;
		out.goal = slot.goal;
		out.first = slot.first;
		out.last = slot.last;
		const { system } = this.runs[track]!.track;
		out.long = system === 'u' ? LONG.u : inRush(hour) ? LONG.s3 : LONG.s2;
	}

	/** Moves one train to a second of its own run; for whoever sits in it. */
	move(out: Train, age: number): Train {
		const { motion, rails } = this.runs[out.track]!;
		out.age = age;
		out.at = motion.where(age);
		out.speed = motion.fast(age);
		out.left = out.right = 0;
		out.halt = -1;
		const { halts } = motion;
		for (let i = 0; i <= out.last; i++) {
			const halt = halts[i]!;
			if (age > halt.leaves) continue;
			out.halt = i;
			if (age < halt.arrives) return out;
			const rail = rails[i];
			if (!rail) return out;
			if (rail.left) out.left = doorsAt(halt, age, rail.out === 'right' && rail.right);
			if (rail.right) out.right = doorsAt(halt, age, rail.out === 'left' && rail.left);
			return out;
		}
		return out;
	}

	/** The second at or after `from` when the next train comes to a stand at a station. */
	next(track: string, station: string, from: number, hour: number, line?: LineName): number {
		const run = this.runs.find((r) => r.track.name === track);
		const k = run?.motion.halts.findIndex((h) => h.station === station) ?? -1;
		if (!run || k < 0) throw new Error(`no track ${track} at ${station}`);
		let best = Infinity;
		for (const slot of run.timetable.hours[hourOf(hour)]!) {
			if ((line && slot.line !== line) || k < slot.first || k > slot.last) continue;
			const first = slot.at - run.anchor + run.motion.halts[k]!.arrives;
			best = Math.min(best, first + Math.ceil((from - first) / ROUND) * ROUND);
		}
		return best;
	}
}
const LIFE: [number, number] = [0, 0];

/**
 * In the rush the S-Bahn runs with all it has: three units, two at other hours. No file tells the
 * length of a train, so this is assumed.
 */
export const inRush = (h: number) => (h >= 6 && h < 9) || (h >= 15 && h < 19);

/** One line of a departure board. */
export type Departure = { line: LineName; to: string; seconds: number };

/**
 * The next trains to leave a station from one platform's edge, soonest first: of one track, or of
 * several that share its rails. Trains that end here are not told. Allocates, so not every frame.
 */
export function departures(
	trains: Trains,
	tracks: string | readonly string[],
	station: string,
	time: number,
	hour: number,
	most = 4
): Departure[] {
	const list: Departure[] = [];
	for (const { track, motion, timetable, anchor } of trains.runs) {
		const asked = (name = '') =>
			tracks === name || (typeof tracks !== 'string' && tracks.includes(name));
		if (!asked(track.name) && !asked(track.along)) continue;
		const k = motion.halts.findIndex((h) => h.station === station);
		if (k < 0) continue;
		const { leaves } = motion.halts[k]!;
		for (const slot of timetable.hours[hourOf(hour)]!) {
			const goesOn = slot.parts || slot.last === motion.halts.length - 1;
			if (k < slot.first || k >= slot.last + (goesOn ? 1 : 0)) continue;
			const goes = slot.at - anchor + (leaves - SHUTS);
			const wait = (((goes - time) % ROUND) + ROUND) % ROUND;
			list.push({ line: slot.line, to: slot.to, seconds: wait });
		}
	}
	return list.sort((a, b) => a.seconds - b.seconds).slice(0, most);
}
