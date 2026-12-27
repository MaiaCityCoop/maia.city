// Measures by which the gates judge what was baked: which way faces look, whether one sees through
// the stairs into nothing, and where feet get to.
import { type BufferGeometry, Mesh, Raycaster, Vector3 } from 'three';
import { Hall } from '../../engine/rooms/hall';
import type { Ways } from '../../engine/under/data';
import type { Floors } from '../../engine/under/floors';
import type { Floor } from '../../engine/under/plan';
import { roomFor } from '../../engine/under/stations';
import { frameOf } from '../../engine/under/stations/plain';
import { wellFrame } from '../../engine/under/stations/shape';

/** Share of a mesh's triangles whose corners say another side is the front than their winding. */
export function turnedAway(g: BufferGeometry): number {
	const [pos, nor] = [g.getAttribute('position'), g.getAttribute('normal')];
	const index = g.index?.array ?? Array.from({ length: pos.count }, (_, i) => i);
	const [a, b, c, n] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
	let bad = 0;
	for (let i = 0; i < index.length; i += 3) {
		a.fromBufferAttribute(pos, index[i]!);
		b.fromBufferAttribute(pos, index[i + 1]!).sub(a);
		c.fromBufferAttribute(pos, index[i + 2]!).sub(a);
		if (b.cross(c).dot(n.fromBufferAttribute(nor, index[i]!)) < -1e-9) bad++;
	}
	return bad / (index.length / 3);
}

/** Places over the open part of a floor's stairs from which one looks down and meets nothing. */
export function voids(floor: Floor, ways: Ways): number {
	const [ray, down] = [new Raycaster(), new Vector3(0, -1, 0)];
	const hall = new Hall(roomFor(floor, ways), () => 0);
	hall.build();
	hall.object.updateMatrixWorld(true);
	const solid = hall.object.children.filter((m) => m instanceof Mesh && m !== hall.cards);
	const { wells, turn } = frameOf(floor, ways);
	let bad = 0;
	for (const well of wells.up) {
		const { at, run, high } = wellFrame(well, turn, floor.y);
		for (let d = well.hole + 0.1; d < run; d += 1.3)
			for (const aside of [-0.47, -0.13, 0.04, 0.4]) {
				const [x, z] = at(d, aside * well.wide);
				ray.set(new Vector3(x, high + 0.5, z).applyMatrix4(hall.object.matrix), down);
				if (!ray.intersectObjects(solid).length) bad++;
			}
	}
	hall.dispose();
	return bad;
}

/** Walks on from some places wherever feet can go, a foot's length at a time, until all is found. */
export function wander(
	floors: Floors,
	from: [number, number, number][],
	wanted: Set<string>,
	at: At
) {
	const stack = [...from];
	const seen = new Set<string>();
	while (stack.length && wanted.size) {
		const [x, y, z] = stack.pop()!;
		const key = `${Math.round(x / 0.3)} ${Math.round(y)} ${Math.round(z / 0.3)}`;
		if (seen.has(key)) continue;
		seen.add(key);
		wanted.delete(at(x, y, z));
		for (const [dx, dz] of [
			[0.3, 0],
			[-0.3, 0],
			[0, 0.3],
			[0, -0.3]
		] as const) {
			const h = floors.floor(x + dx, y + 0.38, z + dz);
			if (h === null || Math.abs(h - y) > 0.4 || !floors.free(x + dx, h, z + dz)) continue;
			stack.push([x + dx, h, z + dz]);
		}
	}
}
type At = (x: number, y: number, z: number) => string;
