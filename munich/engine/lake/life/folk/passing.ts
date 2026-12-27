// Nobody on a round goes through anybody else: all keep to the right, whoever is faster passes on
// the inside, and all of one lane go at one pace, one party behind the other.
import type { Person } from '../../../people/crowd';

/** Somebody on a round. Who wears something of their own there runs, or rides. */
type Goer = { person: Person; wears?: unknown; rides?: number };

/** Metres to the right of the middle whoever is fast goes. */
const FAST = 0.24;
/** Metres between two parties of one lane, on foot and on wheels; between two who run together. */
const [BEHIND, WHEELS, TWOS] = [1.9, 3.4, 1.2] as const;
const SHIFTS = [0, 1, -1, 2, -2, 3, -3, 4.5, -4.5, 6, -6, 8, -8] as const;

/** The same people, each party moved a few steps until nobody of its lane is in it; the seed tells
 * a party, eight numbers for up to eight of them. Whoever finds no room stays at home. */
export function passing<G extends Goer>(all: readonly G[]): G[] {
	const lanes = new Map<string, number[]>();
	const out: G[] = [];
	let [party, shift] = [-1, 0];
	for (const guest of all) {
		const { person, rides, wears } = guest;
		const { loop, seed, start } = person;
		if (!loop) continue;
		const fast = rides !== undefined || wears !== undefined;
		if (Math.floor(seed / 8) !== party) {
			party = Math.floor(seed / 8);
			// Lanes that begin at the same place of the table are the same way.
			const lane = `${loop.start} ${fast}`;
			const others = lanes.get(lane) ?? [];
			lanes.set(lane, others);
			const long = loop.count * loop.step;
			const least = fast ? WHEELS : BEHIND;
			const free = (by: number) =>
				others.every((o) => {
					const off = Math.abs(o - start - by) % long;
					return Math.min(off, long - off) >= least;
				});
			shift = SHIFTS.find(free) ?? Number.NaN;
			if (!Number.isNaN(shift)) others.push(start + shift);
		}
		if (Number.isNaN(shift)) continue;
		const side = fast ? FAST : 0.41 + person.side * 0.65;
		const behind = fast && seed % 8 ? TWOS : 0;
		out.push({ ...guest, person: { ...person, side, start: start + shift + behind } });
	}
	return out;
}
