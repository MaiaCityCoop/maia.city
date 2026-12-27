// What hands and feet do in every seat of the fair: closed round a bar or a chain, or flat on the
// wood. The seats tell where (kinds.ts); here it becomes the same sort of rule as in a boat.
import { type Foot3, grasp, type Manner, MANNERS, put } from '../../guest/body/manners';
import { CUSHION, EYES, type Riding } from './kinds';

const at: Foot3 = [0, 0, 0];
const way: Foot3 = [0, 0, 0];

const holding =
	({ holds }: Riding): Manner =>
	(d, place, _p, _time, feet) => {
		if (!holds || !place.sit || !d.sits) return;
		const { face } = place;
		const up = place.at[1] + (place.eye ?? CUSHION + EYES) - EYES;
		const [sin, cos] = [Math.sin(face), Math.cos(face)];
		const to = (out: Foot3, [x, y, z]: readonly [number, number, number], side: number) =>
			put(out, x * side * cos + z * sin, y, -x * side * sin + z * cos);
		for (const s of [0, 1] as const) {
			// The right one first; to the left of the body is up in numbers.
			const side = s ? 1 : -1;
			to(feet[s], holds.feet, side);
			put(feet[s], feet[s][0] + place.at[0], feet[s][1] + up, feet[s][2] + place.at[2]);
			const { hands } = holds;
			if (!hands) continue;
			to(at, hands.at, side);
			to(way, hands.way, side);
			put(at, at[0] + place.at[0], at[1] + up, at[2] + place.at[2]);
			grasp(d.hands[s], hands.flat ? 'rest' : 'hold', 60 + s, at, way, hands.thick);
		}
		d.sits.feet = feet;
	};

/** Tells the walker's body how one sits in these. */
export function teach(rides: readonly Riding[]): void {
	for (const r of rides) MANNERS[r.kind] ??= holding(r);
}
