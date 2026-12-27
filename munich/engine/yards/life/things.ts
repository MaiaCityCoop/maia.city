// Two small things of the yards that stand among the street's furniture and so cost no draw call:
// the pane of a back door, bright while the light on the stairs is on, and a cat that sits.
import { oval, type Ring, Shape, type V3 } from '../../people/models/shape';
import { CODE, of } from '../../people/models/stuff';

/** The pane sits this high over the door's sill; how wide and how tall it is. */
const PANE = { at: 1.72, wide: 0.6, tall: 0.72 } as const;

/** Looks to -z. Dark like any window by day; see CODE.stair in people/thing-glsl.ts. */
export function stairPane(): Shape {
	const s = of(new Shape(), { colour: 0x20262a, code: CODE.stair, gloss: 0.9 });
	return s.box([0, PANE.at, 0], [PANE.wide, PANE.tall, 0.014]);
}

const ring = (y: number, z: number, rx: number, rz: number, sides: number): Ring => ({
	points: oval([0, y, z], rx, rz, sides, 2)
});

/** A cat that sits and looks to -z, its tail laid round its feet. */
export function cat(fine: boolean): Shape {
	const sides = fine ? 10 : 6;
	const s = of(new Shape(), { colour: 0xffffff, code: CODE.tint, gloss: 0.12 });
	s.loft([
		ring(0.0, 0.03, 0.075, 0.105, sides),
		ring(0.06, 0.035, 0.09, 0.115, sides),
		ring(0.13, 0.02, 0.075, 0.09, sides),
		ring(0.2, -0.015, 0.055, 0.062, sides),
		ring(0.245, -0.03, 0.036, 0.04, sides)
	]);
	s.loft([
		ring(0.235, -0.045, 0.018, 0.024, sides),
		ring(0.255, -0.05, 0.044, 0.05, sides),
		ring(0.285, -0.048, 0.05, 0.052, sides),
		ring(0.315, -0.04, 0.036, 0.036, sides),
		ring(0.325, -0.036, 0.006, 0.006, sides)
	]);
	for (const x of [-1, 1]) {
		const [a, b, c]: V3[] = [
			[x * 0.012, 0.312, -0.045],
			[x * 0.044, 0.3, -0.045],
			[x * 0.035, 0.352, -0.04]
		];
		s.face(a!, b!, c!).face(c!, b!, a!);
		// Straight forelegs with the paws side by side.
		const leg: V3[] = [
			[x * 0.032, 0.15, -0.05],
			[x * 0.03, 0.012, -0.075]
		];
		s.tube(leg, [0.024, 0.017], fine ? 6 : 4);
	}
	const tail: V3[] = [
		[0.04, 0.02, 0.12],
		[0.11, 0.018, 0.07],
		[0.115, 0.016, -0.03],
		[0.05, 0.014, -0.1]
	];
	return s.tube(tail, [0.02, 0.018, 0.016, 0.009], fine ? 6 : 4);
}
