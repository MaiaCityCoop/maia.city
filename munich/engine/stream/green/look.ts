// What the sheets of hedges, beds and tufts become on the page, in the very materials of the whole
// city (plants/bedding.ts).
import {
	BufferAttribute,
	BufferGeometry,
	InstancedInterleavedBuffer,
	Mesh,
	type MeshStandardMaterial,
	Sphere,
	Vector3
} from 'three';
import { crossed } from '../../plants/bedding';
import type { Sheet } from '../contract';

export function bodyMesh({ rows, index, ball }: Sheet, material: MeshStandardMaterial): Mesh {
	const geometry = new BufferGeometry();
	for (const { name, array, size, unit } of rows)
		geometry.setAttribute(name, new BufferAttribute(array, size, unit));
	geometry.setIndex(new BufferAttribute(index, 1));
	return still(new Mesh(geometry, material), ball);
}

export function tuftMesh({ rows, ball, copies }: Sheet, material: MeshStandardMaterial): Mesh {
	const [{ array, size }] = rows as [Sheet['rows'][number]];
	const geometry = crossed(new InstancedInterleavedBuffer(array, size));
	geometry.instanceCount = copies!;
	return still(new Mesh(geometry, material), ball);
}

function still(mesh: Mesh, [x, y, z, radius]: Sheet['ball']): Mesh {
	mesh.geometry.boundingSphere = new Sphere(new Vector3(x, y, z), radius);
	mesh.receiveShadow = true;
	mesh.matrixAutoUpdate = false;
	return mesh;
}
