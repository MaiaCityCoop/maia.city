// The press in the main streets. A quarter of those who walk there are everywhere along the street;
// the rest go along with whoever looks: a street's pattern of people repeats itself every so many
// metres, and of the many repeats only the one round the eye is full. Nobody jumps: who falls behind
// comes in again at the far end of the pattern, where the heads have long closed into one band.
import type { Person } from '../../people/crowd';
import type { Loop } from '../../people/loops';
import { PER_PERSON } from '../../people/people-glsl';
import type { People, Place } from '../../people/table';
import { toField } from '../site';

/** One side of a stream: where on its loop it begins, how long it is, where it runs. */
export type Side = {
	loop: Loop;
	/** Metres after which the pattern of people begins anew. */
	span: number;
	starts: number;
	long: number;
	/** A point of the field at the side's beginning, and the way people go from there. */
	from: readonly [number, number];
	way: readonly [number, number];
};
/** Somebody of the full pattern, and where on the loop they are at second nought. */
export type Extra = { who: Person; side: Side; phase: number };

/** Metres within which nobody on their feet stands before the eye; the shader fades them before. */
const TOUCHING = 3.3;
/** They dissolve from here on; in a still picture they are left out as soon as that begins. */
const FADING = 3.36;
const AROUND = 6;
/** Seconds between two looks at who comes near, and between two writings of the table. */
const [ASK, WRITE] = [0.12, 0.22];
const mod = (v: number, by: number) => v - Math.floor(v / by) * by;

export class Press {
	private readonly extras: (Extra & { i: number; round: number })[] = [];
	/** 1: outside its street; 2: too near. */
	private readonly gone: Uint8Array;
	private near: number[] = [];
	private asked = -9;
	private written = -9;
	private late = false;
	/** The time of the picture before this one. */
	private last = -9;
	private readonly place: Place = { x: 0, y: 0, z: 0, heading: 0 };

	constructor(
		private readonly people: People,
		extras: readonly Extra[]
	) {
		const at = new Map(people.list.map((p, i) => [p, i]));
		for (const e of extras) this.extras.push({ ...e, i: at.get(e.who)!, round: 0 });
		this.gone = new Uint8Array(people.list.length);
		const own = people.rank;
		people.rank = (i) => (this.gone[i] ? 9 : own(i));
	}

	/** Puts everybody where they belong for an eye at x, z; a cut writes the table at once. */
	follow(x: number, z: number, time: number, above: number, cut: boolean): void {
		const [a, b] = toField(x, z);
		for (const e of this.extras) this.along(e, a, b, time);
		this.clear(x, z, time, above, cut);
		if (!this.late) return;
		// While time stands still, as in a photograph or after a jump, waiting would never end.
		const since = time - this.written;
		if (!cut && since > 0 && since < WRITE) return;
		this.written = time;
		this.late = false;
		this.people.texture.needsUpdate = true;
	}

	private along(e: Press['extras'][number], a: number, b: number, time: number): void {
		const { loop, span, starts, long, from, way } = e.side;
		const eye = (a - from[0]) * way[0] + (b - from[1]) * way[1];
		const low = starts + Math.min(Math.max(eye, span / 2), long - span / 2) - span / 2;
		const now = e.phase + loop.pace * time;
		const at = low + mod(now - low, span);
		this.gone[e.i] = at < starts || at > starts + long ? 1 : 0;
		const rounds = Math.round((loop.count * loop.step) / span);
		const round = mod(Math.round((at - now) / span), rounds);
		if (round === e.round) return;
		e.round = round;
		this.people.rows[e.i * PER_PERSON * 4 + 3] = e.phase + round * span;
		this.late = true;
	}

	/** Nobody walks through the eye, or fills the picture with the back of a head. */
	private clear(x: number, z: number, time: number, above: number, cut: boolean): void {
		const { people, gone, place } = this;
		const off = (i: number) => {
			people.whereIs(i, time, place);
			return Math.hypot(place.x - x, place.z - z);
		};
		for (const i of this.near) if (gone[i] === 2) gone[i] = 0;
		if (above > 9) this.near.length = 0;
		else if (cut || Math.abs(time - this.asked) > ASK) {
			this.asked = time;
			this.near = [];
			for (const { from, to, minX, maxX, minZ, maxZ } of people.blocks) {
				if (x < minX - AROUND || x > maxX + AROUND) continue;
				if (z < minZ - AROUND || z > maxZ + AROUND) continue;
				for (let i = from; i < to; i++)
					if (!people.list[i]!.seated && off(i) < AROUND) this.near.push(i);
			}
		}
		const least = cut || time === this.last ? FADING : TOUCHING;
		for (const i of this.near) if (!gone[i] && off(i) < least) gone[i] = 2;
		this.last = time;
	}
}
