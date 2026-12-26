// The ground meshes: one per surface and part of the city, laid on the terrain.
import { BufferAttribute, BufferGeometry, Color, Group, Mesh, MeshStandardMaterial } from 'three';
import { SURFACES, type Surface } from '../../city/layers';
import type { HeightAt } from '../../city/height';
import type { Arrays } from '../../city/pack';
import { weathered } from '../surface';

const LOOK: Record<Surface, { colour: number; rough: number }> = {
	tram: { colour: 0x6a6762, rough: 0.8 },
	asphalt: { colour: 0x4b4c4f, rough: 0.92 },
	rail: { colour: 0x5e564c, rough: 1 },
	cycle: { colour: 0x7d5048, rough: 0.9 },
	path: { colour: 0xa89c86, rough: 0.95 },
	plaza: { colour: 0xa9a297, rough: 0.8 },
	water: { colour: 0x2f5650, rough: 0.12 },
	grass: { colour: 0x5c7a3a, rough: 1 },
	wood: { colour: 0x46602f, rough: 1 },
	pavement: { colour: 0x908c84, rough: 0.9 }
};
const BLOCK = 512;
const WORDS = 9;

type Bucket = { surface: Surface; pos: number[]; index: number[] };

export function buildGround(arrays: Arrays, height: HeightAt): Group {
	const pieces = arrays.pieces as Int32Array;
	const xz = arrays.xz as Uint16Array;
	const index = arrays.index as Uint32Array;
	const buckets = new Map<string, Bucket>();
	for (let p = 0; p < pieces.length; p += WORDS) {
		const [s, , x0, z0, size, v0, vn, i0, n] = pieces.subarray(p, p + WORDS) as unknown as number[];
		const key = `${s}:${Math.floor(x0! / BLOCK)}:${Math.floor(z0! / BLOCK)}`;
		let b = buckets.get(key);
		if (!b) buckets.set(key, (b = { surface: SURFACES[s!]!, pos: [], index: [] }));
		const base = b.pos.length / 3;
		for (let v = v0!; v < v0! + vn!; v++) {
			const x = x0! + (xz[v * 2]! / 65535) * size!;
			const z = z0! + (xz[v * 2 + 1]! / 65535) * size!;
			b.pos.push(x, height(x, z), z);
		}
		for (let i = i0!; i < i0! + n!; i++) b.index.push(base + index[i]!);
	}
	return meshes(buckets);
}

function meshes(buckets: Map<string, Bucket>): Group {
	const group = new Group();
	group.name = 'map';
	const materials = new Map(
		SURFACES.map((s) => [
			s,
			weathered(
				new MeshStandardMaterial({ color: new Color(LOOK[s].colour), roughness: LOOK[s].rough }),
				{ soak: s === 'water' ? 0 : 0.42, film: 0.08, snow: s !== 'water' }
			)
		])
	);
	for (const b of buckets.values()) {
		const geometry = new BufferGeometry();
		geometry.setAttribute('position', new BufferAttribute(new Float32Array(b.pos), 3));
		upward(b);
		geometry.setIndex(new BufferAttribute(new Uint32Array(b.index), 1));
		geometry.computeVertexNormals();
		const mesh = new Mesh(geometry, materials.get(b.surface));
		mesh.receiveShadow = true;
		mesh.matrixAutoUpdate = false;
		group.add(mesh);
	}
	return group;
}

/** Turns every triangle to face the sky, whichever way the bake wound it. */
function upward({ pos, index }: Bucket): void {
	for (let i = 0; i < index.length; i += 3) {
		const [a, b, c] = [index[i]! * 3, index[i + 1]! * 3, index[i + 2]! * 3];
		const up =
			(pos[b + 2]! - pos[a + 2]!) * (pos[c]! - pos[a]!) -
			(pos[b]! - pos[a]!) * (pos[c + 2]! - pos[a + 2]!);
		if (up < 0) [index[i + 1], index[i + 2]] = [index[i + 2]!, index[i + 1]!];
	}
}
