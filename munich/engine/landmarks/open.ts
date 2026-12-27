// Where one goes in: before the doors of the rooms and through the ways into courts and gates. What
// is moulded there (steps, open leaves, a threshold) stops nobody, or the way would be shut.
import { WAYS } from './passages';
import { LIST } from '../rooms/list';

/** Metres before a door that stay free beyond its porch, beside a way through a gate to its wall,
 * and before and behind that way. */
const [BEFORE, WALL, BEYOND] = [3, 0.2, 1.2];

type Strip = {
	x: number;
	z: number;
	ux: number;
	uz: number;
	from: number;
	to: number;
	half: number;
};

function strips(): Strip[] {
	const doors = LIST.flatMap(({ place: { door, heading }, doors }) => {
		const a = (heading * Math.PI) / 180;
		const [c, s] = [Math.cos(a), Math.sin(a)];
		// From the room's own metres, where a door looks out along `out`, to the city's.
		return doors.map(({ at, out, w, porch, deep }): Strip => {
			const [x, z] = [door[0] + at[0] * c - at[2] * s, door[1] + at[0] * s + at[2] * c];
			const [ux, uz] = [out[1] * s - out[0] * c, -out[0] * s - out[1] * c];
			return { x, z, ux, uz, from: -porch - BEFORE, to: deep, half: w / 2 + 0.1 };
		});
	});
	const ways = Object.values(WAYS).flatMap((list) =>
		list.map(({ from, to, wide }): Strip => {
			const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
			const [ux, uz] = [(to[0] - from[0]) / long, (to[1] - from[1]) / long];
			const half = wide / 2 - WALL;
			return { x: from[0], z: from[1], ux, uz, from: -BEYOND, to: long + BEYOND, half };
		})
	);
	return [...doors, ...ways];
}

let known: Strip[] | undefined;
/** Whether a place lies in a way in. */
export function wayIn(x: number, z: number): boolean {
	known ??= strips();
	for (const s of known) {
		const [dx, dz] = [x - s.x, z - s.z];
		const on = dx * s.ux + dz * s.uz;
		if (on > s.from && on < s.to && Math.abs(dz * s.ux - dx * s.uz) < s.half) return true;
	}
	return false;
}
