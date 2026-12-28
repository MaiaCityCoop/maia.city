// The baked pieces as meshes: one per part of the city, whatever it is paved with, so the whole
// ground costs a few dozen draw calls. The centre exists twice, with kerbs and without; which one
// is drawn depends on how near it is.
import { BufferAttribute, BufferGeometry, Group, LOD, type Material, Mesh } from 'three';
import { CORE, inBox, WORLD } from '../../city/geo';
import type { HeightAt } from '../../city/height';
import type { Arrays } from '../../city/pack';
import { made, pause } from '../render/queue';
import { bends, bent, type Corner } from './bend';
import { kindOf } from './kinds';

const NEAR_BLOCK = 320;
const FAR_BLOCK = 1024;
/** Beyond this from a block's middle its kerbs are thinner than a pixel. */
const DETAIL = 640;
/** Metres the land goes on past the map's edge; the eye sees 9 km. */
const BEYOND = 7000;
/** Numbers the bake writes for a piece, and for a cell of steps. */
const [WORDS, CELL] = [9, 5];

export type Block = {
	x: number;
	z: number;
	pos: number[];
	/** Kind, direction of the paving, 1 on an upright face. */
	what: number[];
	normal: number[];
	index: number[];
};
export const block = (x: number, z: number): Block => ({
	x,
	z,
	pos: [],
	what: [],
	normal: [],
	index: []
});

/** What will lie in a block: places in the baked lists, and squares of the cellar. */
type Plan = { x: number; z: number; pieces: number[]; cells: number[]; floors: [number, number][] };

/** Blocks are planned first and then laid one after the other: all of them at once would fill a
 * phone's memory before the first one is on the card. */
class Blocks {
	readonly all = new Map<string, Plan>();
	constructor(
		private readonly size: number,
		private readonly x0: number,
		private readonly z0: number
	) {}

	at(x: number, z: number): Plan {
		const i = Math.floor((x - this.x0) / this.size);
		const j = Math.floor((z - this.z0) / this.size);
		const key = `${i}:${j}`;
		const found = this.all.get(key);
		if (found) return found;
		const [bx, bz] = [this.x0 + (i + 0.5) * this.size, this.z0 + (j + 0.5) * this.size];
		const plan: Plan = { x: bx, z: bz, pieces: [], cells: [], floors: [] };
		this.all.set(key, plan);
		return plan;
	}
}

function corner(
	b: Block,
	height: HeightAt,
	x: number,
	z: number,
	lift: number,
	what: [number, number, number],
	normal?: [number, number, number]
): void {
	const y = height(x, z);
	b.pos.push(x, y + lift, z);
	b.what.push(...what, 0);
	const n = normal ?? [(y - height(x + 4, z)) / 4, 1, (y - height(x, z + 4)) / 4];
	const long = 127 / Math.hypot(...n);
	b.normal.push(n[0] * long, n[1] * long, n[2] * long, 0);
}

const lifted = (byte: number) => (byte - 128) / 100;

/** Whether a square of ground outside the centre bends; asked once for each. */
export function bending(height: HeightAt): (x: number, z: number, size: number) => boolean {
	const known = new Map<string, boolean>();
	return (x, z, size) => {
		const key = `${x},${z},${size}`;
		if (!known.has(key)) known.set(key, bends(x, z, size, height));
		return known.get(key)!;
	};
}

export type Laying = { arrays: Arrays; height: HeightAt; isBent: ReturnType<typeof bending> };

/** Whether a piece lies outside the centre, where the ground is there only once. */
export const isOutside = (zone: number, x: number, z: number) => zone !== 1 && !inBox(x, z, CORE);

export function piece(b: Block, p: number, { arrays, height, isBent }: Laying): void {
	const xz = arrays.xz as Uint16Array;
	const index = arrays.index as Uint32Array;
	const lift = arrays.lift as Uint8Array;
	const turn = arrays.turn as Uint8Array;
	const [, zone, x0, z0, size, v0, , i0, n] = (arrays.pieces as Int32Array).subarray(
		p,
		p + WORDS
	) as unknown as number[];
	const kind = (arrays.kinds as Uint8Array)[p / WORDS]!;
	const place = (v: number): Corner => ({
		x: x0! + (xz[(v0! + v) * 2]! / 65535) * size!,
		z: z0! + (xz[(v0! + v) * 2 + 1]! / 65535) * size!,
		lift: lifted(lift[v0! + v]!)
	});
	if (isOutside(zone!, x0! + size! / 2, z0! + size! / 2) && isBent(x0!, z0!, size!)) {
		// Out here all paving runs one way, so every corner is shared.
		const own = index.subarray(i0!, i0! + n!);
		const corners = Array.from({ length: Math.max(...own) + 1 }, (_, v) => place(v));
		const [first, list] = [b.pos.length / 3, bent(corners, [...own], height)];
		for (const c of corners) corner(b, height, c.x, c.z, c.lift, [kind, turn[i0! / 3]!, 0]);
		for (const v of list) b.index.push(first + v);
		return;
	}
	const known = new Map<number, number>();
	for (let i = i0!; i < i0! + n!; i++) {
		// A corner is shared only by triangles whose paving runs the same way.
		const way = turn[Math.floor(i / 3)]!;
		const v = index[i]!;
		let at = known.get(v * 256 + way);
		if (at === undefined) {
			at = b.pos.length / 3;
			known.set(v * 256 + way, at);
			const c = place(v);
			corner(b, height, c.x, c.z, c.lift, [kind, way, 0]);
		}
		b.index.push(at);
	}
}

