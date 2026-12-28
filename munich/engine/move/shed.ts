// The garage of whoever moves, with everything in its place: first what one holds or sits in, then
// what waits at the racks, each dressed and numbered.
import { chance } from '../traffic/sim/kinds';
import { BUS_LINES, PLATE_COUNT } from '../traffic/look/paper';
import { clothOf, paintOf } from '../traffic/look/stuff';
import type { Wheels } from './drive';
import type { Garage } from './garage';
import { PLACES } from './inside';
import { MAKES } from './makes';
import { INKS, INSIDE } from './paint';
import { lampsOf, type Stand, type Yard, yardOf } from './yard';

/** Things in the garage that are not parked: what the mover holds or sits in. */
export const HELD = {
	drone: 0,
	seat: 1,
	wheel: 2,
	rider: 4,
	needle: 5,
	palm: 6,
	self: 7,
	inside: 8
} as const;
export const FIRST = HELD.inside + PLACES;
/** Metres up to which a parked thing is drawn, and drawn in full. */
const SEEN = 130;
const FULL = 24;
/** The share that makes a dashboard charcoal and trousers dark, in the traffic's own table. */
const DARK = 0.44;

export class Shed {
	readonly yard: Yard;

	/** The garage has room for FIRST things and one for each stand. */
	constructor(
		readonly garage: Garage,
		readonly stands: Stand[]
	) {
		stands.forEach((s, i) => this.shelve(s, i));
		for (const id of [HELD.palm, HELD.self]) garage.dress(id, clothOf(0.05), DARK);
		for (const id of [HELD.seat, HELD.wheel, HELD.needle]) {
			garage.turn(id, INSIDE, 0, 0, 0);
			garage.write(id, INKS);
			garage.dress(id, clothOf(0.05), DARK);
		}
		garage.write(HELD.rider, INKS);
		garage.dress(HELD.rider, clothOf(0.05), DARK);
		this.yard = yardOf(stands, (i, w, lit) => this.driven(i, w, lit));
	}

	private shelve(s: Stand, i: number): void {
		const { garage } = this;
		const id = FIRST + i;
		garage.place(id, s);
		garage.dress(id, paintOf(chance(i, 5)), chance(i, 6));
		garage.turn(id, 64, chance(i, 7) * 6, s.steer, chance(i, 8) * 6);
		// Buses wait with their line on the board; motorcycles have a plate, and inks for clocks.
		const line = Math.floor(chance(i, 9) * BUS_LINES.length);
		const plate = Math.floor(chance(i, 10) * PLATE_COUNT);
		garage.write(id, s.kind === 'bus' ? garage.line(line) : INKS, plate);
	}

	private driven(i: number, w: Wheels, lit: boolean): void {
		const { garage, stands } = this;
		const { wheels } = MAKES[w.make];
		const roll = (w.run / (wheels === 2 ? 0.33 : 0.48)) % (Math.PI * 2);
		garage.place(FIRST + i, stands[i]!, -w.dip);
		garage.turn(FIRST + i, lampsOf(w, lit), roll, -w.steer, (w.run * 1.25) % (Math.PI * 2));
	}

	/** Draws what is near the eye. `mine` is the one somebody drives, and `own` what it looks like then. */
	show(
		{ x, y, z }: { x: number; y: number; z: number },
		mine: number,
		own: (s: Stand) => string
	): void {
		const { garage, stands } = this;
		for (let i = 0; i < stands.length; i++) {
			const s = stands[i]!;
			const d = Math.hypot(s.x - x, s.y - y, s.z - z);
			const model = i === mine ? own(s) : s.kind;
			garage.show(FIRST + i, d > SEEN ? '' : d > FULL && i !== mine ? `${s.kind} far` : model);
		}
	}
}
