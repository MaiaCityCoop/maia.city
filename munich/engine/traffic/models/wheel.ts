// Wheels: a tyre with a round shoulder, a dished rim and spokes, so that turning can be seen.
import type { Motion, P3, Shape } from './shape';

export type Wheel = {
	/** The outer face of the tyre, metres left of the middle; its width; its axle. */
	x: number;
	y: number;
	z: number;
	r: number;
	width: number;
	spokes?: number;
	/** Rim radius as a share of the wheel's. */
	rim?: number;
	motion?: Motion;
};

/** A ring of quads between two circles that face outwards (+x). */
export function ring(
	shape: Shape,
	at: P3,
	[xa, ra]: [number, number],
	[xb, rb]: [number, number],
	sides: number
): void {
	const p = (x: number, r: number, i: number): P3 => {
		const t = ((i % sides) / sides) * Math.PI * 2;
		return [at[0] + x, at[1] + Math.sin(t) * r, at[2] + Math.cos(t) * r];
	};
	for (let i = 0; i < sides; i++)
		shape.quad(p(xa, ra, i), p(xb, rb, i), p(xb, rb, i + 1), p(xa, ra, i + 1));
}

/** A wheel on the left side, seen from outside; its right twin is its mirror image. */
export function wheel(shape: Shape, w: Wheel, fine: 0 | 1 | 2): void {
	const { x, y, z, r, width } = w;
	const motion = w.motion ?? 'wheel';
	const sides = [26, 11, 7][fine]!;
	const at: P3 = [x, y, z];
	const rim = r * (w.rim ?? 0.68);
	shape.of('tyre', motion, at);
	if (fine === 2) {
		ring(shape, at, [0, r], [0, 0], sides);
		shape.of('rim', motion, at);
		ring(shape, at, [0.006, rim * 0.9], [0.006, 0], sides);
		return;
	}
	ring(shape, at, [-width, r * 0.97], [-0.02, r], sides);
	if (fine === 1) {
		ring(shape, at, [-0.02, r], [-0.004, rim], sides);
		shape.of('rim', motion, at);
		ring(shape, at, [-0.004, rim], [-0.02, rim * 0.78], sides);
		shape.of('inside', motion, at);
		ring(shape, at, [-0.02, rim * 0.78], [-0.03, 0], sides);
		shape.of('rim', motion, at);
		for (let i = 0; i < 5; i++) {
			const t = (i / 5) * Math.PI * 2;
			const p = (k: number, side: number): P3 => [
				x - 0.012,
				y + Math.sin(t) * k + Math.cos(t) * side,
				z + Math.cos(t) * k - Math.sin(t) * side
			];
			shape.quad(p(0, -0.04), p(rim * 0.85, -0.028), p(rim * 0.85, 0.028), p(0, 0.04));
		}
		return;
	}
	ring(shape, at, [-0.02, r], [0, r * 0.94], sides);
	ring(shape, at, [0, r * 0.94], [-0.004, rim], sides);
	shape.of('rim', motion, at);
	ring(shape, at, [-0.004, rim], [-0.014, rim * 0.95], sides);
	ring(shape, at, [-0.014, rim * 0.95], [-0.06, rim * 0.9], sides);
	shape.of('inside', motion, at);
	ring(shape, at, [-0.06, rim * 0.92], [-0.08, 0], sides);
	spokes(shape, w, rim, motion);
}

function spokes(shape: Shape, w: Wheel, rim: number, motion: Motion): void {
	const { x, y, z } = w;
	const n = w.spokes ?? 5;
	shape.of('rim', motion, [x, y, z]);
	const p = (t: number, r: number, side: number, out: number): P3 => {
		const [c, s] = [Math.cos(t), Math.sin(t)];
		return [x + out, y + s * r + c * side, z + c * r - s * side];
	};
	for (let i = 0; i < n; i++) {
		// Two thin arms per spoke, as on most rims.
		for (const lean of n < 7 ? [-0.13, 0.13] : [0]) {
			const [t0, t1] = [(i / n) * Math.PI * 2, (i / n) * Math.PI * 2 + lean * 1.4];
			const [a, b] = [rim * 0.085, rim * 0.065];
			const [r0, r1] = [rim * 0.16, rim * 0.97];
			const front = [p(t0, r0, -a, -0.008), p(t1, r1, -b, -0.016), p(t1, r1, b, -0.016)];
			shape.quad(front[0]!, front[1]!, front[2]!, p(t0, r0, a, -0.008));
			shape.quad(p(t0, r0, -a, -0.06), p(t1, r1, -b, -0.06), front[1]!, front[0]!);
			shape.quad(p(t0, r0, a, -0.008), front[2]!, p(t1, r1, b, -0.06), p(t0, r0, a, -0.06));
		}
	}
	ring(shape, [x, y, z], [-0.012, rim * 0.22], [-0.002, rim * 0.18], 10);
	ring(shape, [x, y, z], [-0.002, rim * 0.18], [-0.002, 0], 10);
}
