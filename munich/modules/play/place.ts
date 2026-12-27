// The place of a module in the city: how its own metres lie on the ground, what stands there, and
// the floor it may bring with it, such as the pitch on a roof.
import { type Body, box } from '../../engine/body';
import type { Indoors } from '../../engine/move/space';
import type { HeightAt } from '../../city/height';
import { ABI, type Manifest, type Place, START } from '../door/contract';

export type Flat = { x: number; z: number };

/** From the place's own metres into the city's, and back. */
export function toCity({ at, turn }: Place, x: number, z: number): Flat {
	const [c, s] = [Math.cos(turn), Math.sin(turn)];
	return { x: at[0] + x * c - z * s, z: at[1] + x * s + z * c };
}
export function toPlace({ at, turn }: Place, x: number, z: number): Flat {
	const [c, s] = [Math.cos(turn), Math.sin(turn)];
	const [dx, dz] = [x - at[0], z - at[1]];
	return { x: dx * c + dz * s, z: -dx * s + dz * c };
}
/** Height of the place's own zero over the sea of the city. */
export const floorOf = ({ at, up = 0 }: Place, height: HeightAt): number =>
	height(at[0], at[1]) + up;

/** Whether a point of the place's own metres lies in it, or no farther than `edge` beside it. */
export const within = ({ size: [w, , d] }: Place, { x, z }: Flat, edge = 0): boolean =>
	Math.abs(x) <= w / 2 + edge && Math.abs(z) <= d / 2 + edge;

/** Whether a point still belongs to a place and to the land around it. */
export const reaches = (place: Place, here: Flat, edge = 0): boolean =>
	within(place, here, edge + (place.around ?? 0));
/** Whether feet at `y` metres over its floor may be meant by it: up to a storey over it, and down
 * into the street under it if that belongs to it. */
export const beside = ({ below = 0 }: Place, y: number): boolean => y < 6 && y > -6 - below;

/** Everything solid of a game, for engine/solid/register.ts. */
export function bodiesOf(list: readonly Manifest[], height: HeightAt): Body[] {
	return list.flatMap(({ place, stands = [] }) =>
		stands.map(({ what, at, size: [long, tall, deep], turn = 0 }) => {
			const { x, z } = toCity(place, ...at);
			const y = place.floor ? floorOf(place, height) : height(x, z);
			return box(what, [x, y, z], [long / 2, deep / 2, tall], place.turn + turn, y - 0.2);
		})
	);
}

/** Whether something of the game stands within `r` of a point of its own metres. */
export function blocked({ stands = [] }: Manifest, { x, z }: Flat, r: number): number {
	let tall = 0;
	for (const { at, size, turn = 0 } of stands) {
		const [c, s] = [Math.cos(turn), Math.sin(turn)];
		const [dx, dz] = [x - at[0], z - at[1]];
		const [u, v] = [Math.abs(dx * c + dz * s), Math.abs(-dx * s + dz * c)];
		if (u < size[0] / 2 + r && v < size[2] / 2 + r) tall = Math.max(tall, size[1]);
	}
	return tall;
}

/** Metres a step may be high, and half as wide as somebody is. */
const [STEP, BODY] = [0.38, 0.28];
/** How far over and under a floor of a game it still has a say. */
const [OVER, UNDER] = [30, 1.2];

/** The floors that games bring along. They know what stands on them, for a room overrules the
 * city's list of solid things. */
export function floorsOf(list: readonly Manifest[], height: HeightAt): Indoors {
	const own = list.filter(({ place }) => place.floor);
	const lies = own.map(({ place }) => floorOf(place, height));
	const at = (x: number, y: number, z: number, edge: number) =>
		own.findIndex(
			({ place }, i) =>
				y > lies[i]! - UNDER && y < lies[i]! + OVER && within(place, toPlace(place, x, z), edge)
		);
	return {
		floor(x, y, z) {
			const i = at(x, y, z, 0);
			return i < 0 || lies[i]! > y ? null : lies[i]!;
		},
		free(x, y, z) {
			const i = at(x, y, z, 0);
			if (i < 0) return null;
			const { place } = own[i]!;
			const here = toPlace(place, x, z);
			if (place.walls && !within(place, here, -BODY)) return false;
			return blocked(own[i]!, here, BODY) <= y - lies[i]! + STEP;
		}
	};
}

/** Metres of a cell of the ground a module is told about, and how many cells there may be. */
const [CELL, CELLS] = [0.5, 48];

/** Milliseconds of one picture that looking around a place may take. */
const SHARE = 0.7;
const nextPicture = () => new Promise<void>((done) => setTimeout(done, 16));

/** What a module is told at its start: its size, its floor, and what stands on it. Looked at row by
 * row over a few pictures, so that none of them waits. */
export async function groundOf(
	manifest: Manifest,
	seed: number,
	height: HeightAt,
	solid: (x: number, y: number, z: number) => number = () => 0
): Promise<Float64Array> {
	const { place, steps } = manifest;
	const [wide, high, deep] = place.size;
	// Half a cell round its middle, or a thin post would slip through between two of them.
	const count = (long: number) => Math.min(Math.max(Math.round(long / CELL), 4), CELLS);
	const [nx, nz] = [count(wide), count(deep)];
	const m = new Float64Array(START + nx * nz * 2);
	m.set([ABI, seed, steps, wide, high, deep, nx, nz]);
	const base = floorOf(place, height);
	await looks(m, START, [wide, deep, nx, nz], place, (x, z, here) => {
		const y = place.floor ? base : height(x, z);
		const edge = Math.max(wide / nx, deep / nz) / 2;
		return [y - base, Math.max(blocked(manifest, here, edge), solid(x, y, z))];
	});
	const { around = 0, below = 0 } = place;
	if (!around) return m;
	// The land around it, in larger cells: how it lies, and where a house or a trunk stands.
	const [far, down] = [wide + around * 2, deep + around * 2];
	const [mx, mz] = [far, down].map((long) => Math.min(Math.ceil(long / COARSE), CELLS)) as [
		number,
		number
	];
	const land = new Float64Array(m.length + 4 + mx * mz * 2);
	land.set(m);
	land.set([around, below, mx, mz], m.length);
	await looks(land, m.length + 4, [far, down, mx, mz], place, (x, z) => {
		const y = height(x, z);
		return [y - base, solid(x, y, z)];
	});
	return land;
}
/** Metres of a cell of the land around a place. */
const COARSE = 1.5;

type Seen = (x: number, z: number, here: Flat) => readonly [floor: number, tall: number];
/** Looks at every cell of a grid around the middle of a place, a few rows in every picture. */
async function looks(
	m: Float64Array,
	first: number,
	[wide, deep, nx, nz]: readonly [number, number, number, number],
	place: Place,
	at: Seen
): Promise<void> {
	let until = performance.now() + SHARE;
	for (let k = 0; k < nz; k++) {
		if (performance.now() > until) {
			await nextPicture();
			until = performance.now() + SHARE;
		}
		for (let i = 0; i < nx; i++) {
			const here = { x: ((i + 0.5) / nx - 0.5) * wide, z: ((k + 0.5) / nz - 0.5) * deep };
			const { x, z } = toCity(place, here.x, here.z);
			const [floor, tall] = at(x, z, here);
			// To the millimetre, so that two computers tell a module the same.
			m[first + k * nx + i] = Math.round(floor * 1000) / 1000;
			m[first + (nz + k) * nx + i] = Math.round(tall * 1000) / 1000;
		}
	}
}
