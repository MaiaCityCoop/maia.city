// The buildings' plain bodies: walls from the baked outlines, roofs from the baked planes, merged
// into one mesh per part of the city so the whole skyline costs a few dozen draw calls.
import { BufferAttribute, BufferGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import type { Arrays } from '../../city/pack';
import { weathered } from '../surface';

const BLOCK = 512;
const INFO = 6;
type Bucket = { pos: number[]; colour: number[]; index: number[] };
type City = {
	info: Float32Array;
	tint: Uint8Array;
	rings: Uint16Array;
	points: Int32Array;
	roofAt: Uint32Array;
	roofXZ: Int32Array;
	roofY: Int16Array;
	roofIndex: Uint16Array;
};

const linear = (v: number) => (v / 255) ** 2.2;

function walls(b: Bucket, c: City, i: number, points: number, sizes: number[]): void {
	const at = i * INFO;
	const ground = c.info[at]!;
	const bottom = ground + c.info[at + 1]! - (c.info[at + 1]! ? 0 : 1.5);
	const eaves = ground + c.info[at + 2]!;
	const rgb = [0, 1, 2].map((k) => linear(c.tint[i * 6 + k]!));
	let p = points;
	for (const size of sizes) {
		for (let k = 0; k < size; k++) {
			const q = p + ((k + 1) % size);
			const [ax, az] = [c.points[(p + k) * 2]! / 100, c.points[(p + k) * 2 + 1]! / 100];
			const [bx, bz] = [c.points[q * 2]! / 100, c.points[q * 2 + 1]! / 100];
			const base = b.pos.length / 3;
			b.pos.push(ax, bottom, az, bx, bottom, bz, bx, eaves, bz, ax, eaves, az);
			for (let n = 0; n < 4; n++) b.colour.push(rgb[0]!, rgb[1]!, rgb[2]!);
			b.index.push(base, base + 2, base + 1, base, base + 3, base + 2);
		}
		p += size;
	}
}

function roof(b: Bucket, c: City, i: number): void {
	const y0 = c.info[i * INFO]! + c.info[i * INFO + 2]!;
	const [v0, i0, , i1] = c.roofAt.subarray(i * 2, i * 2 + 4) as unknown as number[];
	const rgb = [3, 4, 5].map((k) => linear(c.tint[i * 6 + k]!));
	const at = (v: number) => [
		c.roofXZ[v * 2]! / 100,
		y0 + c.roofY[v]! / 100,
		c.roofXZ[v * 2 + 1]! / 100
	];
	for (let t = i0!; t < i1!; t += 3) {
		const [p, q, r] = [0, 1, 2].map((k) => at(v0! + c.roofIndex[t + k]!)) as [
			number[],
			number[],
			number[]
		];
		const up = (q[2]! - p[2]!) * (r[0]! - p[0]!) - (q[0]! - p[0]!) * (r[2]! - p[2]!);
		const base = b.pos.length / 3;
		b.pos.push(...p, ...(up < 0 ? r : q), ...(up < 0 ? q : r));
		for (let n = 0; n < 3; n++) b.colour.push(rgb[0]!, rgb[1]!, rgb[2]!);
		b.index.push(base, base + 1, base + 2);
	}
}

/** `skip` leaves out a building that a landmark model stands in for. */
export function buildBlocks(arrays: Arrays, skip: (building: number) => boolean): Group {
	const c = arrays as unknown as City;
	const buckets = new Map<string, Bucket>();
	let at = 0;
	let point = 0;
	while (at < c.rings.length) {
		const i = c.rings[at]!;
		const count = c.rings[at + 1]!;
		const sizes = [...c.rings.subarray(at + 2, at + 2 + count)];
		const x = c.points[point * 2]! / 100;
		const z = c.points[point * 2 + 1]! / 100;
		const key = `${Math.floor(x / BLOCK)}:${Math.floor(z / BLOCK)}`;
		let b = buckets.get(key);
		if (!b) buckets.set(key, (b = { pos: [], colour: [], index: [] }));
		if (!skip(i)) {
			walls(b, c, i, point, sizes);
			roof(b, c, i);
		}
		point += sizes.reduce((n, s) => n + s, 0);
		at += 2 + count;
	}
	return meshes(buckets);
}

function meshes(buckets: Map<string, Bucket>): Group {
	const group = new Group();
	group.name = 'blocks';
	const material = weathered(
		new MeshStandardMaterial({
			vertexColors: true,
			roughness: 0.88,
			flatShading: true
		})
	);
	for (const b of buckets.values()) {
		const geometry = new BufferGeometry();
		geometry.setAttribute('position', new BufferAttribute(new Float32Array(b.pos), 3));
		geometry.setAttribute('color', new BufferAttribute(new Float32Array(b.colour), 3));
		geometry.setIndex(new BufferAttribute(new Uint32Array(b.index), 1));
		geometry.computeVertexNormals();
		const mesh = new Mesh(geometry, material);
		mesh.castShadow = true;
		mesh.receiveShadow = true;
		mesh.matrixAutoUpdate = false;
		group.add(mesh);
	}
	return group;
}
