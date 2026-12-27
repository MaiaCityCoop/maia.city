// A wall's own axes: along it, up, and out into the street. What is modelled on a house is laid
// down in these, and turned the right way round here.
import { outward } from './bodies';
import type { Stretch } from './houses';
import type { Skin, Soup } from './soup';

export type Spot = readonly [x: number, y: number, z: number];

export class Axes {
	readonly n: Spot;
	readonly t: Spot;
	/** `floor` is the absolute height that y counts from. */
	constructor(
		private s: Stretch,
		private floor: number
	) {
		this.n = outward(s);
		this.t = [(s.bx - s.ax) / s.length, 0, (s.bz - s.az) / s.length];
	}

	/** A point: metres along from a, up from the floor, out of the wall. */
	at(u: number, y: number, out: number): Spot {
		const { s, n, t } = this;
		return [s.ax + t[0] * u + n[0] * out, this.floor + y, s.az + t[2] * u + n[2] * out];
	}

	/** A direction given the same way. */
	way(u: number, y: number, out: number): Spot {
		const { n, t } = this;
		return [t[0] * u + n[0] * out, y, t[2] * u + n[2] * out];
	}
}

const minus = (a: Spot, b: Spot): Spot => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Spot, b: Spot): Spot => [
	a[1] * b[2] - a[2] * b[1],
	a[2] * b[0] - a[0] * b[2],
	a[0] * b[1] - a[1] * b[0]
];
const dot = (a: Spot, b: Spot) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** A flat face of three or more corners, turned so that it looks towards `n`. */
export function face(
	soup: Soup,
	spots: readonly Spot[],
	n: Spot,
	skin: Skin,
	at: readonly (readonly [number, number])[] = []
): void {
	const real = cross(minus(spots[1]!, spots[0]!), minus(spots[2]!, spots[0]!));
	const len = Math.hypot(...real);
	if (len < 1e-7) return;
	const sign = dot(real, n) < 0 ? -1 : 1;
	const up: Spot = [(real[0] / len) * sign, (real[1] / len) * sign, (real[2] / len) * sign];
	const ids = spots.map((p, i) => soup.corner(p, up, at[i]?.[0] ?? 0, at[i]?.[1] ?? 0, skin));
	for (let i = 2; i < ids.length; i++)
		if (sign > 0) soup.triangle(ids[0]!, ids[i - 1]!, ids[i]!);
		else soup.triangle(ids[0]!, ids[i]!, ids[i - 1]!);
}

/** An upright box without a bottom; `half` is half its size along x and z after turning by `t`. */
export function box(
	soup: Soup,
	middle: Spot,
	t: Spot,
	half: readonly [number, number],
	high: number,
	skin: Skin,
	lid = skin
): void {
	const n: Spot = [t[2], 0, -t[0]];
	const spot = (a: number, b: number, y: number): Spot => [
		middle[0] + t[0] * a * half[0] + n[0] * b * half[1],
		middle[1] + y,
		middle[2] + t[2] * a * half[0] + n[2] * b * half[1]
	];
	const sides = [
		[-1, 1, 1, 1],
		[1, 1, 1, -1],
		[1, -1, -1, -1],
		[-1, -1, -1, 1]
	] as const;
	sides.forEach(([a, b, c, d], i) => {
		const wide = 2 * half[i % 2 ? 1 : 0]!;
		const way: Spot = i % 2 ? [t[0] * a, 0, t[2] * a] : [n[0] * b, 0, n[2] * b];
		face(soup, [spot(a, b, 0), spot(c, d, 0), spot(c, d, high), spot(a, b, high)], way, skin, [
			[0, 0],
			[wide, 0],
			[wide, high],
			[0, high]
		]);
	});
	face(
		soup,
		[spot(-1, -1, high), spot(1, -1, high), spot(1, 1, high), spot(-1, 1, high)],
		[0, 1, 0],
		lid
	);
}
