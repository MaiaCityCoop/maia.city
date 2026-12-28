// The ground of the walk as one mesh: points two metres apart near the eye, fewer farther off. Only
// the list of triangles changes while one walks, so it stays one draw call from bank to bank.
import {
	BufferAttribute,
	BufferGeometry,
	DynamicDrawUsage,
	type Material,
	Mesh,
	type Vector3
} from 'three';
import { settle } from '../../render/once';
import { FAR, NORTH, soft, SOUTH, STEP, TILE } from './grid';
import { ASIDE, ease, type Land } from './land';
import { atWalk } from './plan';

const SIDE = TILE + 1;
/** Metres up to which a tile is drawn with every point, and with every second one. */
const REACH = [150, 460] as const;
const STRIDES = [1, 2, 4] as const;
/** Metres the rim of a tile hangs down, so that no gap opens to a coarser neighbour. */
const HEM = 1.6;
/** Points around a tile, one after the other. */
const RIM = Array.from({ length: TILE * 4 }, (_, k) => {
	const n = k % TILE;
	const side = Math.floor(k / TILE);
	const [a, b] = [
		[n, 0],
		[TILE, n],
		[TILE - n, TILE],
		[0, TILE - n]
	][side]! as [number, number];
	return b * SIDE + a;
});
const POINTS = SIDE * SIDE + RIM.length;

/** Its lists count the points from the tile's `first` one. */
type Tile = { x: number; z: number; first: number; lists: readonly Uint16Array[] };
/** Metres from the middle of a path that the card is told of, on both sides. */
export const SIDES = 4;
const byte = (v: number) => Math.round(Math.min(Math.max(v, 0), 1) * 255);

/** Which squares of a tile show anything of the walk, as triangles for one stride. */
function squares(drawn: Uint8Array, stride: number): Uint16Array {
	const out: number[] = [];
	for (let r = 0; r < TILE; r += stride)
		for (let c = 0; c < TILE; c += stride) {
			let any = false;
			for (let b = 0; b <= stride && !any; b++)
				for (let a = 0; a <= stride && !any; a++) any = !!drawn[(r + b) * SIDE + c + a];
			if (!any) continue;
			const [p, q] = [r * SIDE + c, (r + stride) * SIDE + c];
			out.push(p, q, p + stride, p + stride, q, q + stride);
		}
	const n = RIM.length;
	for (let k = 0; k < n; k += stride) {
		const [a, b] = [RIM[k]!, RIM[(k + stride) % n]!];
		if (!drawn[a] && !drawn[b]) continue;
		const [low, next] = [SIDE * SIDE + k, SIDE * SIDE + ((k + stride) % n)];
		// Seen from both sides, since either neighbour may be the higher one.
		out.push(a, b, low, b, next, low);
		out.push(a, low, b, b, low, next);
	}
	return Uint16Array.from(out);
}

/** What the card needs of every point, tile after tile. */
class Points {
	readonly at: Float32Array;
	readonly up: Int8Array;
	readonly floor: Uint8Array;
	readonly hold: Uint8Array;

	constructor(
		private readonly land: Land,
		private readonly wood: (x: number, z: number) => number,
		tiles: number
	) {
		this.at = new Float32Array(tiles * POINTS * 3);
		this.up = new Int8Array(tiles * POINTS * 4);
		this.floor = new Uint8Array(tiles * POINTS * 4);
		this.hold = new Uint8Array(tiles * POINTS * 4);
	}

	/** Fills in one tile and tells which of its points show something of the walk. */
	tile(first: number, c0: number, r0: number): Uint8Array {
		const { land, wood, at, up, floor, hold } = this;
		const { grid } = land;
		const drawn = new Uint8Array(SIDE * SIDE);
		const wide = SIDE + 2;
		const high = new Float32Array(wide * wide);
		for (let k = 0; k < high.length; k++)
			high[k] = land.at((c0 - 1 + (k % wide)) * STEP, (r0 - 1 + Math.floor(k / wide)) * STEP);
		for (let k = 0; k < SIDE * SIDE; k++) {
			const [a, b] = [k % SIDE, Math.floor(k / SIDE)];
			const [x, z] = [(c0 + a) * STEP, (r0 + b) * STEP];
			const i = grid.index(c0 + a, r0 + b);
			const h = (b + 1) * wide + a + 1;
			at.set([x, high[h]! + over(land, i), z], (first + k) * 3);
			const [dx, dz] = [high[h + 1]! - high[h - 1]!, high[h + wide]! - high[h - wide]!];
			const long = 127 / Math.hypot(dx / 4, 1, dz / 4);
			up.set([(-dx / 4) * long, long, (-dz / 4) * long, 0], (first + k) * 4);
			drawn[k] = i >= 0 && grid.share[i]! > 0 && atWalk(x, z, -3) ? 1 : 0;
			floor.set(floorAt(land, i, wood(x, z)), (first + k) * 4);
			hold.set(holdAt(land, i), (first + k) * 4);
		}
		RIM.forEach((from, k) => {
			const [a, b] = [first + from, first + SIDE * SIDE + k];
			at.set([at[a * 3]!, at[a * 3 + 1]! - HEM, at[a * 3 + 2]!], b * 3);
			for (const list of [up, floor, hold]) list.set(list.subarray(a * 4, a * 4 + 4), b * 4);
		});
		return drawn;
	}
}

export class Sheet {
	readonly mesh: Mesh;
	private readonly index: BufferAttribute;
	private seen = '';

