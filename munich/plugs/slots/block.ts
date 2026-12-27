// A block cut out of the ground, as in a museum's model: what lies deeper than the street, such as
// water, has to stand on the floor to be seen, and the cut shows how deep it is.
import { BufferGeometry, Float32BufferAttribute, Mesh, MeshStandardMaterial } from 'three';
import { weathered } from '../../engine/surface';

/**
 * The four cut sides of a square, from its foot up to `topAt`. `foot` and the tops are metres from
 * the street, so the foot is negative; whoever uses it lifts everything by as much.
 */
export function cut(half: number, foot: number, topAt: (x: number, z: number) => number): Mesh {
	const STEPS = Math.round(half * 4);
	const [at, normal, index]: number[][] = [[], [], []];
	const SIDES = [
		[0, 1],
		[1, 0],
		[0, -1],
		[-1, 0]
	] as const;
	for (const [nx, nz] of SIDES) {
		const first = at!.length / 3;
		for (let i = 0; i <= STEPS; i++) {
			const along = (i / STEPS) * 2 * half - half;
			// Seen from outside, the side runs from left to right.
			const [x, z] = [nx * half + nz * along, nz * half - nx * along];
			at!.push(x, foot, z, x, topAt(x, z), z);
			normal!.push(nx, 0, nz, nx, 0, nz);
			const k = first + i * 2;
			if (i < STEPS) index!.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
		}
	}
	const geometry = new BufferGeometry();
	geometry.setAttribute('position', new Float32BufferAttribute(at!, 3));
	geometry.setAttribute('normal', new Float32BufferAttribute(normal!, 3));
	geometry.setIndex(index!);
	// Gravel under loam, as everywhere in Munich, in layers that are never quite level.
	const material = weathered(new MeshStandardMaterial({ color: 0x8a7a60, roughness: 1 }), {
		snow: false,
		colour: `float layer = cityNoise(vec2((vCity.x + vCity.z) * 0.25, vCity.y * 5.0));
			float pebble = cityNoise(vec2((vCity.x + vCity.z) * 9.0, vCity.y * 14.0));
			diffuseColor.rgb *= 0.6 + 0.4 * layer + 0.35 * pebble;`
	});
	const mesh = new Mesh(geometry, material);
	mesh.castShadow = mesh.receiveShadow = true;
	return mesh;
}
