// Whole parts of the city as they were kept in versions/, as plugs like everything else.
import { InstancedBufferGeometry, InstancedMesh, Mesh, type Object3D, type Texture } from 'three';
import type { Layer } from '../../film/types';
import { KEPT } from '../../versions';
import type { Kept, Kit, Lamp, Picture, Shown } from '../../versions/version';
import type { Files } from '../index';
import { materialsOf } from '../shader';
import type { Cost, From, Slot } from '../slot';

/** Without `make` it is the newest, which the city builds itself. */
export type Whole = {
	name: string;
	data: string[];
	make?: (kit: Kit) => Shown | Lamp | Picture | Promise<Shown>;
};

const newest: Whole = { name: 'newest', data: [] };
/** Written out, so that the types turn red when the film gets a layer that has no row here. */
const own: Record<Layer | 'light' | 'picture', Whole> = {
	...{ map: newest, blocks: newest, trees: newest, facades: newest, weather: newest },
	...{ traffic: newest, people: newest, rooms: newest, light: newest, picture: newest }
};

export const parts: Slot<Whole> = {
	name: '',
	version: 1,
	says: 'In: a kit with the map data it was made with, heights, scene, camera, renderer, and `from` for the plugs it asks for. Out: an object and what it does every frame. versions/keep.ts seals its code and everything that code imports.',
	own
};

/** What versions/index.ts lists, as the files of plugs. */
export const whole = (): Files =>
	Object.fromEntries(
		Object.entries(KEPT).flatMap(([part, all]) =>
			Object.entries(all as Record<string, Kept<Shown | Lamp | Picture>>).map(([word, kept]) => {
				const { at, says, broke, data, load } = kept;
				const name = `${part}/${word}`;
				const rests = ['OpenStreetMap contributors, through Overture Maps'];
				const facts = { fits: 1, by: 'maia', at, says, broke, licence: 'ODbL-1.0', rests };
				const ready = async () => ({
					default: { ...facts, thing: { name, data, make: (await load()).make } }
				});
				return [`${name}.json`, ready];
			})
		)
	);

const meshes = (object: Object3D): Mesh[] => {
	const out: Mesh[] = [];
	object.traverse((o) => void (o instanceof Mesh && out.push(o)));
	return out;
};

/** What an object asks of the card when all of it is in view: counted, not claimed. */
export function weigh(object: Object3D): Cost {
	const bytes = new Map<ArrayBufferLike, number>();
	let triangles = 0;
	const all = meshes(object);
	for (const mesh of all) {
		const { index, attributes, drawRange } = mesh.geometry;
		const corners = Math.min((index ?? attributes.position!).count, drawRange.count);
		const times =
			mesh instanceof InstancedMesh
				? mesh.count
				: mesh.geometry instanceof InstancedBufferGeometry
					? mesh.geometry.instanceCount
					: 1;
		triangles += (corners / 3) * times;
		const arrays = [index, ...Object.values(attributes)].map((a) => a?.array);
		if (mesh instanceof InstancedMesh)
			arrays.push(mesh.instanceMatrix.array, mesh.instanceColor?.array);
		for (const a of arrays) if (a) bytes.set(a.buffer, a.buffer.byteLength);
	}
	const mb = [...bytes.values()].reduce((sum, n) => sum + n, 0) / 1e6;
	return { calls: all.length, triangles, mb };
}

/** Takes an object off the card: shapes, materials and the pictures they hold. */
function free(object: Object3D): void {
	for (const mesh of meshes(object)) mesh.geometry.dispose();
	for (const material of materialsOf(object)) {
		for (const value of Object.values(material))
			if ((value as Texture | null)?.isTexture) (value as Texture).dispose();
		material.dispose();
	}
}

/** Sealed code names its programs by hand. With its own name before them, no two versions share one. */
export function named(object: Object3D, name: string): void {
	for (const material of materialsOf(object)) {
		const key = material.customProgramCacheKey();
		material.customProgramCacheKey = () => `${name} ${key}`;
	}
}

/**
 * Builds a whole kept part, or gives null for the newest: `from.make(...build('blocks', kit))`. Call
 * it once for each part, since what is built is known by its function.
 */
export const build = (part: string, kit: (data: string[], from: From) => Promise<Kit>) =>
	[
		async (from: From) => {
			const { name, data, make } = from.use(parts, part);
			if (!make) return null;
			const shown = (await make(await kit(data, from))) as Shown;
			const { object } = shown;
			named(object, name);
			return {
				object,
				update: shown.update.bind(shown),
				cost: weigh(object),
				dispose: () => free(object)
			};
		},
		part
	] as const;
