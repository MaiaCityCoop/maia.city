// What the bridge has again and again is moulded once and set down as often as it stands there: its
// twelve arches, and more than four hundred panels of railing. Written out one by one they were ten
// megabytes on the graphics card.
import { BufferAttribute, BufferGeometry, InstancedMesh, type Material, Matrix4 } from 'three';
import { Form, type V3 } from './form';

/** Sets down what is told in metres along a straight line: `long` of them reach from `a` to `b`,
 * however that climbs, and what is upright stays upright. */
export function between(a: V3, b: V3, long: number): Matrix4 {
	const [x, y, z] = [0, 1, 2].map((i) => (b[i]! - a[i]!) / long) as [number, number, number];
	const flat = Math.hypot(x, z);
	const [ux, uz] = [x / flat, z / flat];
	return new Matrix4().set(
		...[x, 0, -uz, a[0]],
		...[y, 1, 0, a[1]],
		...[z, 0, ux, a[2]],
		0,
		0,
		0,
		1
	);
}

export function many(
	name: string,
	make: (f: Form) => void,
	places: readonly Matrix4[],
	material: Material
): InstancedMesh {
	const form = new Form();
	make(form);
	const mesh = new InstancedMesh(form.build(), material, places.length);
	places.forEach((m, i) => mesh.setMatrixAt(i, m));
	mesh.computeBoundingSphere();
	mesh.name = name;
	mesh.castShadow = mesh.receiveShadow = true;
	mesh.matrixAutoUpdate = false;
	return mesh;
}

/** The same shape at some places, as one: for whoever reads its corners instead of drawing it. */
export function setDown(shape: BufferGeometry, places: readonly Matrix4[]): BufferGeometry {
	const [{ position }, index] = [shape.attributes, shape.index!];
	const { count } = position!;
	const at = new Float32Array(count * 3 * places.length);
	const corners = new Uint32Array(index.count * places.length);
	const from = position!.array;
	places.forEach(({ elements: e }, k) => {
		for (let i = 0; i < count; i++) {
			const [x, y, z] = [from[i * 3]!, from[i * 3 + 1]!, from[i * 3 + 2]!];
			for (let c = 0; c < 3; c++)
				at[(k * count + i) * 3 + c] = e[c]! * x + e[c + 4]! * y + e[c + 8]! * z + e[c + 12]!;
		}
		for (let i = 0; i < index.count; i++)
			corners[k * index.count + i] = index.array[i]! + k * count;
	});
	return new BufferGeometry()
		.setAttribute('position', new BufferAttribute(at, 3))
		.setIndex(new BufferAttribute(corners, 1));
}
