// Decides what of the city is near enough to be worth its bytes, and holds the lid on: there is one
// number of bytes on the card and one in arrays for all that streams, and nothing is asked for
// before there is room for it. What is needed least goes first, and whatever goes is replaced by the
// coarse thing that stood there, in the same frame. No three.js in here, so that a gate can walk
// through the city by itself.
import type { Object3D } from 'three';
import { Follower } from './around';
import type { Rung } from '../small';
import { lidOf, POT, STEPS } from './budget';
import {
	type Eye,
	keyOf,
	NOTHING,
	type Part,
	plus,
	type Sheet,
	under,
	type Weight,
	weightOf
} from './contract';
import { Tries } from './lost';
import { fitting, type Wish, wishesOf } from './wishes';

/** Puts an object's lists on the card, unseen; each step says how many bytes went. */
export type Send = (object: Object3D) => Iterator<number>;
export type Limits = Weight & {
	/** Units of the worker that may be on their way at a time: one it works on, and one behind it. */
	asked: number;
	/** Bytes and milliseconds one frame spends on what has come. */
	bytes: number;
	spare: number;
	/** Share of the metres from which on something is worth having. */
	reach?: number;
};
export const LIMITS: Limits = { ...POT, asked: 2, bytes: 1e6, spare: 4 };
/** What a small city may spend (budget.ts, STEPS). */
export const limitsOf = (rung: Rung = 'pocket'): Limits => ({
	...{ ...LIMITS, ...lidOf(rung) },
	reach: STEPS[rung].reach
});

/** Metres one may move, and milliseconds that may pass, before the list is made anew. */
const MOVED = 8;
export const OFTEN = 400;

type State = 'asked' | 'waits' | 'shown';
type Unit = Wish & {
	state: State;
	/** Asked for, but not wanted any more: what comes is thrown away. */
	late?: boolean;
	object?: Object3D;
	sheets?: Sheet[];
	sending?: Iterator<number>;
};

export class Keeper {
	private readonly parts: Part[] = [];
	private readonly units = new Map<string, Unit>();
	private readonly followers = new Map<Part, Follower>();
	/** What did not come: some of it is asked for again, some is gone for good (lost.ts). */
	readonly tries = new Tries();
	private wishes: Wish[] = [];
	private at?: { x: number; z: number; above: number; time: number };
	/** What the followers hold or may ask for next, and all of it together. */
	private readonly asides = new Map<Part, Weight>();
	private aside = NOTHING;
	/** Bytes of all units that are shown, on their way or asked for. */
	taken = NOTHING;
	/** Milliseconds the last frame worked here. */
	took = 0;
	/** The most there ever was, and the longest any frame worked, in milliseconds. */
	readonly worst = { card: 0, page: 0, frame: 0 };

	constructor(
		parts: readonly Part[],
		private readonly send: Send,
		readonly limits: Limits = { ...LIMITS }
	) {
		for (const part of parts) this.add(part);
	}

	add(part: Part): void {
		this.parts.push(part);
		if (part.around) this.followers.set(part, new Follower(part.around, this.send));
		this.again();
	}

	/** Looks anew in the next frame: something else stands in the place of a tile, or does no more. */
	again(): void {
		this.at = undefined;
		for (const it of this.followers.values()) it.again();
	}

	/** Things of this release that no host has any more: the coarse city stays in their place. */
	get lost(): number {
		return this.tries.many;
	}

	/** Bytes that wait on the page for their turn. */
	get waiting(): number {
		let sum = 0;
		for (const { sheets = [] } of this.units.values())
			for (const sheet of sheets) sum += weightOf(sheet);
		return sum;
	}

	/** Whether all that is wanted from here is seen. */
	settled(eye: Eye): boolean {
		return this.wholeTo(Infinity) && [...this.followers.values()].every((it) => it.settled(eye));
	}
	/** The same up to so many metres, as they are counted for a wish. */
	wholeTo(metres: number): boolean {
		return !!this.at && this.wishes.every(({ key, rank }) => rank > metres || this.shows(key));
	}
	/** Whether something is still being built or on its way, wanted or not. */
	get busy(): boolean {
		return [...this.units.values()].some(({ state }) => state !== 'shown');
	}
	shows = (key: string): boolean => this.units.get(key)?.state === 'shown';

	/** One frame's share of the work. */
	update(eye: Eye, now = performance.now()): void {
		const from = performance.now();
		let sent = 0;
		const { bytes, spare } = this.limits;
		const left = () => sent < bytes && performance.now() - from < spare;
		this.aside = NOTHING;
		for (const [part, it] of this.followers) {
			const own = { card: it.aside(eye), page: 0 };
			this.asides.set(part, own);
			this.aside = plus(this.aside, own);
		}
		this.plan(eye, now);
		this.drop();
		for (const it of this.followers.values()) sent += it.update(eye, left, now);
		this.card(left, (n) => (sent += n));
		this.ask(now);
		const { worst } = this;
		const all = plus(this.wanted, this.aside);
		[worst.card, worst.page] = [Math.max(worst.card, all.card), Math.max(worst.page, all.page)];
		this.took = performance.now() - from;
		worst.frame = Math.max(worst.frame, this.took);
	}

	/** What is taken without what comes too late: that never gets to the card. */
	private get wanted(): Weight {
		let sum = this.taken;
		for (const { late, weight } of this.units.values()) if (late) sum = plus(sum, weight, -1);
		return sum;
	}

