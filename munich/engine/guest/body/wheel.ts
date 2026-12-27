// Driving oneself: hands at ten to two on the wheel of a car, or on the bars of a motorcycle and a
// bicycle, and feet on pegs and pedals. The measures are those of the things drawn in move/things.
import type { Wheels } from '../../move/drive';
import type { Make } from '../../move/makes';
import { HEAD } from '../../move/things/motorcycle';
import { clamp } from '../../move/wish';
import type { Doing, Sit } from './doing';
import { type Feet, grasp } from './manners';

type V3 = [number, number, number];
const [at, way]: [V3, V3] = [
	[0, 0, 0],
	[0, 0, 0]
];
/** Ten to two on the rim, radians over the middle, and how far the hands go along with it. */
const TEN = 0.42;
const GOES = 1.1;
/** The wheel of a bus lies flat and far away: hands stay at its sides, within reach. */
const FLAT = { at: -0.15, goes: 0.45 } as const;
type Seat = { at: V3; face: number; high: number; feet: Sit['feet'] };

const foot = (feet: Feet, s: 0 | 1, left: number, up: number, ahead: number): void => {
	feet[s][0] = left;
	feet[s][1] = up;
	feet[s][2] = ahead;
};

function car(d: Doing, seat: Seat, feet: Feet, w: Wheels, [left, up, ahead]: Make['eye']): void {
	const big = w.make === 'bus';
	const floor = big ? 0.86 : up - 0.95;
	[seat.at[0], seat.at[1], seat.at[2]] = [left, floor, ahead - 0.04];
	seat.high = up - floor - 0.76;
	// Right foot on gas or brake, the left one beside them.
	foot(feet, 0, left - 0.12 + (w.foot < 0 ? 0.09 : 0), floor + 0.06, ahead + 0.6);
	foot(feet, 1, left + 0.16, floor + 0.05, ahead + 0.58);
	const r = big ? 0.23 : 0.182;
	const [tip, y0, z0] = big ? [0.95, up - 0.5, ahead + 0.42] : [0.42, up - 0.36, ahead + 0.43];
	const [sin, cos] = [Math.sin(tip), Math.cos(tip)];
	const [ten, goes] = big ? [FLAT.at, FLAT.goes] : [TEN, GOES];
	const turn = clamp(-w.steer * 14, -goes, goes);
	for (const s of [0, 1] as const) {
		const a = (s ? ten : Math.PI - ten) - turn;
		const [x, y] = [Math.cos(a) * r, Math.sin(a) * r];
		// The column leans towards the driver: what is high on the wheel is farther ahead.
		at[0] = left + x;
		at[1] = y0 + y * cos;
		at[2] = z0 - y * sin * -1;
		const up1 = s ? 1 : -1;
		way[0] = -Math.sin(a) * up1;
		way[1] = Math.cos(a) * up1 * cos;
		way[2] = Math.cos(a) * up1 * sin;
		grasp(d.hands[s], 'hold', 51, at, way, 0.0155);
	}
}

/** Both ends of a pair of bars that turn about the head of the fork. */
function bars(d: Doing, steer: number, inner: V3, outer: V3, about: number, thick: number): void {
	const [sin, cos] = [Math.sin(steer), Math.cos(steer)];
	const turned = (p: V3, side: number, out: V3): void => {
		const [x, z] = [p[0] * side, p[2] - about];
		// Steering to the right moves the right end back.
		out[0] = x * cos - z * sin;
		out[1] = p[1];
		out[2] = about + z * cos + x * sin;
	};
	for (const s of [0, 1] as const) {
		const side = s ? 1 : -1;
		turned(inner, side, at);
		turned(outer, side, way);
		for (let k = 0; k < 3; k++) {
			const [a, b] = [at[k]!, way[k]!];
			at[k] = (a + b) / 2;
			way[k] = b - a;
		}
		grasp(d.hands[s], 'hold', 52, at, way, thick);
	}
}
/** The crank's middle, how far its pedals are from it, and to the side: traffic/models/bikes.ts. */
const PEDALS = { bike: -0.07, cargo: -0.46, up: 0.29, arm: 0.165, wide: 0.115 } as const;

export function drives(d: Doing, seat: Seat, feet: Feet, w: Wheels, { wheels, eye }: Make): void {
	seat.face = 0;
	if (wheels === 4) {
		car(d, seat, feet, w, eye);
		return;
	}
	if (w.make === 'motorcycle') {
		[seat.at[0], seat.at[1], seat.at[2]] = [0, 0, -0.24];
		seat.high = 0.8;
		const rests = Math.abs(w.v) > 0.6;
		// At a stop both feet are on the road.
		foot(feet, 0, rests ? -0.2 : -0.31, rests ? 0.31 : 0, rests ? -0.1 : 0.02);
		foot(feet, 1, rests ? 0.2 : 0.31, rests ? 0.31 : 0, rests ? -0.1 : 0.02);
		bars(d, w.steer, [0.3, 1.068, 0.338], [0.4, 1.066, 0.295], HEAD[2], 0.017);
		return;
	}
	const cargo = w.make === 'cargo';
	const mid = cargo ? PEDALS.cargo : PEDALS.bike;
	const bar = cargo ? -0.02 : 0.36;
	[seat.at[0], seat.at[1], seat.at[2]] = [0, 0, mid - 0.2];
	seat.high = 0.9;
	const turn = (w.run * 1.25) % (Math.PI * 2);
	for (const s of [0, 1] as const) {
		const a = turn + (s ? 0 : Math.PI);
		const [y, z] = [PEDALS.up + Math.cos(a) * PEDALS.arm, mid + Math.sin(a) * PEDALS.arm];
		foot(feet, s, s ? PEDALS.wide : -PEDALS.wide, y + 0.015, z - 0.11);
	}
	bars(d, w.steer, [0.19, 1.033, bar - 0.12], [0.29, 1.04, bar - 0.15], bar, 0.014);
}
