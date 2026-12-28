// The leaves of the hedges, nearly fifty thousand, in a sixth of the bytes and the same leaves: a leaf
// is one line of a list that holds its four corners, and one normal and one colour for all of them.
// Whole millimetres from the middle of all leaves say where a corner is.
import {
	BufferAttribute,
	InstancedBufferAttribute,
	InstancedBufferGeometry,
	type Material,
	Mesh,
	type MeshStandardMaterial,
	Sphere,
	Vector3
} from 'three';
import { letGo } from '../../render/once';
import type { Mould } from './mould';
import { also } from './skins';

const STEP = 0.001;
/** Three lists of four numbers: the corners of a leaf one after the other. */
const LISTS = ['leafA', 'leafB', 'leafC'] as const;

const CORNER = /* glsl */ `
	vec3 transformed = gl_VertexID == 0 ? leafA.xyz : gl_VertexID == 1 ? vec3(leafA.w, leafB.xy)
		: gl_VertexID == 2 ? vec3(leafB.zw, leafC.x) : leafC.yzw;`;

/** Lets a material draw leaves from such a list. */
export const leafy = (material: MeshStandardMaterial): MeshStandardMaterial =>
	also(material, 'leaves in lists', (shader) => {
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', `#include <common>\nattribute vec4 ${LISTS.join(', ')};`)
			.replace('#include <begin_vertex>', CORNER);
	});

/** All leaves of a mould that holds nothing but leaves of four corners; for a leafy() material. */
export function leavesOf({ p, n, c }: Mould, material: Material): Mesh {
	const [count, all] = [p.length / 12, new Sphere()];
	const [low, top] = [new Vector3(1e9, 1e9, 1e9), new Vector3(-1e9, -1e9, -1e9)];
	const v = new Vector3();
	for (let i = 0; i < p.length; i += 3) {
		v.set(p[i]!, p[i + 1]!, p[i + 2]!);
		low.min(v);
		top.max(v);
	}
	const middle = low.clone().add(top).multiplyScalar(0.5).round();
	const from = middle.toArray();
	const at = LISTS.map(() => new Int16Array(count * 4));
	const [up, hue] = [new Int8Array(count * 4), new Uint16Array(count * 4).fill(0xffff)];
	for (let i = 0; i < count; i++) {
		for (let k = 0; k < 12; k++)
			at[k >> 2]![i * 4 + (k & 3)] = Math.round((p[i * 12 + k]! - from[k % 3]!) / STEP);
		for (let k = 0; k < 3; k++) {
			up[i * 4 + k] = Math.round(n[i * 12 + k]! * 127);
			hue[i * 4 + k] = Math.round(Math.min(c[i * 12 + k]!, 1) * 0xffff);
		}
	}
	const geometry = new InstancedBufferGeometry();
	geometry.setAttribute('position', new BufferAttribute(new Float32Array(12), 3));
	const list = (name: string, numbers: Int8Array | Int16Array | Uint16Array, share: boolean) => {
		const own = new InstancedBufferAttribute(numbers, 4, share);
		letGo(own);
		geometry.setAttribute(name, own);
	};
	for (const [i, name] of LISTS.entries()) list(name, at[i]!, false);
	list('normal', up, true);
	list('color', hue, true);
	geometry.setIndex([0, 1, 2, 0, 2, 3]);
	geometry.instanceCount = count;
	geometry.boundingSphere = all.set(new Vector3(), low.distanceTo(top) / 2 / STEP + 1000);
	const mesh = new Mesh(geometry, material);
	mesh.position.copy(middle);
	mesh.scale.setScalar(STEP);
	mesh.updateMatrix();
	mesh.matrixAutoUpdate = false;
	return mesh;
}
