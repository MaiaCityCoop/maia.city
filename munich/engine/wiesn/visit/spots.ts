// Where one is set down who asks for the fair: in the central street before the door of a tent, or
// before the entrance of a ride, looking at it. Whoever stands there already gets the next one.
import type { HeightAt } from '../../../city/height';
import { headingOf, hallToCity } from '../inside/plan';
import { onField } from '../layout';
import { type Standing, standing } from '../ride/all';
import { TENTS } from '../site';

type At = { x: number; z: number };
export type Spot = { x: number; y: number; z: number; yaw: number };

/** Metres before the door, and metres within which one is at a place already. */
const [BEFORE, AT] = [9, 14] as const;

/** The nearest that is not here yet. */
function next(list: readonly Omit<Spot, 'y'>[], from: At, height: HeightAt): Spot {
	const far = (s: At) => Math.hypot(s.x - from.x, s.z - from.z);
	const sorted = [...list].sort((a, b) => far(a) - far(b));
	const here = list.findIndex((s) => far(s) < AT);
	const it = here < 0 ? sorted[0]! : list[(here + 1) % list.length]!;
	return { ...it, y: height(it.x, it.z) };
}

export const beforeTent = (from: At, height: HeightAt): Spot =>
	next(
		TENTS.map((t) => {
			const [x, z] = hallToCity(t, 0, BEFORE);
			return { x, z, yaw: headingOf(t, Math.PI) };
		}),
		from,
		height
	);

const made = new WeakMap<HeightAt, Omit<Spot, 'y'>[]>();
const entranceOf = ({ ride, into }: Standing): Omit<Spot, 'y'> => {
	const { elements: e } = into;
	const [x0, y0, z0] = ride.way[0]!;
	const x = e[0]! * x0 + e[4]! * y0 + e[8]! * z0 + e[12]!;
	const z = e[2]! * x0 + e[6]! * y0 + e[10]! * z0 + e[14]!;
	return { x, z, yaw: Math.atan2(e[12]! - x, z - e[14]!) };
};
export function beforeRide(from: At, height: HeightAt): Spot {
	let list = made.get(height);
	if (!list) made.set(height, (list = standing(onField(height)).map(entranceOf)));
	return next(list, from, height);
}
