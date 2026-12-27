// The sources that last. Each has a ring of its own in which its sound travels: the ears read it as
// much later as the way is long, so distance, direction and the falling pitch of whatever drives
// past all come from the same metres.
import type { Heard, Rows } from './rows';
import type { Ears, Pen, Tools } from './tools';
import type { Voice } from './voices/case';

type Slot = {
	id: number;
	kind: number;
	voice: Voice;
	ring: Float32Array;
	pen: Pen;
	/** What was told last, and what it glides to. */
	was: Float32Array;
	now: Float32Array;
	goal: Float32Array;
	/** 0 silent, 1 there. It comes and goes within one glide. */
	there: number;
	meant: number;
	/** Samples that its own clock is behind the listener's, see `play`. */
	early: number;
	ears: Ears;
	old: Ears;
	dull: number[];
	params: Float64Array;
};
type Wide = { wide: number; at: Record<string, number> };

/** The ring a lasting sound is written into and read from, as late as it is far. */
export function rings(k: Tools) {
	const { pole, newEars } = k;
	const SIZE = 1 << 17;
	const MASK = SIZE - 1;
	/** Samples a sound may be on its way at most: eight tenths of a second. */
	const LATEST = 38000;
	const penOf = (ring: Float32Array): Pen => ({
		put(at, wave, n, gain) {
			const most = Math.min(n, SIZE - LATEST - 2048);
			for (let i = 0; i < most; i++) ring[(at + i) & MASK]! += wave[i]! * gain;
		}
	});
	const listen = (
		{ ring, old, ears, dull }: Slot,
		out: readonly Float32Array[],
		at: number,
		n: number
	) => {
		const taps = [
			[old.left, ears.left, old.lateL, ears.lateL, ears.cutL],
			[old.right, ears.right, old.lateR, ears.lateR, ears.cutR],
			[old.room, ears.room, old.lateL, ears.lateL, ears.cut]
		] as const;
		for (let e = 0; e < 3; e++) {
			const [g0, g1, l0, l1, cut] = taps[e]!;
			const to = out[e]!;
			const p = pole(cut);
			const [dg, dl] = [(g1 - g0) / n, (Math.min(l1, LATEST) - Math.min(l0, LATEST)) / n];
			let [y, g, late] = [dull[e]!, g0, Math.min(l0, LATEST)];
			// While neither moves, the share between two samples stays what it was.
			const still = Math.abs(dl) * n < 1e-3;
			let j = Math.floor(at - late);
			let f = at - late - j;
			for (let i = 0; i < n; i++) {
				const x = ring[j & MASK]!;
				y += p * (x + (ring[(j + 1) & MASK]! - x) * f - y);
				to[i]! += y * g;
				g += dg;
				if (still) {
					j++;
					continue;
				}
				late += dl;
				const s = at + i + 1 - late;
				j = Math.floor(s);
				f = s - j;
			}
			dull[e] = y;
		}
		// What the ears have passed is wiped, so that the ring can be written again.
		for (let i = 0; i < n; i++) ring[(at + i - LATEST - 1024) & MASK] = 0;
	};
	const newRing = () => new Float32Array(SIZE);
	const newSlot = (
		id: number,
		kind: number,
		make: (id: number) => Voice,
		ring: Float32Array,
		wide: number
	): Slot => {
		return {
			...{ id, kind, ring, voice: make(id), pen: penOf(ring) },
			...{ was: new Float32Array(wide), now: new Float32Array(wide), goal: new Float32Array(wide) },
			...{ there: 0, meant: 1, early: 0, ears: newEars(), old: newEars(), dull: [0, 0, 0] },
			params: new Float64Array(12)
		};
	};
	return { listen, newRing, newSlot };
}

