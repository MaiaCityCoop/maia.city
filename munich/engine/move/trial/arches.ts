// Measures the stone over every way through a landmark on the landmark's own model, and compares it
// with the table a mover believes in.
import type { BufferGeometry } from 'three';
import type { HeightAt } from '../../../city/height';
import { Clay } from '../../landmarks/kit/clay';
import type { Way } from '../../landmarks/kit/fort';
import { MODELS } from '../../landmarks/models';
import { WAYS } from '../../landmarks/passages';
import { VAULTS } from '../../landmarks/arches';
import { flyDrone, launch } from '../drone';
import type { Space } from '../space';
import { newWish } from '../wish';

/** Nothing falls through where two pieces meet. */
const SEAM = 1e-7;

/** The three corners of a piece of stone, one after the other: x, y and z of each. */
type Stone = readonly [
	...[ax: number, ay: number, az: number],
	...[bx: number, by: number, bz: number],
	...[cx: number, cy: number, cz: number]
];

/** The pieces of a model over the ground that a way covers. A model has tens of thousands of them,
 * and to look through all of them at every step of a way takes half a minute for the whole city. */
function over(g: BufferGeometry, { from, to, wide }: Way): Stone[] {
	const at = g.getAttribute('position').array;
	const index = g.getIndex()!.array;
	const west = Math.min(from[0], to[0]) - wide;
	const east = Math.max(from[0], to[0]) + wide;
	const north = Math.min(from[1], to[1]) - wide;
	const south = Math.max(from[1], to[1]) + wide;
	const found: Stone[] = [];
	for (let i = 0; i < index.length; i += 3) {
		const [a, b, c] = [index[i]! * 3, index[i + 1]! * 3, index[i + 2]! * 3];
		const [ax, bx, cx] = [at[a]!, at[b]!, at[c]!];
		if (Math.max(ax, bx, cx) < west || Math.min(ax, bx, cx) > east) continue;
		const [az, bz, cz] = [at[a + 2]!, at[b + 2]!, at[c + 2]!];
		if (Math.max(az, bz, cz) < north || Math.min(az, bz, cz) > south) continue;
		found.push([ax, at[a + 1]!, az, bx, at[b + 1]!, bz, cx, at[c + 1]!, cz]);
	}
	return found;
}

/** The height of the lowest stone straight above a point, or Infinity. */
function above(stones: readonly Stone[], x: number, y: number, z: number): number {
	let low = Infinity;
	for (const [ax, ay, az, bx, by, bz, cx, cy, cz] of stones) {
		const all = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
		// A piece that stands upright has no underside.
		if (Math.abs(all) < 1e-9) continue;
		const a = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / all;
		const b = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / all;
		if (a < -SEAM || b < -SEAM || a + b > 1 + SEAM) continue;
		const at = a * ay + b * by + (1 - a - b) * cy;
		if (at >= y && at < low) low = at;
	}
	return low;
}

/** Every place where the table is too high or leaves stone out. */
export function wrongArches(height: HeightAt): string[] {
	const wrong: string[] = [];
	for (const [name, ways] of Object.entries(WAYS)) {
		const clay = new Clay(1);
		MODELS.find((m) => m.name.startsWith(name))!.make(clay, height);
		const model = clay.geometry();
		ways.forEach((way, k) => {
			const { from, to, wide } = way;
			const stones = over(model, way);
			const [high, t0, t1] = VAULTS[name]![k]!;
			const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
			for (let t = 0; t <= 1; t += 0.05)
				for (const s of [-0.42, 0, 0.42]) {
					const x = from[0] + (to[0] - from[0]) * t - ((to[1] - from[1]) / long) * s * wide;
					const z = from[1] + (to[1] - from[1]) * t + ((to[0] - from[0]) / long) * s * wide;
					const ground = height(x, z);
					const clear = above(stones, x, ground + 0.8, z) - ground;
					if (clear === Infinity) continue;
					if (clear < high - 0.15) wrong.push(`${name} ${k}: ${clear} m`);
					if (t < t0 - 0.02 || t > t1 + 0.02) wrong.push(`${name} ${k}: stone at ${t}`);
				}
		});
	}
	return wrong;
}

/**
 * Sends a drone straight at the first arch of the old town hall, `up` metres over the ground.
 * Returns how many metres it came out behind the house; less than 0 when it did not.
 */
export function flyThrough(space: Space, height: HeightAt, up: number): number {
	const { from, to } = WAYS['Altes Rathaus']![0]!;
	const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
	const long = Math.hypot(dx, dz);
	const [x, z] = [from[0] - (dx / long) * 12, from[1] - (dz / long) * 12];
	const d = launch(x, height(x, z) + up, z, Math.atan2(dx, -dz), 0, space);
	Object.assign(d, { x, z, y: height(x, z) + up, holds: false });
	const wish = { ...newWish(), ahead: 1 };
	const still = { wind: 0, windTo: [1, 0] as [number, number] };
	for (let i = 0; i < 60 * 14; i++) flyDrone(d, wish, 1 / 60, space, still, i / 60);
	return ((d.x - from[0]) * dx + (d.z - from[1]) * dz) / long - long;
}
