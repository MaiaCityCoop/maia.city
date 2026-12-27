// Guests on the chairs of a yard. A yard is furnished when somebody comes near, so its chairs are
// known only then: whoever furnishes tells them here, and a few people who are kept ready for it
// sit down. Which chair is taken, and by whom, follows from the chair's own place.
import type { Pt } from '../../../city/geo';
import { type Person, someone } from '../../people/crowd';
import { chanceAt } from '../../people/random';
import type { People } from '../../people/table';

/** A chair as somebody sits on it, and its table; `few`: a table of the house, not of a café. */
export type Seat = { x: number; z: number; heading: number; table: Pt; few?: boolean };

/** How many are kept ready, the numbers they are known by, and where they wait. */
export const AWAY = 500_000;
const [READY, FIRST] = [72, 80_000_000] as const;

const told = new WeakMap<object, readonly Seat[]>();
/** Says which chairs stand near the eye in the city of this scene. */
export const tellSeats = (scene: object, seats: readonly Seat[]) => void told.set(scene, seats);

/** Dressed and waiting, far away from every eye. */
export const guests = (): Person[] =>
	Array.from({ length: READY }, (_, n) =>
		someone(FIRST + n, {
			...{ x: AWAY, z: AWAY, doing: n % 5 < 3 ? 'dine' : 'sit' },
			...{ place: 'table', seated: true, rank: 1 }
		})
	);

/** Guests come together: whole tables fill, others stay empty. */
function rankOf({ x, z, table, few }: Seat): number {
	const lot = 0.7 * chanceAt(...table, 81) + 0.3 * chanceAt(x, z, 81);
	return few ? 0.45 + 0.9 * lot : 0.08 + 1.25 * lot;
}

/** Who sits where: each chair asks for the guest of its own number, or the next one free. */
export function seated(seats: readonly Seat[]): (Seat & { rank: number; guest: number })[] {
	const taken = new Set<number>();
	return seats
		.map((s) => ({ ...s, rank: rankOf(s) }))
		.sort((a, b) => a.rank - b.rank)
		.slice(0, READY)
		.map((s) => {
			let guest = Math.floor(chanceAt(s.x, s.z, 82) * READY);
			while (taken.has(guest)) guest = (guest + 1) % READY;
			taken.add(guest);
			return { ...s, guest };
		});
}

export class Guests {
	private seats?: readonly Seat[];
	private readonly first: number;

	constructor(
		private readonly people: People,
		private readonly scene: object
	) {
		this.first = people.list.findIndex((p) => p.seed === FIRST);
	}

	/** Lets them sit down when the chairs near the eye have changed. */
	update(): void {
		const seats = told.get(this.scene);
		if (!seats || seats === this.seats || this.first < 0) return;
		this.seats = seats;
		const { people, first } = this;
		for (let n = 0; n < READY; n++) people.seat(first + n, AWAY, AWAY, 0, 1);
		for (const { x, z, heading, rank, guest } of seated(seats))
			people.seat(first + guest, x, z, heading, rank);
		people.around(first, READY);
	}
}