	private constructor(
		points: Points,
		readonly tiles: readonly Tile[],
		material: Material
	) {
		const g = new BufferGeometry();
		g.setAttribute('position', new BufferAttribute(points.at, 3));
		g.setAttribute('normal', new BufferAttribute(points.up, 4, true));
		g.setAttribute('aFloor', new BufferAttribute(points.floor, 4, true));
		g.setAttribute('aHold', new BufferAttribute(points.hold, 4, true));
		const most = tiles.reduce((sum, { lists }) => sum + lists[0]!.length, 0);
		const Numbers = tiles.length * POINTS > 65535 ? Uint32Array : Uint16Array;
		this.index = new BufferAttribute(new Numbers(most), 1).setUsage(DynamicDrawUsage);
		g.setIndex(this.index);
		this.mesh = new Mesh(g, material);
		this.mesh.name = 'ground of the Isar walk';
		this.mesh.receiveShadow = true;
		this.mesh.frustumCulled = false;
		this.mesh.matrixAutoUpdate = false;
		// Only the list of what is drawn changes; the points need not lie in the page as well.
		settle(this.mesh);
	}

	/** Builds the sheet a tile at a time, for a picture that is running already: all of the walk, or
	 * what of it lies between `north` and `south`. */
	static *grow(
		land: Land,
		wood: (x: number, z: number) => number,
		material: Material,
		[north, south]: readonly [number, number] = [NORTH * STEP, SOUTH * STEP]
	): Generator<void, Sheet> {
		const corners = tilesOf(land).filter(([, r]) => r * STEP >= north && r * STEP < south);
		const points = new Points(land, wood, corners.length);
		const tiles: Tile[] = [];
		// Most tiles are the walk's from rim to rim, and all of those are drawn alike.
		let whole: Tile['lists'] | undefined;
		const listsOf = (drawn: Uint8Array) => STRIDES.map((stride) => squares(drawn, stride));
		for (const [t, [c, r]] of corners.entries()) {
			const first = t * POINTS;
			const drawn = points.tile(first, c, r);
			const [x, z] = [(c + TILE / 2) * STEP, (r + TILE / 2) * STEP];
			const full = !drawn.includes(0);
			const lists = full ? (whole ??= listsOf(drawn)) : listsOf(drawn);
			tiles.push({ x, z, first, lists });
			yield;
		}
		return new Sheet(points, tiles, material);
	}

	/** Metres from a place to the nearest tile's middle. */
	far(x: number, z: number): number {
		return Math.min(...this.tiles.map((t) => Math.hypot(t.x - x, t.z - z)));
	}

	/** Chooses for every tile how many of its points are drawn. */
	look(eye: Vector3): void {
		const grade = ({ x, z }: Tile) => {
			const far = Math.hypot(x - eye.x, z - eye.z, Math.max(eye.y + 10, 0));
			return far < REACH[0] ? 0 : far < REACH[1] ? 1 : 2;
		};
		const grades = this.tiles.map(grade);
		const seen = grades.join('');
		if (seen === this.seen) return;
		this.seen = seen;
		let used = 0;
		const all = this.index.array;
		this.tiles.forEach(({ lists, first }, i) => {
			for (const point of lists[grades[i]!]!) all[used++] = first + point;
		});
		this.index.clearUpdateRanges();
		this.index.addUpdateRange(0, used);
		this.index.needsUpdate = true;
		this.mesh.geometry.setDrawRange(0, used);
	}

	get triangles(): number {
		return this.mesh.geometry.drawRange.count / 3;
	}

	dispose(): void {
		this.mesh.geometry.dispose();
	}
}

/** Column and row of the north-west corner of every tile that has something of the walk in it. */
function tilesOf(land: Land): [number, number][] {
	const { grid } = land;
	const out: [number, number][] = [];
	for (let r = NORTH; r < SOUTH; r += TILE) {
		const start = grid.starts[(r - NORTH) >> 5]!;
		for (let c = start; c < start + TILE * 12; c += TILE) {
			let any = false;
			for (let b = 0; b <= TILE && !any; b += 2)
				for (let a = 0; a <= TILE && !any; a += 2) {
					const i = grid.index(c + a, r + b);
					any = i >= 0 && soft(grid.lies[i]!) && atWalk((c + a) * STEP, (r + b) * STEP);
				}
			if (any) out.push([c, r]);
		}
	}
	return out;
}

/** Grass stands a finger over the pavement it grows across; farther in under the city's own ground
 * the sheet dives out of the way. */
function over(land: Land, i: number): number {
	if (i < 0) return -1;
	return land.grid.share[i]! > 0 ? 0.015 : -0.5;
}

/** Metres to a path's edge, wood, tar, the damp by the water; see floor.glsl.ts. */
function floorAt(land: Land, i: number, wood: number): [number, number, number, number] {
	if (i < 0) return [255, 0, 0, 0];
	const damp = ease(5, 0.5, land.grid.wet[i]! / 10);
	return [byte((land.aside[i]! + 2) / (ASIDE + 2)), byte(wood), land.tar[i]! * 255, byte(damp)];
}

/** Whose ground it is, bare gravel, metres to the next street, and which side of the path. */
function holdAt(land: Land, i: number): [number, number, number, number] {
	if (i < 0) return [0, 0, 0, 0];
	const { share, lies, hard } = land.grid;
	return [
		byte(share[i]! / 16),
		lies[i] === 5 ? 255 : 0,
		byte(hard[i]! / 10 / FAR),
		byte(land.side[i]! / SIDES / 2 + 0.5)
	];
}
