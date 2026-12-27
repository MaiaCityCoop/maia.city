// The street lamps of Munich: tall masts on the ring, cast-iron candelabra with lanterns around the
// royal squares, clusters of round lights in the pedestrian streets, and lamps that hang on a wire
// from house to house where a lane has no room for a post.
import { oval, Shape, type V3 } from './shape';
import { GREEN_IRON, IRON, LAMP, of, STEEL } from './stuff';

/** Where the light of each lamp comes from, in metres over its foot. */
export const LIGHT_AT = { mast: 8.6, candelabra: 4.35, cluster: 4.6, hung: 0 } as const;
export type LampKind = keyof typeof LIGHT_AT;

/** Nine metres of steel with an arm over the carriageway (to -z). */
export function mast(fine: boolean): Shape {
	const s = of(new Shape(), STEEL);
	const sides = fine ? 10 : 5;
	s.turned(
		[0, 0, 0],
		[
			[0.13, 0],
			[0.13, 0.9],
			[0.1, 1],
			[0.055, 8.6],
			[0, 8.62]
		],
		sides
	);
	s.tube(
		[
			[0, 8.35, 0],
			[0, 8.75, -0.35],
			[0, 8.86, -1.25]
		],
		0.035,
		fine ? 6 : 4
	);
	s.box([0, 8.86, -1.6], [0.3, 0.09, 0.82]);
	if (fine) of(s, IRON).box([0, 0.62, 0.128], [0.1, 0.34, 0.02]);
	of(s, LAMP).box([0, 8.808, -1.62], [0.22, 0.02, 0.62]);
	return s;
}

function lantern(s: Shape, at: V3, fine: boolean, size = 1): void {
	const sides = fine ? 6 : 4;
	const [x, y, z] = at;
	const ring = (r: number, h: number) => ({
		points: oval([x, y + h * size, z], r * size, r * size, sides, 2)
	});
	of(s, LAMP).loft([ring(0.115, 0), ring(0.185, 0.44)]);
	of(s, GREEN_IRON).loft([ring(0.02, -0.12), ring(0.13, -0.02), ring(0.125, 0.01)]);
	s.loft([ring(0.215, 0.43), ring(0.2, 0.47), ring(0.08, 0.6), ring(0.05, 0.66), ring(0.0, 0.76)]);
	if (fine)
		for (let i = 0; i < sides; i++) {
			const a = (i / sides) * Math.PI * 2;
			const [c, q] = [Math.cos(a) * size, Math.sin(a) * size];
			s.tube(
				[
					[x + q * 0.117, y, z + c * 0.117],
					[x + q * 0.188, y + 0.44 * size, z + c * 0.188]
				],
				0.01,
				3,
				false
			);
		}
}

/** Cast iron, green-black, with a fluted foot; one lantern on top or three on scrolled arms. */
export function candelabra(fine: boolean): Shape {
	const s = of(new Shape(), GREEN_IRON);
	const sides = fine ? 12 : 6;
	const profile = [
		[0.25, 0],
		[0.25, 0.14],
		[0.2, 0.2],
		[0.17, 0.5],
		[0.19, 0.72],
		[0.13, 0.8],
		[0.085, 1.0],
		[0.07, 2.2],
		[0.09, 2.26],
		[0.058, 2.34],
		[0.045, 3.75],
		[0.085, 3.82],
		[0.05, 3.9],
		[0.03, 4.1]
	] as const;
	s.turned([0, 0, 0], fine ? profile : profile.filter((_, i) => i % 3 === 0 || i === 13), sides);
	for (const side of [-1, 1]) {
		of(s, GREEN_IRON).tube(
			[
				[0, 3.3, 0],
				[side * 0.2, 3.22, 0],
				[side * 0.42, 3.36, 0],
				[side * 0.5, 3.6, 0]
			],
			0.022,
			fine ? 6 : 3
		);
		lantern(s, [side * 0.5, 3.72, 0], fine, 0.86);
	}
	lantern(s, [0, 4.2, 0], fine);
	return s;
}

/** The pedestrian streets' lamps: a dark post with a ring of round lights. */
export function cluster(fine: boolean): Shape {
	const s = of(new Shape(), IRON);
	s.turned(
		[0, 0, 0],
		[
			[0.11, 0],
			[0.11, 0.7],
			[0.075, 0.75],
			[0.06, 4.9],
			[0, 4.95]
		],
		fine ? 10 : 5
	);
	for (let i = 0; i < 4; i++) {
		const a = (i / 4) * Math.PI * 2 + 0.4;
		const [c, q] = [Math.cos(a), Math.sin(a)];
		const y = 4.2 + (i % 2) * 0.42;
		of(s, IRON).tube(
			[
				[0, y, 0],
				[q * 0.5, y, c * 0.5]
			],
			0.022,
			4
		);
		s.turned(
			[q * 0.55, y, c * 0.55],
			[
				[0.2, 0.06],
				[0.2, 0.11],
				[0.06, 0.16],
				[0, 0.17]
			],
			fine ? 12 : 6
		);
		of(s, LAMP).turned(
			[q * 0.55, y, c * 0.55],
			[
				[0, -0.09],
				[0.13, -0.07],
				[0.19, 0],
				[0.19, 0.06]
			],
			fine ? 12 : 6
		);
	}
	return s;
}

/** Its zero is the middle of the wire; the wire itself is stretched by the thing's own length. */
export function hung(fine: boolean): Shape {
	const s = of(new Shape(), IRON);
	s.tube(
		[
			[0, 0, 0],
			[0, -0.25, 0]
		],
		0.015,
		4
	);
	s.turned(
		[0, -0.56, 0],
		[
			[0.27, 0],
			[0.26, 0.05],
			[0.11, 0.24],
			[0.07, 0.34],
			[0, 0.35]
		],
		fine ? 12 : 6
	);
	return of(s, LAMP).turned(
		[0, -0.56, 0],
		[
			[0, -0.1],
			[0.14, -0.08],
			[0.22, 0]
		],
		fine ? 12 : 6
	);
}

/** One metre of steel wire along x, sagging a little; a long lane only stretches it. */
export function wire(): Shape {
	const path = Array.from({ length: 7 }, (_, i): V3 => {
		const t = i / 6 - 0.5;
		return [t, (0.25 - t * t) * -0.9 + 0.225, 0];
	});
	return of(new Shape(), IRON).tube(path, 0.012, 3, false);
}
