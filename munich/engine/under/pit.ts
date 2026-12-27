// What one sees when one looks down a way in: the steps between their walls, and the first metres
// of the passage they lead to.
import { BufferAttribute, type BufferGeometry } from 'three';
import type { V2, V3 } from '../rooms/contract';
import { Sheet } from '../rooms/shapes';
import type { Mouth } from './plan';

/** A step's height and depth, the passage's height, and metres one can look into it. */
const [RISE, TREAD, HEAD, DEEP] = [0.16, 0.32, 2.5, 9];

export function pitOf({ top, down, run, wide, y }: Mouth): BufferGeometry {
	const sheet = new Sheet();
	const tone: number[] = [];
	const half = wide / 2;
	/** Daylight gets less with every metre down and every metre into the passage. */
	const open = (on: number, high: number) =>
		Math.max(0.16, 1 - Math.max(-high / 7, 0) - Math.max((on - run) / 5, 0));
	/** Corners as metres down the stairs, to the right, and over the pavement. */
	const face = (four: V3[], grey: number) => {
		sheet.face(
			four.map(
				([on, right, high]): V3 => [
					top[0] + down[0] * on - down[1] * right,
					y + high,
					top[1] + down[1] * on + down[0] * right
				]
			),
			four.map((): V2 => [0, 0])
		);
		for (const [on, , high] of four) {
			const v = grey * open(on, high);
			tone.push(v, v * 0.985, v * 0.95);
		}
	};
	/** A face from wall to wall, between two places told as metres down the stairs and height. */
	const across = ([a, p]: V2, [b, q]: V2, grey: number) =>
		face(
			[
				[a, half, p],
				[a, -half, p],
				[b, -half, q],
				[b, half, q]
			],
			grey
		);
	const steps = Math.max(Math.floor(run / TREAD), 3);
	for (let i = 0; i < steps; i++) {
		const [a, high] = [i * TREAD, -(i + 1) * RISE];
		across([a, high], [a, high + RISE], 0.27);
		across([a + TREAD, high], [a, high], 0.44);
	}
	const [low, end] = [-steps * RISE, run + DEEP];
	const roof = low + HEAD;
	across([end, low], [steps * TREAD, low], 0.4);
	across([run, roof], [end, roof], 0.62);
	across([end, roof], [end, low], 0.5);
	across([run, 0], [run, roof], 0.6);
	for (const side of [-half, half])
		for (const [a, b, over] of [
			[0, run, 0],
			[run, end, roof]
		] as const) {
			const four: V3[] = [
				[a, side, low],
				[b, side, low],
				[b, side, over],
				[a, side, over]
			];
			face(side < 0 ? four : four.reverse(), 0.62);
		}
	const g = sheet.geometry();
	g.setAttribute('color', new BufferAttribute(new Float32Array(tone), 3));
	return g;
}
