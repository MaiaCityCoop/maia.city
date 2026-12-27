// One kind of ground cut out of the city: a round piece as it lies there, on a rim of earth.
import {
	BufferAttribute,
	BufferGeometry,
	CircleGeometry,
	CylinderGeometry,
	DataArrayTexture,
	DataTexture,
	LinearFilter,
	LinearMipmapLinearFilter,
	Mesh,
	MeshStandardMaterial,
	RepeatWrapping,
	RGBAFormat
} from 'three';
import { CORE } from '../../city/geo';
import {
	FIELD,
	KINDS,
	type Kind,
	kindOf,
	LANE_STEPS,
	LAYERS,
	NEAR_EDGE
} from '../../engine/ground/kinds';
import { groundMaterial } from '../../engine/ground/material';
import { pictures, SIDE } from '../../engine/ground/pictures';
import type { Shown } from '../families';
import { alone, free, lend, once } from './alone';

/** The city's eight pictures of grain and joints, drawn by code: 45 MB on the card, shared. */
const paving = once(() => {
	const texture = new DataArrayTexture(pictures(), SIDE, SIDE, LAYERS.length);
	texture.format = RGBAFormat;
	texture.wrapS = texture.wrapT = RepeatWrapping;
	texture.minFilter = LinearMipmapLinearFilter;
	texture.magFilter = LinearFilter;
	texture.generateMipmaps = true;
	texture.anisotropy = 8;
	texture.needsUpdate = true;
	return texture;
});

/**
 * What the ground asks the map: how far a point is from the middle of its lane, from a kerb and
 * from a wall. Here one street runs along z through the middle, with kerbs 3.2 m to either side.
 */
const street = once(() => {
	const { size, step } = FIELD;
	const data = new Uint8Array(size * 4);
	for (let i = 0; i < size; i++) {
		const x = CORE.minX + (i + 0.5) * step;
		const lane = Math.min(Math.max(128 + (x / 3.2) * LANE_STEPS, 0), 255);
		const kerb = Math.min(Math.abs(Math.abs(x) - 3.2) / NEAR_EDGE, 1) * 255;
		data.set([lane, 0, kerb, 255], i * 4);
	}
	const texture = new DataTexture(data, size, 1, RGBAFormat);
	texture.minFilter = texture.magFilter = LinearFilter;
	texture.needsUpdate = true;
	return texture;
});

export type Paved = Pick<(typeof KINDS)[number], 'colour' | 'rough' | 'layer' | 'tile' | 'bump'>;
export const DEEP = 0.14;

/** The city's ground with this kind's row in place of its own. */
export function groundWith(kind: number, row: Paved, work = groundMaterial) {
	const all = KINDS as unknown as Record<number, unknown>;
	return lend(all, kind, { ...KINDS[kind]!, ...row }, () => work(paving(), street()));
}

/** Rectangles of the city's ground beside each other: west, north, east, south, height, kind. */
export type Slab = readonly [number, number, number, number, number, Kind];
export const cityGround = once(() => groundMaterial(paving(), street()));

export function paved(slabs: readonly Slab[]): Mesh {
	const [at, up, kinds, faces]: [number[], number[], number[], number[]] = [[], [], [], []];
	const face = (corners: number[][], normal: number[], kind: number, upright: number) => {
		const n = at.length / 3;
		at.push(...corners.flat());
		for (let i = 0; i < 4; i++) {
			up.push(...normal);
			kinds.push(kind, 64, upright, 0);
		}
		faces.push(n, n + 1, n + 2, n, n + 2, n + 3);
	};
	for (const [w, n, e, s, y, name] of slabs) {
		const kind = kindOf(name);
		face(
			[
				[w, y, n],
				[w, y, s],
				[e, y, s],
				[e, y, n]
			],
			[0, 1, 0],
			kind,
			0
		);
		// The sides, for a kerb is seen from the street and the last slab from the front.
		const sides = [
			[w, n, w, s, -1, 0],
			[e, s, e, n, 1, 0],
			[w, s, e, s, 0, 1],
			[e, n, w, n, 0, -1]
		] as const;
		for (const [ax, az, bx, bz, nx, nz] of sides)
			face(
				[
					[ax, 0, az],
					[bx, 0, bz],
					[bx, y, bz],
					[ax, y, az]
				],
				[nx, 0, nz],
				kind,
				1
			);
	}
	const g = new BufferGeometry();
	g.setAttribute('position', new BufferAttribute(Float32Array.from(at), 3));
	g.setAttribute('normal', new BufferAttribute(Float32Array.from(up), 3));
	g.setAttribute('paved', new BufferAttribute(Float32Array.from(kinds), 4));
	g.setIndex(faces);
	const mesh = new Mesh(g, cityGround());
	mesh.receiveShadow = true;
	return mesh;
}

/** `way` turns stones and slabs as the street they lie in would, in 256 steps to the round. */
export function patch(
	kind: number,
	row: Paved,
	{
		way,
		radius = 2.4,
		material = groundWith(kind, row)
	}: {
		way: number;
		radius?: number;
		material?: MeshStandardMaterial;
	}
): Shown {
	const top = new CircleGeometry(radius, 72).rotateX(-Math.PI / 2).translate(0, DEEP, 0);
	const n = top.attributes.position!.count;
	const paved = new Float32Array(n * 4);
	for (let i = 0; i < n; i++) paved.set([kind, way, 0, 0], i * 4);
	top.setAttribute('paved', new BufferAttribute(paved, 4));
	const earth = new MeshStandardMaterial({ color: 0x4a4238, roughness: 0.95 });
	const rim = new CylinderGeometry(radius, radius, DEEP, 72, 1, true).translate(0, DEEP / 2, 0);
	const parts = [new Mesh(top, material), new Mesh(rim, earth)];
	for (const mesh of parts) mesh.receiveShadow = mesh.castShadow = true;
	return alone(parts, { dispose: () => free(parts) }, { row, way });
}