/** The upright faces where the ground steps down: kerbs, the rims of ponds, the river's banks. */
export function steps(b: Block, c: number, { arrays, height }: Laying): void {
	const xz = arrays.stepXZ as Uint16Array;
	const lift = arrays.stepLift as Uint8Array;
	const [x0, z0, size, first, count] = (arrays.stepCells as Int32Array).subarray(
		c,
		c + CELL
	) as unknown as number[];
	for (let s = first! * 4; s < (first! + count!) * 4; s += 4) {
		const [ax, az, bx, bz] = [0, 1, 2, 3].map(
			(k) => (k % 2 ? z0! : x0!) + (xz[s + k]! / 65535) * size!
		) as [number, number, number, number];
		const long = Math.hypot(bx - ax, bz - az) || 1;
		// The low side lies to the left of the edge, and that is where one looks at it from.
		const out: [number, number, number] = [-(bz - az) / long, 0, (bx - ax) / long];
		const angle = Math.atan2(bz - az, bx - ax) / (Math.PI * 2);
		const what: [number, number, number] = [lift[s + 3]!, Math.round((angle + 1) * 256) % 256, 1];
		const [low, highA, highB] = [0, 1, 2].map((k) => lifted(lift[s + k]!)) as [
			number,
			number,
			number
		];
		const at = b.pos.length / 3;
		corner(b, height, ax, az, low, what, out);
		corner(b, height, bx, bz, low, what, out);
		corner(b, height, bx, bz, highB, what, out);
		corner(b, height, ax, az, highA, what, out);
		b.index.push(at, at + 1, at + 2, at, at + 2, at + 3);
	}
}

/** Turns every triangle to face where its corners' normals point. */
export function facing({ pos, normal, index }: Block): void {
	const v = (i: number, k: number) => pos[index[i]! * 3 + k]!;
	for (let i = 0; i < index.length; i += 3) {
		const [ux, uy, uz] = [0, 1, 2].map((k) => v(i + 1, k) - v(i, k)) as [number, number, number];
		const [wx, wy, wz] = [0, 1, 2].map((k) => v(i + 2, k) - v(i, k)) as [number, number, number];
		const n = index[i]! * 4;
		const same =
			(uy * wz - uz * wy) * normal[n]! +
			(uz * wx - ux * wz) * normal[n + 1]! +
			(ux * wy - uy * wx) * normal[n + 2]!;
		if (same < 0) [index[i + 1], index[i + 2]] = [index[i + 2]!, index[i + 1]!];
	}
}

function meshOf(b: Block, material: Material): Mesh {
	facing(b);
	const g = new BufferGeometry();
	const at = (list: number[], k: number) =>
		list.map((v, i) => v - (i % 3 === 0 ? b.x : i % 3 === 2 ? b.z : k));
	g.setAttribute('position', new BufferAttribute(new Float32Array(at(b.pos, 0)), 3));
	g.setAttribute('normal', new BufferAttribute(new Int8Array(b.normal), 4, true));
	g.setAttribute('paved', new BufferAttribute(new Uint8Array(b.what), 4));
	const count = b.pos.length / 3;
	g.setIndex(
		new BufferAttribute(count > 65535 ? new Uint32Array(b.index) : new Uint16Array(b.index), 1)
	);
	const mesh = new Mesh(g, material);
	mesh.receiveShadow = true;
	return mesh;
}

/** Metres of one square of the cellar. */
const DEEP = 128;
/** A dark sheet far below, so no hairline between two pieces lets the sky shine up. */
function cellar(height: HeightAt): (b: Block, x: number, z: number) => void {
	const floors = new Map<string, number>();
	const floor = (x: number, z: number): number => {
		const key = `${x},${z}`;
		let low = floors.get(key);
		if (low !== undefined) return low;
		low = Infinity;
		for (let i = -DEEP; i <= DEEP; i += 32)
			for (let j = -DEEP; j <= DEEP; j += 32) low = Math.min(low, height(x + i, z + j));
		floors.set(key, low);
		return low;
	};
	const corners = [
		[0, 0],
		[DEEP, 0],
		[DEEP, DEEP],
		[0, DEEP]
	] as const;
	return (b, x, z) => {
		const at = b.pos.length / 3;
		for (const [dx, dz] of corners) {
			const deep = floor(x + dx, z + dz) - height(x + dx, z + dz) - 2.5;
			corner(b, height, x + dx, z + dz, deep, [kindOf('groove'), 0, 0]);
		}
		b.index.push(at, at + 1, at + 2, at, at + 2, at + 3);
	};
}

