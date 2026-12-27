// Looks into the mirrors of a motorcycle that rides down Maximilianstrasse: does the ray from the
// rider's eye go back along the road, and do the houses in the glass stand where the map has them.
import { Vector2, Vector3 } from 'three';
import { MAKES } from '../makes';
import { BEHIND, houseBeside } from '../rear';
import type { Space } from '../space';
import { facing } from '../things/mirror';

const EYE = MAKES.motorcycle.eye;
/** On the street, and its heading. */
const ROAD = { x: 420, z: -166, yaw: 1.833 } as const;

export function mirrors(space: Space) {
	return ([1, -1] as const).map((side) => {
		const at = [side * 0.34, 1.27, 0.34] as const;
		const see = new Vector3(at[0] - EYE[0], at[1] - EYE[1], at[2] - EYE[2]).normalize();
		const back = see.reflect(new Vector3(...facing([...at], EYE))).z;
		const y = space.height(ROAD.x, ROAD.z);
		const found = houseBeside(space, { ...ROAD, y }, side, new Vector2()).x;
		const free = (d: number) => {
			const x = ROAD.x - Math.sin(ROAD.yaw) * BEHIND - Math.cos(ROAD.yaw) * side * d;
			const z = ROAD.z + Math.cos(ROAD.yaw) * BEHIND - Math.sin(ROAD.yaw) * side * d;
			return space.free(x, y + 2.6, z, 0.15, 0.5);
		};
		return { side, found, back, before: free(found / 1.13), behind: free(found) };
	});
}
