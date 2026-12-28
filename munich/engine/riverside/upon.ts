// What lies upon the bridges and beside them and is not moulded of stone: the streets with their
// rails, the water on the weir, and the hill the Monopteros stands on.
import {
	type BufferGeometry,
	Group,
	type Material,
	Mesh,
	type MeshStandardMaterial,
	type Object3D
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Pt } from '../../city/geo';
import type { HeightAt } from '../../city/height';
import { BRIDGES } from './bridges';
import { siteOf, streetOf } from './bridges/raise';
import { falling, veil, wehrsteg } from './bridges/weir';
import { hillGrass, hillShape } from './hill';
import { paving } from './paving';

export const meshOf = (name: string, geometry: BufferGeometry, material: Material): Mesh => {
	const mesh = new Mesh(geometry, material);
	mesh.name = name;
	mesh.castShadow = mesh.receiveShadow = true;
	mesh.matrixAutoUpdate = false;
	return mesh;
};

/** The three of them, in the order of their shapes. */
const NAMES = ['streets on bridges', 'water on the weir', 'hill of the Monopteros'] as const;

/** `height` is the land without its bridges, `trams` the tracks that run over them. A small city
 * reads these shapes from a file (stream/riverside). */
export function uponShapes(height: HeightAt, trams: readonly Pt[][]): BufferGeometry[] {
	const each = BRIDGES.map((bridge) => streetOf(bridge, siteOf(bridge, height), trams));
	const streets = mergeGeometries(each);
	for (const g of each) g.dispose();
	return [streets, veil(siteOf(wehrsteg, height)), hillShape(height)];
}

export type Upon = {
	object: Object3D;
	/** The lawn of the hill, for whoever makes grass grow. */
	turf: MeshStandardMaterial;
	/** The river has another height now: the water on the weir falls as far as it. */
	fallsTo(height: HeightAt): void;
	dispose(): void;
};

export function layUpon(shapes: readonly BufferGeometry[]): Upon {
	const [deck, water, turf] = [paving(), falling(), hillGrass()];
	const of = [deck, water, turf];
	const all = NAMES.map((name, i) => meshOf(name, shapes[i]!, of[i]!));
	const [street, weir] = all as [Mesh, Mesh, Mesh];
	street.castShadow = weir.castShadow = false;
	const object = new Group();
	object.add(...all);
	return {
		...{ object, turf },
		fallsTo(height) {
			weir.geometry.dispose();
			weir.geometry = veil(siteOf(wehrsteg, height));
		},
		dispose() {
			for (const { geometry } of all) geometry.dispose();
			for (const one of of) one.dispose();
		}
	};
}
