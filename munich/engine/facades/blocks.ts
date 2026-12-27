// The buildings' plain bodies: one mesh per part of the city, in their wall and roof colours. The
// houses with faces draw the same geometry with another material, and then the plain ones rest.
import { type BufferGeometry, Group, Mesh, MeshStandardMaterial, type Object3D } from 'three';
import type { Arrays } from '../../city/pack';
import { weathered } from '../surface';
import { bodies } from './bodies';
import { type Baked, readHouses, type House } from './houses';

/** Colours are kept as they are painted; light needs them linear. */
export const LINEAR = 'diffuseColor.rgb = pow(diffuseColor.rgb, vec3(2.2));';

export class Blocks extends Group {
	override name = 'blocks';
	/** The houses with faces; while they show, the plain bodies would only be drawn twice. */
	faces?: Object3D;
	readonly houses: House[];
	readonly geometries: BufferGeometry[];
	private bodies = new Group();

	constructor(arrays: Arrays, skip: (building: number) => boolean) {
		super();
		const all = readHouses(arrays);
		this.houses = all.filter((h) => !skip(h.i));
		const material = weathered(new MeshStandardMaterial({ vertexColors: true, roughness: 0.88 }), {
			colour: LINEAR
		});
		const baked = arrays as unknown as Baked;
		this.geometries = [...bodies(this.houses, baked).values()].map((s) => s.geometry());
		// A landmark's plain body stands in for it until the faces, and with them the model, show.
		const plain = [
			...bodies(
				all.filter((h) => skip(h.i)),
				baked
			).values()
		];
		for (const geometry of [...this.geometries, ...plain.map((s) => s.geometry())])
			this.bodies.add(solid(geometry, material));
		this.add(this.bodies);
	}

	/** Runs once before every draw, whether the group shows or not. */
	override updateMatrixWorld(force?: boolean): void {
		this.bodies.visible = !this.faces?.visible;
		super.updateMatrixWorld(force);
	}
}

export function solid(geometry: BufferGeometry, material: MeshStandardMaterial): Mesh {
	const mesh = new Mesh(geometry, material);
	mesh.castShadow = true;
	mesh.receiveShadow = true;
	mesh.matrixAutoUpdate = false;
	return mesh;
}

/** `skip` leaves out a building that a landmark model stands in for. */
export const buildBlocks = (arrays: Arrays, skip: (building: number) => boolean): Group =>
	new Blocks(arrays, skip);
