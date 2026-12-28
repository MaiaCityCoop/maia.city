// A sheet of ground as a thing of the city, on the page.
import { BufferAttribute, BufferGeometry, type Material, Mesh, Sphere, Vector3 } from 'three';
import type { Sheet } from '../contract';

export function geometryOf({ rows, index, ball: [x, y, z, radius] }: Sheet): BufferGeometry {
	const geometry = new BufferGeometry();
	for (const { name, array, size, unit } of rows)
		geometry.setAttribute(name, new BufferAttribute(array, size, unit));
	geometry.setIndex(new BufferAttribute(index, 1));
	geometry.boundingSphere = new Sphere(new Vector3(x, y, z), radius);
	return geometry;
}

export function sheetMesh(sheet: Sheet, material: Material): Mesh {
	const mesh = new Mesh(geometryOf(sheet), material);
	mesh.matrixAutoUpdate = false;
	mesh.receiveShadow = true;
	return mesh;
}

/** Its corners are counted from `from`; the ball around it is told in the city's own metres. */
export function groundMesh(
	sheet: Sheet,
	from: readonly [number, number, number],
	material: Material
): Mesh {
	const mesh = sheetMesh(sheet, material);
	mesh.geometry.boundingSphere!.center.sub(mesh.position.set(...from));
	mesh.updateMatrix();
	return mesh;
}
