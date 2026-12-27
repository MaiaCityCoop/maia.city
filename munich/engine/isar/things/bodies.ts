// What of the things by the river lets nobody through, in the frame each is made in (street.ts,
// bike.ts): one list for both walks. What lies flat, what one sits on and steps are climbed.
import { type Body, box, post } from '../../body';
import type { KindName, Thing } from './kinds';

/** Half along, half deep and tall, or radius and tall; metres. */
const SIZE: Partial<
	Record<KindName, readonly [number, number, number] | readonly [number, number]>
> = {
	bench: [0.9, 0.3, 0.85],
	bin: [0.22, 0.24, 0.9],
	lamp: [0.07, 4],
	sign: [0.05, 2],
	lifering: [0.05, 1.6],
	wall: [1.2, 0.16, 0.76],
	tub: [0.66, 0.5, 1.15],
	kiosk: [6.2, 2.4, 3],
	railing: [1, 0.03, 1.05],
	post: [0.08, 0.7],
	bike: [0.84, 0.16, 1]
};
/** Radians a thing leans from which on it lies in the grass, and one steps over it. */
const LIES = 0.7;

export function bodyOf(thing: Thing): Body | null {
	const { kind, x, y, z, turn = 0, wide = 1, lean = 0, tip = 0, size: big = 1 } = thing;
	const size = SIZE[kind];
	if (!size || Math.abs(lean) > LIES || Math.abs(tip) > LIES) return null;
	if (size.length === 2) return post(kind, x, y, z, size[0] * big, size[1] * big);
	// Things of the walk turn against the clock, bodies with it.
	return box(kind, [x, y, z], [size[0] * wide * big, size[1] * big, size[2] * big], -turn);
}
