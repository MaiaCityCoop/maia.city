// What hands and feet do in each kind of seat: on the oars, on the pedals, at the edge of a boat,
// around the waist of whoever rides in front. Everything is told in the frame of the vehicle, where
// its own drawing has the thing. A new kind of vehicle needs one more line in the table, or none.
import { halfAt, BOW, sheerAt, STERN } from '../../play/boats/model/lines';
import { CRANK, TILLER } from '../../play/boats/model/pedalboat';
import { HOLD, onOar } from '../../play/boats/ride/strokes';
import type { Passenger } from '../aboard';
import type { Place } from '../offer';
import type { Doing, Does, Grasp } from './doing';

export type Foot3 = [left: number, up: number, ahead: number];
/** The parts of a boat that hands and feet move. */
type Worked = {
	oars?: readonly [Oar, Oar];
	crank?: number;
	rudder?: number;
};
type Oar = { sweep: number; dip: number; flat: number };
/** Fills in seat, feet and hands. `feet` is written into and handed on when it is used. */
export type Manner = (d: Doing, place: Place, p: Passenger, time: number, feet: Feet) => void;
export type Feet = [Foot3, Foot3];

export function grasp(
	g: Grasp,
	does: Does,
	id: number,
	at: readonly [number, number, number],
	way: readonly [number, number, number],
	thick = 0
): void {
	g.does = does;
	g.id = id;
	g.thick = thick;
	for (let k = 0; k < 3; k++) {
		g.at[k] = at[k]!;
		g.way[k] = way[k]!;
	}
}
export const put = (to: number[], a: number, b: number, c: number): void => {
	to[0] = a;
	to[1] = b;
	to[2] = c;
};
const [a, b]: [Foot3, Foot3] = [
	[0, 0, 0],
	[0, 0, 0]
];

/** On a saddle behind somebody: hands at their waist, `up` over the road and `ahead` of the middle. */
const behind =
	(up: number, ahead: number, foot: Foot3): Manner =>
	(d, _place, _p, _time, feet) => {
		put(feet[0], -foot[0], foot[1], foot[2]);
		put(feet[1], foot[0], foot[1], foot[2]);
		d.sits!.feet = feet;
		for (const s of [0, 1] as const) {
			const side = s ? 1 : -1;
			put(a, side * 0.165, up, ahead);
			put(b, side * 0.94, 0.12, -0.3);
			grasp(d.hands[s], 'rest', 11, a, b);
		}
	};

/** Legs before one, hands in the lap. */
const lounges =
	(far: number, up = 0): Manner =>
	(d, place, _p, _time, feet) => {
		const { at, face } = place;
		const [sin, cos] = [Math.sin(face), Math.cos(face)];
		for (const s of [0, 1] as const) {
			const wide = s ? 0.1 : -0.1;
			put(feet[s], at[0] + wide * cos + far * sin, at[1] + up, at[2] - wide * sin + far * cos);
		}
		d.sits!.feet = feet;
	};

/** What a boat of the lake tells about its oars, wherever it comes from. */
function worked({ ride }: Passenger, time: number): Worked | null {
	return (ride as { lies?(time: number): Worked }).lies?.(time) ?? null;
}
const REST: Oar = { sweep: 0.12, dip: 0, flat: 1 };
const RESTS = [REST, REST] as const;
/** Both oars, the boat's left one first, as they are drawn at this second. */
export const oarsOf = (p: Passenger, time: number): readonly [Oar, Oar] =>
	worked(p, time)?.oars ?? RESTS;

/** Looking back over the stern: the right hand has the oar on the boat's left. */
export function rows(d: Doing, oars: readonly [Oar, Oar], feet: Feet): void {
	for (const s of [0, 1] as const) {
		onOar(oars[s], s, -HOLD + 0.012, a);
		onOar(oars[s], s, -HOLD + 0.25, b);
		for (let k = 0; k < 3; k++) b[k]! -= a[k]!;
		grasp(d.hands[s], 'hold', 21, a, b, 0.0172);
		put(feet[s], s ? -0.13 : 0.13, -0.05, -0.88);
	}
	d.sits!.feet = feet;
}

/** The top of a rowing boat's side, on its left. */
export function gunwale(ahead: number, out: Foot3): Foot3 {
	const u = (ahead - STERN) / (BOW - STERN);
	out[0] = halfAt(u) - 0.012;
	out[1] = sheerAt(u) + 0.014;
	out[2] = ahead;
	return out;
}

const rowboat: Manner = (d, place, p, time, feet) => {
	if (place.works) return rows(d, oarsOf(p, time), feet);
	// A guest rests a hand on the edge: the one towards the side that the eyes look to.
	lounges(0.5, -0.19)(d, place, p, time, feet);
	const astern = Math.cos(place.face) < 0;
	const s = Math.sin(p.yaw + place.face) < -0.25 ? 1 : 0;
	const side = (s ? 1 : -1) * (astern ? -1 : 1);
	gunwale(place.at[2] + (astern ? -0.2 : 0.22), a);
	a[0] *= side;
	put(b, side * 0.12, 1, 0);
	grasp(d.hands[s], 'rest', 22 + s, a, b, 0.017);
};

const pedalo: Manner = (d, place, p, time, feet) => {
	const { at, face } = place;
	if (Math.cos(face) < 0) return lounges(0.42, -0.2)(d, place, p, time, feet);
	const { crank = 0, rudder = 0 } = worked(p, time) ?? {};
	const s = Math.sign(at[0]);
	CRANK.pedals.forEach((x, k) => {
		const up = (k ? -1 : 1) * s;
		const foot = (s > 0 ? k === 0 : k === 1) ? 1 : 0;
		const y = CRANK.y + up * Math.cos(crank) * CRANK.arm;
		put(feet[foot], s * x, y + 0.02, CRANK.z + up * Math.sin(crank) * CRANK.arm - 0.09);
	});
	d.sits!.feet = feet;
	const inner = s < 0 ? 1 : 0;
	if (s < 0) {
		const turn = rudder * 0.5;
		put(a, -0.24 * Math.sin(turn), TILLER.y + 0.175, TILLER.z - 0.25 * Math.cos(turn));
		put(b, 0, -0.55, 0.8);
	} else {
		put(a, 0.115, 0.468, -0.16);
		put(b, 0.15, 0, -1);
	}
	grasp(d.hands[inner], 'hold', 31, a, b, 0.013);
	put(a, s * 0.735, 0.385, -0.24);
	put(b, 0, 1, 0);
	grasp(d.hands[1 - inner]!, 'rest', 32, a, b);
};

/** Kinds that are not here are sat in like a tram: feet on the floor, hands in the lap. */
export const MANNERS: Record<string, Manner> = {
	car: lounges(0.58, 0.02),
	// One climbs up into a van: its floor is a step higher than its frame.
	van: lounges(0.5, 0.32),
	rickshaw: lounges(0.42, -0.34),
	motorcycle: behind(1.02, -0.24, [0.2, 0.36, -0.36]),
	bicycle: (d, place, p, time, feet) =>
		// In the box of a cargo bike the knees are drawn up; on the rack one holds on.
		(place.at[2] > 0 ? lounges(0.42, -0.02) : behind(1.08, -0.24, [0.27, 0.3, -0.5]))(
			...([d, place, p, time, feet] as const)
		),
	rowboat,
	pedalo
};
