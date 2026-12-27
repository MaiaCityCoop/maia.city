// With two thumbs one steers as one walks: the stick is gas and brake, a finger anywhere on the
// picture turns the eye, and what one drives comes round to where one looks. The eye keeps its
// direction in the city meanwhile, so the picture stays calm under the finger.
import type { Make } from './makes';
import { clamp, type Wish } from './wish';

/** A thumb that pushes ahead slips to the side as well. Up to here that means nothing. */
const SLIPS = 0.55;
/** Seconds in which a gap between bow and eye closes: on four wheels, on two, with many tonnes. */
const CLOSES = { four: 0.5, two: 0.85, heavy: 0.8 };
/** Seconds the wheels and the body need to follow the hands; a driver allows for them. */
const LATE = { four: 0.3, two: 0.62, heavy: 0.55 };
const G = 9.81;

/** What a stick means to the side: nothing until it is well over. */
export const byThumb = (x: number): number =>
	Math.abs(x) < SLIPS ? 0 : clamp((x - Math.sign(x) * SLIPS) / (1 - SLIPS), -1, 1);

/** Whether the eye leads in this step, and not a stick that is well over. */
export const led = (wish: Wish): boolean => !!wish.leads && byThumb(wish.side) === 0;

/** How fast a vehicle should turn, radians a second, to come round by `gap` without swinging past. */
function wanted(gap: number, spin: number, m: Make): number {
	const like = m.mass > 9e3 ? 'heavy' : m.wheels === 2 ? 'two' : 'four';
	return (gap - spin * LATE[like]) / CLOSES[like];
}

/** Four wheels: how far to turn the steering, -1 to 1, of the `most` radians it may go now. */
export function handFour(gap: number, spin: number, v: number, m: Make, most: number): number {
	const slow = Math.max(Math.abs(v), 1) * (v < -0.05 ? -1 : 1);
	const bend = (wanted(gap, spin, m) * m.base * (1 + 0.002 * v * v)) / slow;
	return clamp(Math.atan(bend) / most, -1, 1);
}

/** Two wheels: how far to lean, of the `most` radians a rider dares; so slow that nobody can, how
 * far to turn the bars. `fast` is the share of the lean in it. */
export function handTwo(
	gap: number,
	spin: number,
	v: number,
	m: Make,
	most: number,
	fast: number
): number {
	const turn = wanted(gap, spin, m);
	const lean = Math.atan((turn * Math.abs(v)) / G) / most;
	const bars = turn / ((Math.tan(m.lock) / m.base) * Math.max(Math.abs(v), 0.6) * 0.8);
	return clamp(lean * fast + bars * (1 - fast), -1, 1) * (v < -0.05 ? -1 : 1);
}

/** A boat answers late and slides on: how far to put the rudder, or to pull with one oar only. */
export const handBoat = (gap: number, spin: number): number => clamp(1.5 * gap - 2.4 * spin, -1, 1);
