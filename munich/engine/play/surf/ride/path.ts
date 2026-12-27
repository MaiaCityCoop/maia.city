// How the riders of the round carve: from the bank they jumped from out to the glassy face, then to
// and fro between the shoulders of the break. Place, heading and lean at any second follow from it.
import { crestAt, surfaceAt, type Here, here, WAVE, wavePoint, ZERO } from '../../../eisbach/plan';
import { chance, clamp, ease } from '../scene/dice';
import { beginOf, JUMP, type Side } from '../scene/when';

/** Where a board first touches the water, metres across the stream from the wave's middle. */
export const ENTRY: Record<Side, number> = { west: -4.1, east: 4.6 };
/** Metres in front of the crest one rides. */
const BEFORE = 1.15;

export type Riding = {
	/** The board's middle on the water, city metres. */
	x: number;
	y: number;
	z: number;
	/** Where its nose points (0 north, clockwise), how it leans to its right, how its nose rises. */
	yaw: number;
	roll: number;
	pitch: number;
	/** Metres across the stream, metres a second and how hard the turn is, to the east. */
	v: number;
	going: number;
	turning: number;
	/** 0 crouched, 1 standing tall. */
	tall: number;
	/** How far the front hand is stretched out: 1 all the way. */
	reach: number;
};
export const newRiding = (): Riding => ({
	...{ x: 0, y: 0, z: 0, yaw: 0, roll: 0, pitch: 0, v: 0, going: 0, turning: 0, tall: 0, reach: 0 }
});

/** Metres to the east at a second of a ride; nobody carves like the one before. */
function acrossAt(ride: number, side: Side, time: number): number {
	const [a, b, c] = [chance(ride, 11), chance(ride, 12), chance(ride, 13)];
	const pace = (Math.PI / 3.4) * (ride === 0 ? 1 : 0.86 + 0.3 * a);
	const wide = ride === 0 ? 2.6 : 1.7 + 0.5 * b;
	// At the fifth second the first one is in the east: in May of 2014 he already turned back, the
	// nose fourteen degrees off the stream; in November of 2022 he still ran out on to the green.
	const from = ride === 0 ? (side === 'east' ? 3.24 : 1.95) : c * 6.28;
	const v =
		0.32 +
		wide * Math.sin(time * pace + from) +
		0.28 * Math.sin(time * pace * 2 + from * 2 + 0.6) +
		0.18 * Math.sin(time * 1.31 + b * 6);
	const t = ease((time - beginOf(ride) - JUMP + 0.5) / 2.4);
	return ENTRY[side] + (v - ENTRY[side]) * t;
}
function spotAt(ride: number, side: Side, time: number, out: number[]): void {
	const v = acrossAt(ride, side, time);
	const e = 0.12;
	const turning =
		(acrossAt(ride, side, time + e) - 2 * v + acrossAt(ride, side, time - e)) / (e * e);
	// In a turn the board climbs towards the crest and drops back down the face.
	const u = crestAt(v, time) - BEFORE + clamp(-0.12 * Math.abs(turning) + 0.18, -0.25, 0.2);
	out[0] = u;
	out[1] = v;
	out[2] = turning;
}

const [now, soon] = [
	[0, 0, 0],
	[0, 0, 0]
];
const spot: Here = here();
/** The water's height at a place of the wave, metres over the city's zero. */
const levelAt = (x: number, z: number, time: number): number =>
	surfaceAt(x, z, time, spot)?.level ?? ZERO;

/** Lays a board of some length on the water: middle, rise of the nose, lean by the water alone. */
export function lay(out: Riding, time: number, half = 0.62): void {
	const [sin, cos] = [Math.sin(out.yaw), Math.cos(out.yaw)];
	const at = (ahead: number, right: number) =>
		levelAt(out.x + sin * ahead + cos * right, out.z - cos * ahead + sin * right, time);
	const [nose, tail, middle] = [at(half, 0), at(-half, 0), at(0, 0)];
	const [left, right] = [at(-0.1, -0.2), at(-0.1, 0.2)];
	// It planes on its back half; the nose hangs free over the trough.
	out.y = Math.max(0.34 * nose + 0.66 * tail, middle - 0.03) + 0.015;
	out.pitch = Math.atan2(nose - tail, half * 2) * 0.8 + 0.07;
	out.roll = Math.atan2(left - right, 0.4) * 0.6;
}

/** Everything about the rider of a ride at a second of the city. */
export function ridingAt(ride: number, side: Side, time: number, out: Riding): Riding {
	const e = 0.06;
	spotAt(ride, side, time - e, now);
	spotAt(ride, side, time + e, soon);
	const [du, dv] = [(soon[0]! - now[0]!) / (2 * e), (soon[1]! - now[1]!) / (2 * e)];
	spotAt(ride, side, time, now);
	[out.x, out.z] = wavePoint(now[0]!, now[1]!);
	out.v = now[1]!;
	out.going = dv;
	out.turning = now[2]!;
	// The nose looks up the stream, turned to where one goes against water that runs 3.6 m/s.
	const aside = Math.atan2(dv * 2 + now[2]! * 0.3, 3.6 - du);
	const up = Math.atan2(-WAVE.down[0], WAVE.down[1]);
	out.yaw = up + aside * -1;
	lay(out, time);
	out.roll += clamp(-now[2]! * 0.15, -0.5, 0.5);
	// The front hand points the way for a while, then hangs again.
	out.reach = ease(
		0.5 + 1.3 * Math.sin(time * 0.62 + ride * 2.1 + (side === 'east' ? -4.6 : -1.5))
	);
	out.tall = clamp(0.95 - Math.abs(now[2]!) * 0.22 + 0.2 * Math.sin(time * 0.9 + ride), 0, 1);
	return out;
}
