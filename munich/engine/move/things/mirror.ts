// A mirror one looks into while driving: turned so that its middle shows the road behind to the
// eye it is made for, in a case that follows its tilt. What stands in it is drawn in rear.ts.
import { type Motion, type P3, type Shape, STUFF } from '../../traffic/models/shape';

/** The stuff of a mirror's face. Nothing else in the garage has reversing lamps. */
export const MIRROR = STUFF.reverse;

type Eye = readonly [number, number, number];

const unit = ([x, y, z]: P3): P3 => {
	const l = 1 / Math.hypot(x, y, z);
	return [x * l, y * l, z * l];
};
const cross = (a: P3, b: P3): P3 => [
	a[1] * b[2] - a[2] * b[1],
	a[2] * b[0] - a[0] * b[2],
	a[0] * b[1] - a[1] * b[0]
];

/** Where the face of a mirror at `at` points, so that `eye` sees the road behind in its middle. */
export function facing(at: P3, eye: Eye): P3 {
	const see = unit([at[0] - eye[0], at[1] - eye[1], at[2] - eye[2]]);
	const back = unit([0, -0.05, -1]);
	return unit([back[0] - see[0], back[1] - see[1], back[2] - see[2]]);
}

export type Glazed = {
	at: P3;
	eye: Eye;
	/** Half its width and height, how boxy it is, and how deep the case behind it is. */
	half: readonly [number, number];
	square: number;
	deep: number;
	/** How much it bulges: how far its normal tips from the middle to the rim. */
	bend: number;
	motion?: Motion;
	pivot?: P3;
};

export function mirror(s: Shape, g: Glazed, sides = 24): void {
	const n = facing(g.at, g.eye);
	const right = unit(cross([0, 1, 0], n));
	const up = cross(n, right);
	const ring = (size: number, back: number): P3[] =>
		Array.from({ length: sides + 1 }, (_, i): P3 => {
			const a = ((i % sides) / sides) * Math.PI * 2;
			const round = (v: number) => Math.sign(v) * Math.abs(v) ** (1 / g.square) * size;
			const [x, y] = [round(Math.cos(a)) * g.half[0], round(Math.sin(a)) * g.half[1]];
			return [0, 1, 2].map((k) => g.at[k]! + right[k]! * x + up[k]! * y - n[k]! * back) as P3;
		});
	// The case: a lip round the glass, then rounded towards the front.
	const [lip, d] = [0.004, g.deep];
	const rows = [ring(1, 0), ring(1.04, -lip), ring(1.1, 0), ring(1.12, d * 0.35)];
	rows.push(ring(0.95, d * 0.75), ring(0.6, d), ring(1e-4, d * 1.04));
	s.of('plastic', g.motion, g.pivot).grid(rows);
	const rim = ring(1, 0);
	const on = (i: number): [number, number] => {
		const a = (i / sides) * Math.PI * 2;
		return [Math.cos(a) * g.bend, Math.sin(a) * g.bend];
	};
	s.of('reverse', g.motion, g.pivot);
	for (let i = 0; i < sides; i += 2)
		s.quad(g.at, rim[i]!, rim[i + 1]!, rim[i + 2]!, [[0, 0], on(i), on(i + 1), on(i + 2)]);
}
