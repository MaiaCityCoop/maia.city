// What every slot needs to show one thing of the city alone: a row lent to the table a part reads,
// a frame to stand in, and things that are made once however often they are shown.
import {
	BatchedMesh,
	Box3,
	BufferAttribute,
	Group,
	type InstancedBufferGeometry,
	Mesh,
	type Object3D,
	PerspectiveCamera,
	Texture,
	Vector3
} from 'three';
import type { Season, Weather } from '../../film/types';
import { airFor } from '../../engine/air';
import type { Frame } from '../../engine/part';
import { DAY, sunAt } from '../../engine/sun';
import type { Shown } from '../families';
import type { Limits } from '../limits';
import type { Cost } from '../slot';
import { weigh } from './parts';

/** Many parts read their numbers from a table by name. A row stands in it while one thing is made. */
export function lend<K extends PropertyKey, T, R>(
	rows: Record<K, T>,
	key: K,
	row: T,
	work: () => R
): R {
	const own = rows[key];
	rows[key] = row;
	try {
		return work();
	} finally {
		rows[key] = own;
	}
}

/** Pictures that all things of a kind share: drawn at the first wish, and never thrown away. */
export function once<T>(make: () => T): () => T {
	let made: { it: T } | undefined;
	return () => (made ??= { it: make() }).it;
}

/** An object that may live. `rows` are the numbers a print of it has to know; see the gate. */
export function alone(
	parts: readonly Object3D[],
	alive: Partial<Shown> = {},
	rows?: unknown
): Shown {
	const group = new Group();
	group.add(...parts);
	if (rows !== undefined) group.userData.rows = rows;
	return Object.assign(group, alive) as Shown;
}

/**
 * Things that are placed in a shader do not tell three where they are. This tells it the room they
 * take, so a camera can frame them: half a width around a point, by default the foot, and a height.
 */
export function room<O extends Object3D>(
	object: O,
	half: readonly number[],
	high: number,
	at: readonly number[] = [0, 0]
): O {
	const [x, z = x] = half as [number, number?];
	const box = new Box3(new Vector3(-x, 0, -z), new Vector3(x, high, z));
	box.translate(new Vector3(at[0], 0, at[1]));
	object.traverse((o) => {
		const { geometry } = o as Partial<Mesh>;
		if (geometry && (geometry as InstancedBufferGeometry).isInstancedBufferGeometry)
			// Grass lies around a point near the eye, and its corners count from there.
			geometry.boundingBox = box.clone().translate(o.position.clone().negate());
	});
	return object;
}

/** A summer noon seen from eight metres: what a gate or a menu needs when no city stands around. */
export function still(season: Season = 'summer', hour = 13, weather: Weather = 'clear'): Frame {
	const sun = sunAt(DAY[season], hour);
	const camera = new PerspectiveCamera(42, 1, 0.1, 500);
	camera.position.set(5, 2.4, 7);
	const look = new Vector3(0, 1.2, 0);
	camera.lookAt(look);
	camera.updateMatrixWorld();
	const air = airFor(season, weather, hour, sun);
	return { dt: 0, time: 0, camera, look, above: 2.4, sun, air, quality: 'high' };
}

/** Triangles a batch really draws: it also keeps the models that nothing uses at this distance. */
function batched(mesh: BatchedMesh): number {
	let corners = 0;
	for (let i = 0; i < mesh.instanceCount; i++)
		if (mesh.getVisibleAt(i))
			corners += mesh.getGeometryRangeAt(mesh.getGeometryIdAt(i))?.indexCount ?? 0;
	return corners / 3;
}

/**
 * What stands in the object, with the meshes counted that keep their corners in a table and have no
 * places of their own, as people and furniture do; plugs/slots/parts.ts cannot count those.
 */
export function heavy(object: Object3D): Cost {
	const tabled: Mesh[] = [];
	let hidden = 0;
	object.traverse((o) => {
		if (o instanceof BatchedMesh) hidden += (o.geometry.index?.count ?? 0) / 3 - batched(o);
		if (o instanceof Mesh && !o.geometry.index && !o.geometry.attributes.position) tabled.push(o);
	});
	const empty = new BufferAttribute(new Float32Array(0), 3);
	for (const { geometry } of tabled) geometry.setAttribute('position', empty);
	const cost = weigh(object);
	cost.triangles -= hidden;
	for (const { geometry } of tabled) {
		geometry.deleteAttribute('position');
		const { instanceCount } = geometry as InstancedBufferGeometry;
		cost.triangles += (geometry.drawRange.count / 3) * instanceCount;
	}
	cost.mb += pictured(object) / 1e6;
	object.traverse((o) => {
		if (o instanceof Mesh && idle(o)) cost.calls--;
	});
	return cost;
}

/** Rings of grass and other tables that hold nothing this time: three.js never asks to draw them. */
const idle = ({ geometry }: Mesh): boolean =>
	(geometry as InstancedBufferGeometry).instanceCount === 0 || geometry.drawRange.count === 0;

/** Bytes of all pictures its materials hold, each once, with the smaller copies the card makes. */
function pictured(object: Object3D): number {
	const seen = new Set<Texture>();
	object.traverse((o) => {
		for (const material of [(o as Partial<Mesh>).material ?? []].flat())
			for (const value of Object.values(material)) if (value instanceof Texture) seen.add(value);
	});
	let bytes = 0;
	for (const { image, generateMipmaps } of seen) {
		const { width = 0, height = 0, depth = 1 } = (image ?? {}) as Record<string, number>;
		bytes += width * height * depth * 4 * (generateMipmaps ? 4 / 3 : 1);
	}
	return bytes;
}

/** What a thing asks of the card once it stands there: counted, not claimed. */
export function ask(shown: Shown): Cost {
	shown.update?.(still());
	const cost = heavy(shown);
	shown.dispose?.();
	return cost;
}

/** Frees shapes and materials. Shared pictures stay, for others may be showing them. */
export function free(parts: readonly Object3D[]): void {
	for (const part of parts)
		part.traverse((o) => {
			const { geometry, material } = o as Partial<Record<'geometry' | 'material', any>>;
			geometry?.dispose();
			for (const m of [material].flat()) m?.dispose();
		});
}

export const written = (colour: number): string => `#${colour.toString(16).padStart(6, '0')}`;
export const read = (colour: string): number => Number.parseInt(colour.slice(1), 16);
export const listOf = (list: Limits, least: number, most = least): Limits => ({
	list,
	least,
	most
});
export const YES_NO: Limits = { words: ['yes', 'no'] };
export const yes = (b: boolean | undefined): string => (b ? 'yes' : 'no');