	private plan(eye: Eye, time: number): void {
		const { at, limits, aside } = this;
		// Whoever comes down from the roofs needs room for the relief at once, not in a moment.
		if (at && under(plus(this.wanted, aside), limits)) {
			const moved = Math.hypot(eye.x - at.x, eye.z - at.z, eye.above - at.above);
			if (moved < MOVED + eye.above * 0.02 && time - at.time < OFTEN) return;
		}
		this.at = { x: eye.x, z: eye.z, above: eye.above, time };
		const held = (key: string) => this.units.has(key) && !this.units.get(key)!.late;
		const all = wishesOf(this.parts, eye, held, limits.reach);
		const worth = all.filter(({ key }) => !this.tries.lost(key));
		this.wishes = fitting(worth, limits, this.asides);
		for (const { key, rank } of this.wishes) {
			const unit = this.units.get(key);
			if (unit) unit.rank = rank;
		}
	}

	/** Lets go of all that is not wanted, what stands on something else before it. */
	private drop(): void {
		const wanted = new Set(this.wishes.map(({ key }) => key));
		const going = [...this.units.values()].filter(({ key }) => !wanted.has(key));
		for (const unit of going.sort((a, b) => Number(!!b.kind.on) - Number(!!a.kind.on))) {
			unit.late = true;
			if (unit.state !== 'asked') this.letGo(unit);
		}
		for (const { key, part } of this.wishes) {
			const unit = this.units.get(key);
			// Half a thing of the page's own that was given up is not taken up again, but begun anew.
			if (unit && !(part.here && unit.state === 'asked')) unit.late = false;
		}
	}

	private letGo(unit: Unit): void {
		const { part, note, kind, object } = unit;
		this.units.delete(unit.key);
		this.taken = plus(this.taken, unit.weight, -1);
		if (object) part.gone(note.id, kind.name, object, unit.state === 'shown');
		else if (unit.sheets) part.refused?.(unit.sheets);
	}

	/** The unit this one stands on; undefined if it needs none. */
	private under({ part, note, kind }: Wish): string | undefined {
		return kind.on && keyOf(note.id, `${part.name} ${kind.on}`);
	}

	private ask(now: number): void {
		// The worker and the page each work on their own; neither waits for the other.
		const coming = { worker: 0, page: 0 };
		const whose = ({ part }: Wish) => (part.here ? 'page' : 'worker');
		for (const unit of this.units.values()) if (unit.state !== 'shown') coming[whose(unit)]++;
		for (const wish of this.wishes) {
			if (this.units.has(wish.key) || !this.tries.may(wish.key, now)) continue;
			if (coming[whose(wish)] >= (wish.part.here ? 1 : this.limits.asked)) continue;
			const on = this.under(wish);
			if (on && !this.units.has(on)) continue;
			// Room comes first: as long as something late holds it, nobody else gets it.
			if (!under(plus(plus(this.taken, this.aside), wish.weight), this.limits)) return;
			const unit: Unit = { ...wish, state: 'asked' };
			this.units.set(unit.key, unit);
			this.taken = plus(this.taken, unit.weight);
			coming[whose(unit)]++;
			void this.fetch(unit, now);
		}
	}

	private async fetch(unit: Unit, now: number): Promise<void> {
		try {
			const made = await unit.part.build(unit.note.id, unit.kind.name, () => !unit.late);
			if (Array.isArray(made)) unit.sheets = made;
			// Whoever builds here and was told to stop has cleared up already.
			else if (!unit.late) unit.object = made;
			unit.state = 'waits';
			this.tries.came(unit.key);
			if (unit.late) this.letGo(unit);
		} catch (why) {
			this.units.delete(unit.key);
			this.taken = plus(this.taken, unit.weight, -1);
			this.tries.missed(unit.key, why, now);
			// Whatever cannot come leaves its room to the rest at once.
			if (this.tries.lost(unit.key)) this.at = undefined;
			// A net that is gone comes back; a thing that cannot be built somebody has to hear of.
			if (unit.part.here && !unit.late) console.error(`no ${unit.key}`, why);
		}
	}

	/** Sends what has come, the most needed first, and shows whatever is whole. */
	private card(left: () => boolean, went: (bytes: number) => void): void {
		const row = [...this.units.values()].filter(({ state }) => state === 'waits');
		for (const unit of row.sort((a, b) => a.rank - b.rank)) {
			const { part, note, kind } = unit;
			const on = this.under(unit);
			if (on && !this.units.has(on)) this.letGo(unit);
			if (on && !this.shows(on)) continue;
			if (!left()) return;
			if (!unit.object) {
				const skins = unit.sheets!.reduce((n, { skins }) => n + (skins?.words.byteLength ?? 0), 0);
				unit.object = part.dress!(kind.name, unit.sheets!, note.id);
				unit.sheets = undefined;
				unit.sending = this.send(unit.object);
				went(skins);
			}
			let step = unit.sending?.next();
			while (step && !step.done) {
				went(step.value);
				if (!left()) return;
				step = unit.sending!.next();
			}
			unit.sending = undefined;
			unit.state = 'shown';
			part.shown(note.id, kind.name, unit.object);
		}
	}

	dispose(): void {
		for (const it of this.followers.values()) it.drop();
		for (const unit of [...this.units.values()]) {
			unit.late = true;
			if (unit.state !== 'asked') this.letGo(unit);
		}
		this.wishes = [];
	}
}
