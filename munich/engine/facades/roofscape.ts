// What stands on the roofs of the city outside the ring, chimneys, lift houses, air plants, panels
// and domes, and the sheds in the yards of the whole city: all copies of one box. Each part of the city is one draw, and only the parts around the
// eye are drawn at all; farther off such a box is smaller than a pixel.
import {
	BoxGeometry,
	BufferAttribute,
	Color,
	Group,
	InstancedMesh,
	LOD,
	Matrix4,
	MeshStandardMaterial,
	Object3D,
	Vector3
} from 'three';
import { weathered } from '../surface';
import { chimneysOn, decksOn, type Thing } from './furniture';
import type { Baked, House } from './houses';
import { Rooftop } from './rooftop';

const CELL = 704;
/** Metres from the eye to the middle of a part that is still drawn. */
const REACH = 1700;

/** A box that stands on the ground at 0 and has no bottom; its lid is sooty. */
export function boxed(): BoxGeometry {
	const box = new BoxGeometry(2, 1, 2).translate(0, 0.5, 0);
	const { index } = box;
	// Three.js lists the sides +x, -x, +y, -y, +z, -z with six numbers each.
	const kept = [...index!.array].filter((_, i) => Math.floor(i / 6) !== 3);
	box.setIndex(kept);
	const shade = new Float32Array(24 * 3).fill(1);
	shade.fill(0.62, 8 * 3, 12 * 3);
	box.setAttribute('color', new BufferAttribute(shade, 3));
	box.deleteAttribute('uv');
	return box;
}

const side = new Vector3();
const up = new Vector3();
const back = new Vector3();
/** Where one box goes: turned with its house, sized, and leaning back if it is a panel. */
export function matrixOf({ at, along, half, high, lean = 0 }: Thing, out: Matrix4): Matrix4 {
	side.set(...along);
	up.set(0, 1, 0);
	back.crossVectors(side, up);
	if (lean) {
		up.applyAxisAngle(side, lean);
		back.applyAxisAngle(side, lean);
	}
	out.makeBasis(
		side.clone().multiplyScalar(half[0]),
		up.clone().multiplyScalar(high),
		back.clone().multiplyScalar(half[1])
	);
	return out.setPosition(at[0], at[1] + (lean ? 0.2 : 0), at[2]);
}

export function thingsOn(h: House, c: Baked): Thing[] {
	const size = Math.abs(h.rings[0]!.reduce((n, s) => n + s.ax * s.bz - s.bx * s.az, 0) / 2);
	if (h.bottom > 0 || size < 60 || h.style === 'shed' || h.style === 'solemn') return [];
	const roof = new Rooftop(h, c);
	if (h.cover === 'deck') return decksOn(h, roof, size);
	return roof.rise < 2.5 ? [] : chimneysOn(h, roof, size, 3);
}

/** Boards for bicycles, a garage, the bins behind their fence, a shelter of sheet. */
const SHEDS: readonly Pick<Thing, 'matter' | 'rgb'>[] = [
	{ matter: 'wood', rgb: [122, 106, 88] },
	{ matter: 'plaster', rgb: [176, 170, 158] },
	{ matter: 'wood', rgb: [92, 98, 82] },
	{ matter: 'metal', rgb: [138, 142, 142] }
];

/** The sheds of all yards, as the bake lists them: eight numbers each. */
export function shedsOf(list: ArrayLike<number>): Thing[] {
	return Array.from({ length: Math.floor(list.length / 8) }, (_, i): Thing => {
		const n = (k: number) => list[i * 8 + k]!;
		const turn = n(3) / 1000;
		return {
			...SHEDS[n(7)]!,
			at: [n(0) / 100, n(2) / 100 - 0.3, n(1) / 100],
			along: [Math.cos(turn), 0, Math.sin(turn)],
			half: [n(4) / 200, n(5) / 200],
			high: n(6) / 100 + 0.3
		};
	});
}

/** What chimneys, vents and sheds are painted with, each in its own colour. */
export const thingsMaterial = (): MeshStandardMaterial =>
	weathered(new MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), {
		colour:
			'diffuseColor.rgb = pow(diffuseColor.rgb, vec3(2.2)) * (0.9 + 0.2 * cityNoise(vCity.xz * 0.9 + vCity.y));' +
			// Lids see only the sky; its blue is taken out as in glsl/roofing.ts.
			'diffuseColor.rgb *= mix(vec3(1.0), vec3(1.2, 1.03, 0.78), step(0.5, vUpward.y));'
	});

/** Copies for every house outside the old town and for every yard, by part of the city. */
export function roofscape(
	houses: readonly House[],
	c: Baked,
	sheds: ArrayLike<number> = []
): Group {
	const cells = new Map<string, { x: number; z: number; list: Thing[] }>();
	const lists = houses.filter((h) => !h.core).map((h) => thingsOn(h, c));
	for (const list of [...lists, ...shedsOf(sheds).map((s) => [s])]) {
		if (!list.length) continue;
		const [x, , z] = list[0]!.at;
		const [i, j] = [Math.floor(x / CELL), Math.floor(z / CELL)];
		const key = `${i}:${j}`;
		let cell = cells.get(key);
		if (!cell) {
			cell = { x: (i + 0.5) * CELL, z: (j + 0.5) * CELL, list: [] };
			cells.set(key, cell);
		}
		cell.list.push(...list);
	}
	const group = new Group();
	group.name = 'roofscape';
	const shape = boxed();
	const material = thingsMaterial();
	const [matrix, colour] = [new Matrix4(), new Color()];
	for (const { x, z, list } of cells.values()) {
		const mesh = new InstancedMesh(shape, material, list.length);
		list.forEach((t, k) => {
			matrixOf(t, matrix);
			matrix.elements[12]! -= x;
			matrix.elements[14]! -= z;
			mesh.setMatrixAt(k, matrix);
			mesh.setColorAt(k, colour.setRGB(t.rgb[0] / 255, t.rgb[1] / 255, t.rgb[2] / 255));
		});
		mesh.receiveShadow = true;
		mesh.computeBoundingSphere();
		const lod = new LOD();
		lod.position.set(x, 0, z);
		lod.addLevel(mesh, 0).addLevel(new Object3D(), REACH);
		group.add(lod);
	}
	return group;
}
