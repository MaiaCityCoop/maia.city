// Measures the stone over every way through a landmark on the landmark's own model, and compares it
// with the table a mover believes in.
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import type { HeightAt } from '../../../city/height';
import { Clay } from '../../landmarks/kit/clay';
import { MODELS } from '../../landmarks/models';
import { WAYS } from '../../landmarks/passages';
import { VAULTS } from '../../landmarks/arches';
import { flyDrone, launch } from '../drone';
import type { Space } from '../space';
import { newWish } from '../wish';

/** Every place where the table is too high or leaves stone out. */
export function wrongArches(height: HeightAt): string[] {
	const wrong: string[] = [];
	for (const [name, ways] of Object.entries(WAYS)) {
		const clay = new Clay(1);
		MODELS.find((m) => m.name.startsWith(name))!.make(clay, height);
		const mesh = new Mesh(clay.geometry(), new MeshBasicMaterial({ side: DoubleSide }));
		ways.forEach(({ from, to, wide }, k) => {
			const [high, t0, t1] = VAULTS[name]![k]!;
			const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
			for (let t = 0; t <= 1; t += 0.05)
				for (const s of [-0.42, 0, 0.42]) {
					const x = from[0] + (to[0] - from[0]) * t - ((to[1] - from[1]) / long) * s * wide;
					const z = from[1] + (to[1] - from[1]) * t + ((to[0] - from[0]) / long) * s * wide;
					const up = new Raycaster(new Vector3(x, height(x, z) + 0.8, z), new Vector3(0, 1, 0));
					const hit = up.intersectObject(mesh)[0];
					if (!hit) continue;
					const clear = hit.distance + 0.8;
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
