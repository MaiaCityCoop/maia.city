// Every ride of the field, where it stands, and one matrix from its own frame to the city's.
import { Matrix4 } from 'three';
import type { FieldHeight } from '../layout';
import { CROSSING, RIDES, TURN, WHEEL } from '../site';
import { boatsRide } from './boats';
import { carsRide } from './cars';
import { crinolineRide } from './crinoline';
import { discRide } from './disc';
import { dropRide } from './drop';
import { flyerRide } from './flyer';
import { ghostsRide } from './ghosts';
import type { Riding } from './kinds';
import { slideRide } from './slide';
import { coasterRide, flumeRide } from './trains';
import { wheelRide } from './wheel';

/** Laid out once, when somebody first asks: the picture, the seats and the queues share it. */
const once = (make: () => Riding): (() => Riding) => {
	let made: Riding | undefined;
	return () => (made ??= make());
};
export const MAKERS: readonly (() => Riding)[] = [
	...[wheelRide, coasterRide, dropRide, flyerRide, boatsRide, slideRide, carsRide, flumeRide],
	...[discRide, crinolineRide, ghostsRide]
].map(once);
export type Ground = { a: number; b: number; half: readonly [number, number]; turn: number };
/** The three youngest: their places were kept free beside the show street. */
const YOUNG: Record<string, readonly [number, number, readonly [number, number]]> = {
	disc: [178, -204.5, [10, 10]],
	crinoline: [178, 29, [10, 10]],
	ghosts: [177, 88, [9, 15]]
};
export function groundOf(name: string): Ground {
	const at = RIDES.find((r) => r.name === name);
	const [a, b, half] = at ? [at.a, at.b, at.half] : YOUNG[name]!;
	return { a, b, half, turn: name === 'wheel' ? WHEEL.turn : Math.PI };
}
/** From the ride's own frame to the field's metres. */
export function toFieldFrom(name: string, height: FieldHeight): Matrix4 {
	const { a, b, turn } = groundOf(name);
	return new Matrix4().makeRotationY(Math.PI / 2 - turn).setPosition(a, height(a, b), b);
}
/** From the field's metres to the city's. */
export const intoCity = (): Matrix4 =>
	new Matrix4().makeRotationY(-TURN).setPosition(CROSSING[0], 0, CROSSING[1]);

export type Standing = { ride: Riding; ground: Ground; into: Matrix4; back: Matrix4; far: number };
export function standing(height: FieldHeight): Standing[] {
	return MAKERS.map((make) => {
		const ride = make();
		const ground = groundOf(ride.name);
		const into = intoCity().multiply(toFieldFrom(ride.name, height));
		const back = into.clone().invert();
		return { ride, ground, into, back, far: Math.hypot(...ground.half) + 3 };
	});
}
