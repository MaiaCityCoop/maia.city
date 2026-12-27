// Cutting a roof into triangles leaves some that have three corners in one line. They show nothing,
// but each is sent, turned and lit, and in a shadow map it may draw a hair of light.
import type { Roof } from './roof';

const cm = (v: number) => Math.round(v * 100) / 100;

/** The corners of a roof's triangles without the flat ones, counted after rounding to centimetres. */
export function solid({ xz, h, index }: Pick<Roof, 'xz' | 'h' | 'index'>): number[] {
	const spot = (v: number) => [cm(xz[v * 2]!), cm(h[v]!), cm(xz[v * 2 + 1]!)] as const;
	const out: number[] = [];
	for (let t = 0; t < index.length; t += 3) {
		const [a, b, c] = [spot(index[t]!), spot(index[t + 1]!), spot(index[t + 2]!)];
		const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
		const [vx, vy, vz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
		const size = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
		const long = Math.max(
			Math.hypot(ux, uy, uz),
			Math.hypot(vx, vy, vz),
			Math.hypot(ux - vx, uy - vy, uz - vz)
		);
		if (size > 0.004 * long) out.push(index[t]!, index[t + 1]!, index[t + 2]!);
	}
	return out;
}
