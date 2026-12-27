// Taking a bicycle out of its rack: one pulls it back or aside and turns it to where the way is
// free, so that the first push of the pedal leads somewhere. Without that a wheel that stands
// against a wall would never get away from it.
import { fits, type Wheels } from './drive';
import { MAKES } from './makes';
import type { Space } from './space';

/** Metres that have to be free in front of the wheel. */
export const FREE = 12;
/** Pulled along its own length and aside, metres, and turned, radians: the least trouble first. */
const MOVES = [0, -1.1, 1.1, -1.9, 1.9]
	.flatMap((along) =>
		[0, 0.9, -0.9].flatMap((aside) =>
			Array.from({ length: 16 }, (_, k) => {
				const turn = (Math.ceil(k / 2) * (k % 2 ? 1 : -1) * Math.PI) / 8;
				return {
					along,
					aside,
					turn,
					cost: Math.abs(along) + Math.abs(aside) + Math.abs(turn) * 0.8
				};
			})
		)
	)
	.sort((a, b) => a.cost - b.cost);
/** Radians a second one turns it on the spot with both feet on the ground, and pushes it back. */
const ROUND = 1.5;
const BACK = 0.7;
/** Metres a second below which a bicycle is walked round instead of ridden. */
const SLOW = 0.35;

type Stands = Pick<Wheels, 'make' | 'x' | 'y' | 'z' | 'yaw'>;

/** Metres a wheel can roll straight on from where it stands, up to `FREE`. */
export function wayFrom({ make, x, y, z, yaw }: Stands, space: Space): number {
	const { length, width, height } = MAKES[make];
	const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
	for (let far = 0; far < FREE; far += 0.4) {
		const o = length / 2 + far;
		// A little wider than the bars: nobody rides quite straight at first.
		const [u, v] = [x + sin * o, z - cos * o];
		if (!space.free(u, space.road(u, y + 0.4, v), v, width / 2 + 0.12, height)) return far;
	}
	return FREE;
}

const at: Stands = { make: 'bike', x: 0, y: 0, z: 0, yaw: 0 };

/**
 * Moves what stands in a rack to the nearest place and heading with a free way ahead, and gives
 * back how many metres of it there are. Only what others put into `space` is in the way. `most` is
 * how many ways of doing it are tried.
 */
export function freed(w: Stands, space: Space, most = MOVES.length): number {
	const { x, y, z, yaw, make } = w;
	const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
	at.make = make;
	let far = -1;
	for (let k = 0; k < most && far < FREE; k++) {
		const { along, aside, turn } = MOVES[k]!;
		at.x = x + sin * along + cos * aside;
		at.z = z - cos * along + sin * aside;
		at.y = space.road(at.x, y + 0.4, at.z);
		at.yaw = yaw + turn;
		if (Math.abs(at.y - y) > 0.5 || !fits(at, space)) continue;
		const more = wayFrom(at, space);
		if (more <= far) continue;
		far = more;
		Object.assign(w, { x: at.x, y: at.y, z: at.z, yaw: at.yaw });
	}
	return Math.max(far, 0);
}

/**
 * Who stands with a bicycle and asks to go round turns it on the spot, and pushes it back where
 * there is no room for that. So nobody is ever stuck with the wheel against a wall.
 */
export function walked(w: Wheels, side: number, dt: number, space: Space): void {
	if (!side || Math.abs(w.v) > SLOW || (w.make !== 'bike' && w.make !== 'cargo')) return;
	const { x, z, yaw } = w;
	const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
	const [turn, back] = [side * ROUND * dt, BACK * dt];
	for (const [t, b] of [
		[turn, 0],
		[turn, back],
		[0, back]
	] as const) {
		w.yaw = yaw + t;
		w.x = x - sin * b;
		w.z = z + cos * b;
		if (fits(w, space)) return;
	}
	Object.assign(w, { x, z, yaw });
}