/** What a source tells of the way it has gone, and how to put that back in time. */
export function ways(k: Tools) {
	/** Where each kind keeps the way it has gone; a thunder keeps its age instead. */
	const WAY: Partial<Record<Heard, 'a' | 'b' | 'e' | 'f'>> = {
		...{ case: 'b', tram: 'e', train: 'e', thunder: 'a', car: 'f', bus: 'f', bike: 'f' }
	};
	/** And where that stands among a voice's params, at the beginning and at the end of a block. */
	const PLACE = { a: [0, 5], b: [1, 6], e: [4, 9], f: [10, 11] } as const;
	/** What a new source says of its way is true at the end of the word, not where it begins. */
	const backUp = ({ now, was }: Slot, kind: Heard, at: Wide['at'], span: number) => {
		const way = WAY[kind];
		if (way) now[at[way]!]! -= (way === 'a' ? 1 : now[at.a!]!) * span;
		was.set(now);
	};
	/** Puts what was told about now back to what was true so many samples ago. */
	const earlier = (p: Float64Array, kind: Heard, then: number, now: number) => {
		const way = WAY[kind];
		if (!way || !then) return;
		const [from, to] = PLACE[way];
		const [v0, v1] = way === 'a' ? [1, 1] : [p[0]!, p[5]!];
		p[from]! -= (v0 * then) / k.rate;
		p[to]! -= (v1 * now) / k.rate;
	};
	/** How late the farther ear hears a source that is just beginning to be heard. */
	const lateness = ({ ears }: Slot) =>
		Math.min(Math.ceil(Math.max(ears.lateL, ears.lateR)) + 2, 38000);
	/** Glides to what was told last; `params` gets where its numbers stood before and where after. */
	const glide = ({ params, now, was, goal }: Slot, at: Wide['at'], share: number) => {
		const note = (from: number, f: number) => {
			for (let i = 0; i < 4; i++) params[from + i] = now[at.a! + i]!;
			params[from + 4] = now[at.e!]!;
			params[f] = now[at.f!]!;
		};
		note(0, 10);
		for (let i = 0; i < now.length; i++) now[i] = was[i]! + (goal[i]! - was[i]!) * share;
		note(5, 11);
	};
	return { backUp, earlier, lateness, glide };
}

export function slots(
	k: Tools &
		ReturnType<typeof rings> &
		ReturnType<typeof ways> & {
			rows: Rows;
			layout: Wide;
			kinds: readonly Heard[];
			voices: Partial<Record<Heard, (id: number) => Voice>>;
		}
) {
	const { rate, hear, loud, rows, kinds, voices } = k;
	const { listen, newRing, newSlot, backUp, earlier, lateness, glide } = k;
	const { wide, at: A } = k.layout;
	const levelOf = (kind: Heard) => rows.level[kind] + rows.trim[kind];
	const [all, spare]: [Map<number, Slot>, Float32Array[]] = [new Map(), []];
	const fresher = (row: Float32Array, make: (id: number) => Voice) =>
		newSlot(row[A.id!]!, row[A.kind!]!, make, spare.pop()?.fill(0) ?? newRing(), wide);
	/**
	 * Takes the newest list, true in `span` seconds; `fresh` means nothing was heard before, so
	 * nothing has to swell.
	 */
	const tell = (list: Float32Array, count: number, span: number, fresh: boolean): void => {
		if (fresh) drop();
		for (const slot of all.values()) slot.meant = 0;
		for (let i = 0; i < count; i++) {
			const row = list.subarray(i * wide, i * wide + wide);
			const make = voices[kinds[row[A.kind!]!]!];
			if (!make) continue;
			const id = row[A.id!]! * 32 + row[A.kind!]!;
			let slot = all.get(id);
			if (!slot) {
				all.set(id, (slot = fresher(row, make)));
				slot.now.set(row);
				backUp(slot, kinds[slot.kind]!, A, span);
				if (fresh) slot.there = 1;
				place(slot, slot.ears);
				slot.early = lateness(slot);
			}
			slot.meant = 1;
			slot.was.set(slot.now);
			slot.goal.set(row);
		}
	};
	const place = (slot: Slot, out: Ears) => {
		const p = slot.now;
		hear(p[A.right!]!, p[A.up!]!, p[A.ahead!]!, p[A.behind!]!, out);
		const gain = slot.there * loud(levelOf(kinds[slot.kind]!) + p[A.louder!]!);
		for (const side of ['left', 'right', 'room'] as const) out[side] *= gain;
	};
	/**
	 * Adds these samples of every source to both ears and to the room. A source that is new to the
	 * ears sounded long before: what they hear of it now left it when its way was still ahead. So a
	 * new one begins as much earlier as it is far, and catches up half as fast again as time runs.
	 */
	const play = (out: readonly Float32Array[], at: number, n: number, share: number): void => {
		for (const [key, slot] of all) {
			glide(slot, A, share);
			const { params, early } = slot;
			slot.early = Math.max(early - (n >> 1), 0);
			earlier(params, kinds[slot.kind]!, early, slot.early);
			slot.voice.play(slot.pen, at - early, n + early - slot.early, params);
			[slot.old, slot.ears] = [slot.ears, slot.old];
			slot.there +=
				Math.sign(slot.meant - slot.there) *
				Math.min((8 * n) / rate, Math.abs(slot.meant - slot.there));
			place(slot, slot.ears);
			listen(slot, out, at, n);
			if (!slot.meant && slot.there <= 0) {
				all.delete(key);
				spare.push(slot.ring);
			}
		}
	};
	const drop = () => {
		for (const { ring } of all.values()) spare.push(ring);
		all.clear();
	};
	return { levelOf, slots: { tell, play, size: () => all.size } };
}
export type Slots = ReturnType<typeof slots>;
