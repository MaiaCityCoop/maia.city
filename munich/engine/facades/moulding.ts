// Pieces that several parts of a house are made of: rails with a profile, slabs and rods. All are
// laid down in the axes of a wall.
import { type Axes, face, type Spot } from './frame';
import type { Skin, Soup } from './soup';

/** Height and depth, from the wall at the bottom, round the front, back to the wall. */
export type Profile = readonly (readonly [y: number, out: number])[];

/** A profile drawn along the wall from u0 to u1, closed at both ends unless it goes on there. */
export function rail(
	soup: Soup,
	axes: Axes,
	[u0, u1]: readonly [number, number],
	y: number,
	profile: Profile,
	skin: Skin,
	ends = true
): void {
	for (let i = 1; i < profile.length; i++) {
		const [[ya, oa], [yb, ob]] = [profile[i - 1]!, profile[i]!];
		const spots = [
			axes.at(u0, y + ya, oa),
			axes.at(u1, y + ya, oa),
			axes.at(u1, y + yb, ob),
			axes.at(u0, y + yb, ob)
		];
		face(soup, spots, axes.way(0, -(ob - oa), yb - ya), skin, [
			[u0, y + ya],
			[u1, y + ya],
			[u1, y + yb],
			[u0, y + yb]
		]);
	}
	if (!ends) return;
	for (const [u, way] of [
		[u0, -1],
		[u1, 1]
	] as const)
		face(
			soup,
			profile.map(([dy, out]) => axes.at(u, y + dy, out)),
			axes.way(way, 0, 0),
			skin,
			profile.map(([dy, out]) => [u + out, y + dy] as const)
		);
}

/** A box on the wall: from and to along it, up it and out of it. Its back is left out. */
export function slab(
	soup: Soup,
	axes: Axes,
	u: readonly [number, number],
	y: readonly [number, number],
	out: readonly [number, number],
	skin: Skin
): void {
	const spot = (i: number, j: number, k: number) => axes.at(u[i]!, y[j]!, out[k]!);
	const flat = (spots: Spot[], n: Spot, wide: number, high: number) =>
		face(soup, spots, n, skin, [
			[u[0], y[0]],
			[u[0] + wide, y[0]],
			[u[0] + wide, y[0] + high],
			[u[0], y[0] + high]
		]);
	const [w, h, d] = [u[1] - u[0], y[1] - y[0], out[1] - out[0]];
	flat([spot(0, 0, 1), spot(1, 0, 1), spot(1, 1, 1), spot(0, 1, 1)], axes.n, w, h);
	flat([spot(0, 1, 0), spot(1, 1, 0), spot(1, 1, 1), spot(0, 1, 1)], axes.way(0, 1, 0), w, d);
	flat([spot(0, 0, 0), spot(1, 0, 0), spot(1, 0, 1), spot(0, 0, 1)], axes.way(0, -1, 0), w, d);
	flat([spot(0, 0, 0), spot(0, 0, 1), spot(0, 1, 1), spot(0, 1, 0)], axes.way(-1, 0, 0), d, h);
	flat([spot(1, 0, 0), spot(1, 0, 1), spot(1, 1, 1), spot(1, 1, 0)], axes.way(1, 0, 0), d, h);
}

/** An upright pipe as five of its eight sides; the three at the wall nobody sees. */
export function pipe(
	soup: Soup,
	axes: Axes,
	u: number,
	y: readonly [number, number],
	out: number,
	r: number,
	skin: Skin
): void {
	const at = (i: number): [number, number] => {
		const a = ((i - 0.5) / 4) * Math.PI;
		return [-Math.cos(a) * r, Math.sin(a) * r];
	};
	for (let i = 0; i < 5; i++) {
		const [[a, b], [c, d]] = [at(i), at(i + 1)];
		face(
			soup,
			[
				axes.at(u + a, y[0], out + b),
				axes.at(u + c, y[0], out + d),
				axes.at(u + c, y[1], out + d),
				axes.at(u + a, y[1], out + b)
			],
			axes.way(a + c, 0, b + d + 1e-3),
			skin,
			[
				[i, y[0]],
				[i + 1, y[0]],
				[i + 1, y[1]],
				[i, y[1]]
			]
		);
	}
}
