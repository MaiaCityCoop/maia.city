// Every train under the city at any second, both ways, from nothing but that second and the hour:
// the same second gives the same trains. Nothing is allocated once the class stands.
import type { Track, Ways } from './data';
import { type LineName, runs, type Slot, TIMETABLE, type Timetable } from './lines';
import { type Halt, Motion } from './motion';
import type { Rail } from './plan';

export type Side = 'left' | 'right';
export type Train = {
	/** Place of its track in Ways.tracks. */
	track: number;
	/** Its slot in the timetable and the round it belongs to: together its name. */
	slot: number;
	turn: number;
	line: LineName;
	to: string;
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
	...{ track: 0, slot: 0, turn: 0, line: 'U1' as LineName, to: '', age: 0, at: 0, speed: 0 },
	...{ long: 0, halt: -1, left: 0, right: 0 }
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
const SHUTS = 4.6;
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

type Run = {
	track: Track;
	motion: Motion;
	timetable: Timetable;
	/** Seconds from its start until a train reaches the anchor station. */
	anchor: number;
	rails: (Rail | undefined)[];
};

export class Trains {
	readonly runs: Run[];
	/** The trains of the last call to `to`; only the first `count` are meant. */
	readonly list: Train[] = Array.from({ length: 120 }, blank);
	count = 0;

	constructor(readonly ways: Ways) {
		this.runs = ways.tracks.map((track): Run => {
			const motion = new Motion(track.system, track.stops, track.line.length);
			const timetable = TIMETABLE[track.name]!;
			const anchor = motion.halts.find((h) => h.station === timetable.anchor)!.arrives;
			const rails = track.stops.map(({ station }) =>
				ways.halls.find((h) => h.place === station)?.rails.find((r) => r.track === track.name)
			);
			return { track, motion, timetable, anchor, rails };
		});
	}

	/** Works out where every train is. */
	to(time: number, hour: number): this {
		this.count = 0;
		this.runs.forEach(({ timetable, anchor, motion }, track) => {
			for (let s = 0; s < timetable.slots.length; s++) {
				const slot = timetable.slots[s]!;
				// The first round whose train has not yet left the track.
				const start = slot.at - anchor;
				let turn = Math.ceil((time - start - motion.lasts) / timetable.round);
				for (; start + turn * timetable.round <= time; turn++) {
					const age = time - start - turn * timetable.round;
					if (!runs(slot, hour + (anchor - age) / 3600)) continue;
					const train = this.list[this.count];
					if (!train) return;
					this.set(train, track, s, turn, age, hour);
					this.count++;
				}
			}
		});
		return this;
	}

	private set(out: Train, track: number, s: number, turn: number, age: number, hour: number): void {
		const { timetable, anchor, track: own } = this.runs[track]!;
		const slot: Slot = timetable.slots[s]!;
		out.track = track;
		out.slot = s;
		out.turn = turn;
		out.line = slot.line;
		out.to = slot.to;
		// In the rush the S-Bahn runs with all it has.
		const full = own.system === 's' && rush(hour + (anchor - age) / 3600);
		out.long = own.system === 'u' ? LONG.u : full ? LONG.s3 : LONG.s2;
		this.move(out, age);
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
		for (let i = 0; i < halts.length; i++) {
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
		const halt = run?.motion.halts.find((h) => h.station === station);
		if (!run || !halt) throw new Error(`no track ${track} at ${station}`);
		let best = Infinity;
		for (const slot of run.timetable.slots) {
			if ((line && slot.line !== line) || !runs(slot, hour)) continue;
			const { round } = run.timetable;
			const first = slot.at - run.anchor + halt.arrives;
			best = Math.min(best, first + Math.ceil((from - first) / round) * round);
		}
		return best;
	}
}

const rush = (hour: number) => runs({ line: 'S1', to: '', at: 0, when: 'rush' }, hour);

/** One line of a departure board. */
export type Departure = { line: LineName; to: string; seconds: number };

/** The next trains to leave a station on one track, soonest first; allocates, so not every frame. */
export function departures(
	trains: Trains,
	track: string,
	station: string,
	time: number,
	hour: number,
	most = 4
): Departure[] {
	const { motion, timetable, anchor } = trains.runs.find((r) => r.track.name === track)!;
	const { leaves } = motion.halts.find((h) => h.station === station)!;
	const list: Departure[] = [];
	for (const slot of timetable.slots) {
		if (!runs(slot, hour)) continue;
		const goes = slot.at - anchor + (leaves - SHUTS);
		const wait = (((goes - time) % timetable.round) + timetable.round) % timetable.round;
		for (let k = 0; k < 2; k++)
			list.push({ line: slot.line, to: slot.to, seconds: wait + k * timetable.round });
	}
	return list.sort((a, b) => a.seconds - b.seconds).slice(0, most);
}
