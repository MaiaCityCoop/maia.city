// How much of a piece of ground the model of a famous building really stands on. The map draws a
// court or an annexe as part of the building; where the model leaves it out, a body kept there
// would be a wall that nobody sees.
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { within } from '../city/outlines';
import { Clay } from '../engine/landmarks/kit/clay';
import { MODELS } from '../engine/landmarks/models';

type Ring = readonly (readonly [number, number])[];
type Box = { minX: number; maxX: number; minZ: number; maxZ: number };
const DOWN = new Vector3(0, -1, 0);
/** Lower than this it is a step or a kerb. */
const LOW = 1.5;
const GRID = 16;
let made: { mesh: Mesh; box: Box }[] | null = null;

function boxOf(ring: Ring): Box {
	const [xs, zs] = [ring.map(([x]) => x), ring.map(([, z]) => z)];
	return {
		...{ minX: Math.min(...xs), maxX: Math.max(...xs) },
		...{ minZ: Math.min(...zs), maxZ: Math.max(...zs) }
	};
}

/** The models as seen from far away: their bodies without ornament. */
function meshes(): { mesh: Mesh; box: Box }[] {
	made ??= MODELS.map((model) => {
		const clay = new Clay(0);
		model.make(clay, () => 0);
		const shape = clay.geometry();
		shape.computeBoundingBox();
		const { min, max } = shape.boundingBox!;
		return {
			mesh: new Mesh(shape, new MeshBasicMaterial({ side: DoubleSide })),
			box: { minX: min.x, maxX: max.x, minZ: min.z, maxZ: max.z }
		};
	});
	return made;
}

/** The share of a ring over which a model rises, 0 to 1. */
export function builtOn(ring: Ring): number {
	const b = boxOf(ring);
	const near = meshes()
		.filter(({ box: o }) => {
			return o.minX < b.maxX && o.maxX > b.minX && o.minZ < b.maxZ && o.maxZ > b.minZ;
		})
		.map(({ mesh }) => mesh);
	if (!near.length) return 0;
	let [all, built] = [0, 0];
	for (let i = 0; i < GRID; i++)
		for (let k = 0; k < GRID; k++) {
			const x = b.minX + ((i + 0.5) / GRID) * (b.maxX - b.minX);
			const z = b.minZ + ((k + 0.5) / GRID) * (b.maxZ - b.minZ);
			if (!within(ring as [number, number][], x, z)) continue;
			all++;
			const hit = new Raycaster(new Vector3(x, 400, z), DOWN).intersectObjects(near)[0];
			if (hit && hit.point.y > LOW) built++;
		}
	return all ? built / all : 0;
}
