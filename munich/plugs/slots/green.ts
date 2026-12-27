// A round lawn with its grass, laid by the meadow's own code on a level piece of ground.
import { CircleGeometry, Mesh, MeshStandardMaterial } from 'three';
import type { Frame } from '../../engine/part';
import { chance } from '../../engine/plants/species';
import { weathered } from '../../engine/surface';
import { bare, buildMeadow, type Green, type Meadow } from '../../engine/meadow';
import type { Shown } from '../families';
import { alone, free, room } from './alone';

export type Turf = Partial<Omit<Green, 'edge'>>;
/** Where a turf ends and what stands there: metres inside its edge, and what the gardener does. */
export type Lay = (x: number, z: number, out: Green) => Green;

/** A border cut by hand is no circle, and somebody always walks the same way over a lawn. */
export const round = (radius: number, turf: Turf, seed: number): Lay => {
	const [waves, walked] = [chance(seed, 3) * 6.28, chance(seed, 4) * 3.14];
	return (x, z, out) => {
		const a = Math.atan2(z, x) + waves;
		out.edge = radius + 0.18 * Math.sin(a * 5 + 1) + 0.1 * Math.sin(a * 11) - Math.hypot(x, z);
		Object.assign(out, turf);
		const off = Math.abs(x * Math.sin(walked) - z * Math.cos(walked) - radius * 0.4);
		out.wear = Math.max(out.wear, 0.45 * Math.max(1 - off / 0.5, 0));
		return out;
	};
};

/** Its answers along a grid, for whoever compares two: the meadow keeps them in a picture. */
function answers(lay: Lay, radius: number): number[] {
	const out: number[] = [];
	for (let i = 0; i < 64; i++) {
		const [x, z] = [((i % 8) / 3.5 - 1) * radius, (Math.floor(i / 8) / 3.5 - 1) * radius];
		const { edge, wear, damp, shade } = lay(x, z, bare({} as Green));
		out.push(edge, wear, damp, shade);
	}
	return out;
}

/** The meadow around the origin. `work` may change it before it is drawn. */
export function green(lay: Lay, radius: number, work = (m: Meadow) => m): Shown {
	const meadow = work(buildMeadow({ green: (x, z, out) => lay(x, z, bare(out)), height: () => 0 }));
	const earth = weathered(new MeshStandardMaterial({ color: 0x8f8470, roughness: 0.95 }));
	const floor = new Mesh(
		new CircleGeometry(radius + 1.2, 64).rotateX(-Math.PI / 2),
		meadow.onGreen(earth)
	);
	floor.receiveShadow = true;
	room(meadow.object, [radius], 0.6);
	return alone(
		[floor, meadow.object],
		{
			update(frame: Frame) {
				meadow.update(frame);
				// The rings of blades are made anew for every quality.
				room(meadow.object, [radius], 0.6);
			},
			dispose() {
				meadow.dispose();
				free([floor]);
			}
		},
		answers(lay, radius)
	);
}