/** The land beyond the map, so that at the horizon the ground meets the sky without a gap. */
export function beyond(height: HeightAt): Block {
	const b = block(0, 0);
	const step = 128;
	const sheet = (x: readonly number[], z: readonly number[]) => {
		const at = b.pos.length / 3;
		for (const [i, j] of [
			[0, 0],
			[1, 0],
			[1, 1],
			[0, 1]
		] as const)
			corner(b, height, x[i]!, z[j]!, -0.4, [kindOf('grass'), 0, 0]);
		b.index.push(at, at + 1, at + 2, at, at + 2, at + 3);
	};
	const west = [WORLD.minX - BEYOND, WORLD.minX + 1];
	const east = [WORLD.maxX - 1, WORLD.maxX + BEYOND];
	const north = [WORLD.minZ - BEYOND, WORLD.minZ + 1];
	const south = [WORLD.maxZ - 1, WORLD.maxZ + BEYOND];
	for (const x of [west, east]) for (const z of [north, south]) sheet(x, z);
	for (let x = WORLD.minX; x < WORLD.maxX; x += step)
		for (const z of [north, south]) sheet([x, x + step], z);
	for (let z = WORLD.minZ; z < WORLD.maxZ; z += step)
		for (const x of [west, east]) sheet(x, [z, z + step]);
	return b;
}

/** Which block every piece, step and square of the cellar belongs to. */
function planned({ pieces, stepCells }: Arrays): Record<'near' | 'plain' | 'far', Blocks> {
	const near = new Blocks(NEAR_BLOCK, CORE.minX, CORE.minZ);
	const plain = new Blocks(NEAR_BLOCK, CORE.minX, CORE.minZ);
	const far = new Blocks(FAR_BLOCK, WORLD.minX, WORLD.minZ);
	for (let p = 0; p < pieces!.length; p += WORDS) {
		const [zone, x0, z0, size] = [1, 2, 3, 4].map((k) => pieces![p + k]!) as Four;
		const [x, z] = [x0 + size / 2, z0 + size / 2];
		(zone === 1 ? near : isOutside(zone, x, z) ? far : plain).at(x, z).pieces.push(p);
	}
	for (let c = 0; c < stepCells!.length; c += CELL) {
		const [x0, z0, size] = [stepCells![c]!, stepCells![c + 1]!, stepCells![c + 2]!];
		const [x, z] = [x0 + size / 2, z0 + size / 2];
		(inBox(x, z, CORE) ? near : far).at(x, z).cells.push(c);
	}
	for (let x = WORLD.minX; x < WORLD.maxX; x += DEEP)
		for (let z = WORLD.minZ; z < WORLD.maxZ; z += DEEP)
			far.at(x + DEEP / 2, z + DEEP / 2).floors.push([x, z]);
	return { near, plain, far };
}
type Four = [number, number, number, number];

type Far = (x: number, z: number) => boolean;

/** The ground block by block; at every `yield` the numbers a block was made from may go. Blocks that
 * are too `far` away for a small city (engine/small.ts) get no kerbs. */
export function* layMeshes(
	arrays: Arrays,
	height: HeightAt,
	material: Material,
	far: Far = () => false
): Generator<void, Group> {
	const { near, plain, far: around } = planned(arrays);
	const laying: Laying = { arrays, height, isBent: bending(height) };
	const deep = cellar(height);
	const laid = (plan: Plan): Mesh => {
		const b = block(plan.x, plan.z);
		for (const p of plan.pieces) piece(b, p, laying);
		for (const c of plan.cells) steps(b, c, laying);
		for (const [x, z] of plan.floors) deep(b, x, z);
		return meshOf(b, material);
	};
	const group = new Group();
	group.name = 'map';
	const place = (b: { x: number; z: number }, object: Mesh | LOD) => {
		object.position.set(b.x, 0, b.z);
		object.updateMatrix();
		object.matrixAutoUpdate = false;
		group.add(object);
	};
	for (const [key, b] of near.all) {
		if (far(b.x, b.z)) {
			place(b, yield* pause(laid(plain.all.get(key)!)));
			continue;
		}
		const lod = new LOD();
		lod.addLevel(yield* pause(laid(b)), 0);
		lod.addLevel(yield* pause(laid(plain.all.get(key)!)), DETAIL, 0.04);
		for (const { object } of lod.levels) object.matrixAutoUpdate = false;
		place(b, lod);
	}
	for (const b of around.all.values()) place(b, yield* pause(laid(b)));
	const rest = beyond(height);
	place(rest, meshOf(rest, material));
	return group;
}

/** The same at once. */
export const meshes = (arrays: Arrays, height: HeightAt, material: Material, far?: Far): Group =>
	made(layMeshes(arrays, height, material, far));
