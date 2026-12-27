// The room as the rays see it: every triangle with its facing and the share of light it sends on.
import { InstancedMesh, type Material, Matrix4, Mesh, Vector3 } from 'three';
import type { Bakes } from '../../engine/rooms/material';
import type { Hall } from '../../engine/rooms/hall';

export type Soup = {
	/** Nine numbers per triangle: three corners. */
	corners: Float32Array;
	/** Three numbers per triangle each. */
	normals: Float32Array;
	albedo: Float32Array;
};

export function soupOf(hall: Hall): Soup {
	const list: { mesh: Mesh; tris: number; copies: number }[] = [];
	for (const mesh of hall.object.children) {
		if (!(mesh instanceof Mesh) || !mesh.userData.bakes) continue;
		const { index, attributes } = mesh.geometry;
		const tris = (index ? index.count : attributes.position!.count) / 3;
		list.push({ mesh, tris, copies: mesh instanceof InstancedMesh ? mesh.count : 1 });
	}
	const total = list.reduce((sum, { tris, copies }) => sum + tris * copies, 0);
	const soup: Soup = {
		corners: new Float32Array(total * 9),
		normals: new Float32Array(total * 3),
		albedo: new Float32Array(total * 3)
	};
	let at = 0;
	for (const { mesh, tris, copies } of list)
		for (let c = 0; c < copies; c++) at = lay(soup, mesh, tris, c, at);
	return soup;
}

const matrix = new Matrix4();
const own = new Matrix4();
const v = [new Vector3(), new Vector3(), new Vector3()] as const;
const [ab, ac] = [new Vector3(), new Vector3()];

function lay(soup: Soup, mesh: Mesh, tris: number, copy: number, at: number): number {
	const { index, attributes } = mesh.geometry;
	const position = attributes.position!;
	const colour = attributes.color;
	matrix.copy(mesh.matrix);
	if (mesh instanceof InstancedMesh) {
		mesh.getMatrixAt(copy, own);
		matrix.multiply(own);
	}
	const flips = matrix.determinant() < 0;
	const { albedo } = (mesh.material as Material).userData.bakes as Bakes;
	for (let t = 0; t < tris; t++, at++) {
		const tint = [0, 0, 0];
		for (let k = 0; k < 3; k++) {
			const i = index ? index.getX(t * 3 + k) : t * 3 + k;
			v[k]!.fromBufferAttribute(position, i)
				.applyMatrix4(matrix)
				.toArray(soup.corners, at * 9 + k * 3);
			if (colour) for (let c = 0; c < 3; c++) tint[c]! += colour.getComponent(i, c) / 3;
		}
		ab.subVectors(v[1], v[0]);
		ac.subVectors(v[2], v[0]);
		ab.cross(ac).normalize();
		if (flips) ab.negate();
		ab.toArray(soup.normals, at * 3);
		for (let c = 0; c < 3; c++)
			soup.albedo[at * 3 + c] = Math.min(albedo[c]! * (colour ? tint[c]! : 1), 0.92);
	}
	return at;
}
