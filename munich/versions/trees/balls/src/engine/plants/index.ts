// First trees: one simple crown and trunk per mapped tree, drawn as instances.
import {
	Color,
	CylinderGeometry,
	Group,
	IcosahedronGeometry,
	InstancedMesh,
	Matrix4,
	MeshStandardMaterial,
	Quaternion,
	Vector3
} from 'three';
import { CORE, inBox } from '../../city/geo';
import { PROPS } from '../../city/layers';
import type { HeightAt } from '../../city/height';
import type { Arrays } from '../../city/pack';
import { weathered } from '../surface';

const TREE = PROPS.indexOf('tree');
const rand = (n: number) => {
	const v = Math.sin(n * 127.1) * 43758.5453;
	return v - Math.floor(v);
};

type Spot = [number, number];

/** The centre's trees have round crowns and cast shadows; far ones are cheap shapes. */
export function buildTrees(arrays: Arrays, height: HeightAt): Group {
	const at = arrays.at as Int32Array;
	const near: Spot[] = [];
	const far: Spot[] = [];
	for (let i = 0; i < at.length; i += 3) {
		if (at[i] !== TREE) continue;
		const spot: Spot = [at[i + 1]! / 100, at[i + 2]! / 100];
		(inBox(spot[0], spot[1], CORE) ? near : far).push(spot);
	}
	const group = new Group();
	group.name = 'trees';
	group.add(...stand(near, height, 1, true), ...stand(far, height, 0, false));
	return group;
}

function stand(spots: Spot[], height: HeightAt, detail: number, near: boolean): InstancedMesh[] {
	const leaves = weathered(new MeshStandardMaterial({ roughness: 1, flatShading: true }), {
		soak: 0.2,
		film: 0.5
	});
	const bark = new MeshStandardMaterial({ color: 0x4d4034, roughness: 1 });
	const crown = new InstancedMesh(new IcosahedronGeometry(1, detail), leaves, spots.length);
	const trunk = new InstancedMesh(new CylinderGeometry(0.12, 0.2, 1, 5), bark, spots.length);
	const m = new Matrix4();
	const q = new Quaternion();
	const up = new Vector3(0, 1, 0);
	const colour = new Color();
	spots.forEach(([x, z], i) => {
		const tall = 8 + rand(i + 1) * 9;
		const wide = tall * (0.26 + rand(i + 2) * 0.1);
		const y = height(x, z);
		q.setFromAxisAngle(up, rand(i + 3) * 6.28);
		m.compose(new Vector3(x, y + tall * 0.62, z), q, new Vector3(wide, tall * 0.38, wide));
		crown.setMatrixAt(i, m);
		crown.setColorAt(i, colour.setHSL(0.22 + rand(i + 4) * 0.05, 0.36, 0.16 + rand(i + 5) * 0.07));
		m.compose(new Vector3(x, y + tall * 0.18, z), q, new Vector3(1, tall * 0.4, 1));
		trunk.setMatrixAt(i, m);
	});
	const meshes = near ? [crown, trunk] : [crown];
	for (const mesh of meshes) {
		mesh.castShadow = near;
		mesh.receiveShadow = near;
		mesh.computeBoundingSphere();
	}
	return meshes;
}
