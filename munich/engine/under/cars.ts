// The rigid bodies a train is made of, and where each of them is: it stands on two pivots that
// follow the track, so its ends swing out in a curve as they do.
import type { Line, Spot } from './line';
import type { Pose } from '../move/ride';
import { spot } from './line';

/** What a body looks like; a head is turned round at the back end of its train. */
export type Look = 'u-head' | 'u-middle' | 's-head' | 's-middle';
export type Car = {
	look: Look;
	/** Metres from the train's middle to the body's middle, forwards positive. */
	at: number;
	long: number;
	/** The two pivots, from the body's middle. */
	front: number;
	back: number;
	/** True when it faces the other way than the train runs. */
	turned: boolean;
};

export const U_CAR = 19.1;
export const S_HEAD = 18.2;
export const S_MIDDLE = 15.5;

const GAP = 0.09;

function unit(at: number): Car[] {
	const head = (sign: 1 | -1): Car => ({
		look: 's-head',
		at: at + sign * (S_MIDDLE + S_HEAD / 2),
		long: S_HEAD - GAP,
		// The outer bogie carries the cab, the inner one lies in the joint and carries two bodies.
		front: sign > 0 ? S_HEAD / 2 - 4.2 : S_HEAD / 2,
		back: sign > 0 ? -S_HEAD / 2 : -(S_HEAD / 2 - 4.2),
		turned: sign < 0
	});
	const middle = (sign: 1 | -1): Car => ({
		look: 's-middle',
		at: at + (sign * S_MIDDLE) / 2,
		long: S_MIDDLE - GAP,
		front: S_MIDDLE / 2,
		back: -S_MIDDLE / 2,
		turned: sign < 0
	});
	return [head(1), middle(1), middle(-1), head(-1)];
}

const six = Array.from(
	{ length: 6 },
	(_, i): Car => ({
		look: i === 0 || i === 5 ? 'u-head' : 'u-middle',
		at: (2.5 - i) * (U_CAR + GAP),
		long: U_CAR,
		front: 6.2,
		back: -6.2,
		turned: i > 2
	})
);

const UNIT = 67.4;
const three = [...unit(UNIT), ...unit(0), ...unit(-UNIT)];
const two = [...unit(UNIT / 2), ...unit(-UNIT / 2)];

/** The bodies of a train by its length, front to back. */
export const carsOf = (long: number): readonly Car[] =>
	long < 120 ? six : long > 150 ? three : two;

const [f, b] = [spot(), spot()];

/** Where a body is when the middle of its train is `at` metres along the track. */
export function poseCar(line: Line, at: number, car: Car, out: Pose): Pose {
	line.read(at + car.at + car.front, f);
	line.read(at + car.at + car.back, b);
	const span = car.front - car.back;
	const k = -car.back / span;
	const [dx, dy, dz] = [f.x - b.x, f.y - b.y, f.z - b.z];
	const l = Math.hypot(dx, dy, dz);
	out.x = b.x + dx * k;
	out.y = b.y + dy * k;
	out.z = b.z + dz * k;
	out.fx = dx / l;
	out.fy = dy / l;
	out.fz = dz / l;
	out.steer = 0;
	// The track leans to the right in a right-hand bend; a pose counts to the left.
	out.lean = -(f.lean + b.lean) / 2;
	return out;
}

export type { Spot };
