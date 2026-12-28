// The buildings' plain bodies: one mesh per part of the city, in their wall and roof colours. The
// houses with faces draw the same geometry with another material, and then the plain ones rest.
import { type BufferGeometry, Group, Mesh, MeshStandardMaterial, type Object3D } from 'three';
import type { HeightAt } from '../../city/height';
import type { Arrays } from '../../city/pack';
import { weathered } from '../surface';
import { shell } from '../yards/gate/shell';
import { groundUnder } from '../yards/gate/under';
import { waysIn } from '../yards/plan';
import { bodies, cellOf } from './bodies';
import { crestOf } from './crest';
import { type Baked, readHouses, type House } from './houses';
import { roofs } from './roofs';
import { roofscape } from './roofscape';
import type { Soup } from './soup';

/** Colours are kept as they are painted; light needs them linear. */
export const LINEAR = 'diffuseColor.rgb = pow(diffuseColor.rgb, vec3(2.2));';

/** Walls and roofs of some houses, one pile per part of the city, and the ways through them. */
export function piles(houses: House[], baked: Baked, ways = true): Soup[] {
	const walls = houses.map((h) => ({
		...{ ...h, at: { ...h.at, to: h.at.from } },
		crest: crestOf(h, baked)
	}));
	const out = bodies(walls, baked);
	for (const h of houses) roofs(out.get(cellOf(h))!, h, baked);
	const by = new Map(houses.map((h) => [h.i, h]));
	for (const h of ways ? houses : [])
		for (const way of h.land?.ways ?? [])
			if (way.outer.house === h.i) shell(out.get(cellOf(h))!, way, (i) => by.get(i));
	return [...out.values()];
}

/** Tells the houses where the pavement lies before them and which ways lead through them; `ground`
 * is the map's own, which the floors of the gateways must cover as it is drawn. */
export function settled(
	houses: House[],
	arrays: Arrays,
	height: HeightAt,
	ground?: Arrays
): House[] {
	const by = new Map<number, ReturnType<typeof waysIn>>();
	const all = waysIn(arrays, height);
	for (const way of all) for (const i of way.houses) by.set(i, [...(by.get(i) ?? []), way]);
	const under = ground && groundUnder(ground, all, height);
	for (const h of houses) h.land = { height, ways: by.get(h.i) ?? [], under };
	return houses;
}

type Skip = (building: number) => boolean;
type Beyond = (x: number, z: number) => boolean;

export class Blocks extends Group {
	override name = 'blocks';
	/** The houses with faces; while they show, the plain bodies would only be drawn twice. */
	faces?: Object3D;
	/** The faces' own material, for whoever adds to a house what looks like a part of it. */
	skin?: MeshStandardMaterial;
	readonly houses: House[];
	readonly geometries: BufferGeometry[];
	private bodies = new Group();

	/** `ground` is for settled(); `beyond` leaves out what is too far for a small city (pocket.ts). */
	constructor(
		arrays: Arrays,
		skip: Skip,
		height?: HeightAt,
		ground?: Arrays,
		beyond: Beyond = () => false
	) {
		super();
		const all = readHouses(arrays).filter((h) => !beyond(h.rings[0]![0]!.ax, h.rings[0]![0]!.az));
		if (height) settled(all, arrays, height, ground);
		this.houses = all.filter((h) => !skip(h.i));
		const material = weathered(new MeshStandardMaterial({ vertexColors: true, roughness: 0.88 }), {
			colour: LINEAR
		});
		const baked = arrays as unknown as Baked;
		this.geometries = piles(this.houses, baked).map((s) => s.geometry());
		// A landmark's plain body stands in for it until the faces, and with them the model, show.
		const plain = piles(
			all.filter((h) => skip(h.i)),
			baked
		);
		for (const geometry of [...this.geometries, ...plain.map((s) => s.geometry())])
			this.bodies.add(solid(geometry, material));
		this.add(this.bodies, roofscape(this.houses, baked, arrays.sheds));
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
export const buildBlocks = (
	arrays: Arrays,
	skip: Skip,
	height?: HeightAt,
	ground?: Arrays,
	beyond?: Beyond
): Group => new Blocks(arrays, skip, height, ground, beyond);
