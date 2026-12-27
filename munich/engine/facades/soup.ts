// A growing pile of quads and triangles with everything the faces' shader wants to know, turned
// into one geometry at the end. Numbers are kept small: the city has over a million corners.
import { BufferAttribute, BufferGeometry } from 'three';

/** What a surface is made of, beyond the wall styles 0..7 of styles.ts. */
export const STUFF = {
	blind: 8,
	bricks: 9,
	trim: 10,
	metal: 11,
	cloth: 12,
	skylight: 13,
	/** Flowers and leaves in a box. */
	bloom: 14,
	/** A hanging sign: its seed is the number of its name. */
	board: 15,
	deck: 16,
	tile: 17,
	slate: 18,
	copper: 19,
	/** From here on: what a gateway into a yard is made of (glsl/passage.ts). */
	passFloor: 24,
	passSide: 25,
	passOver: 26,
	passIron: 27,
	passWood: 28,
	passPlate: 29,
	passLamp: 30,
	passStone: 31
} as const;

/** Per surface: all four corners of a wall share it. */
export type Skin = {
	kind: number;
	/** 0..1 */
	seed: number;
	rgb: readonly [number, number, number];
	/** Length and height of the front, end margin and window distance, in metres. */
	size: readonly [number, number, number, number];
	/** Columns, storeys, ground floor height, storey height. */
	rows: readonly [number, number, number, number];
	/** Half width and half height of a window, its sill, the depth of its pane. */
	pane: readonly [number, number, number, number];
	/** Lowest storey with windows; bits: 1 shops, 2 street side, 4 inside the ring. */
	first: number;
	flags: number;
};
type Spot = readonly [x: number, y: number, z: number];

const NONE = [0, 0, 0, 0] as const;
export const bare = (kind: number, seed: number, rgb: Skin['rgb']): Skin => ({
	kind,
	seed,
	rgb,
	size: NONE,
	rows: NONE,
	pane: NONE,
	first: 0,
	flags: 0
});

/** Walls start a little under the ground; this keeps their heights above zero. */
const SUNK = 4;
const LAYOUT = {
	position: [Float32Array, 3, false],
	normal: [Int8Array, 4, true],
	color: [Uint8Array, 4, true],
	aAt: [Uint16Array, 2, false],
	aSize: [Uint16Array, 4, false],
	aRows: [Uint16Array, 4, false],
	aPane: [Uint8Array, 4, false],
	aKind: [Uint8Array, 4, false]
} as const;
type Name = keyof typeof LAYOUT;
type Numbers = Float32Array | Int8Array | Uint8Array | Uint16Array;

export class Soup {
	private room = 1024;
	private data = Object.fromEntries(
		Object.entries(LAYOUT).map(([name, [Kind, size]]) => [name, new Kind(this.room * size)])
	) as Record<Name, Numbers>;
	private index: number[] = [];
	corners = 0;

	private grow(): void {
		this.room *= 2;
		for (const name of Object.keys(LAYOUT) as Name[]) {
			const [Kind, size] = LAYOUT[name];
			const wide = new Kind(this.room * size);
			wide.set(this.data[name]);
			this.data[name] = wide;
		}
	}

	/** One corner: where it is, which way its face looks, and where on the front it lies. */
	corner(p: Spot, n: Spot, u: number, v: number, s: Skin): number {
		if (this.corners === this.room) this.grow();
		const i = this.corners++;
		const { position, normal, color, aAt, aSize, aRows, aPane, aKind } = this.data;
		const three = i * 3;
		const four = i * 4;
		for (let k = 0; k < 3; k++) {
			position[three + k] = p[k]!;
			normal[four + k] = n[k]! * 127;
			color[four + k] = s.rgb[k]!;
		}
		color[four + 3] = 255;
		aAt[i * 2] = Math.max(u, 0) * 100;
		aAt[i * 2 + 1] = Math.max(v + SUNK, 0) * 100;
		for (let k = 0; k < 4; k++) {
			aSize[four + k] = s.size[k]! * (k === 3 ? 1000 : 100);
			aRows[four + k] = s.rows[k]! * (k < 2 ? 1 : 100);
			aPane[four + k] = s.pane[k]! * (k === 3 ? 200 : 80);
		}
		aKind[four] = s.kind;
		aKind[four + 1] = s.seed * 255;
		aKind[four + 2] = Math.min(s.first, 255);
		aKind[four + 3] = s.flags;
		return i;
	}

	triangle(a: number, b: number, c: number): void {
		this.index.push(a, b, c);
	}

	/** Four corners, counter-clockwise from outside; `at` gives each its place on the front. */
	quad(spots: readonly [Spot, Spot, Spot, Spot], n: Spot, s: Skin, at?: readonly number[]): void {
		const [a, b, c, d] = spots.map((p, i) =>
			this.corner(p, n, at?.[i * 2] ?? 0, at?.[i * 2 + 1] ?? 0, s)
		) as [number, number, number, number];
		this.index.push(a, b, c, a, c, d);
	}

	get triangles(): number {
		return this.index.length / 3;
	}

	geometry(): BufferGeometry {
		const g = new BufferGeometry();
		for (const name of Object.keys(LAYOUT) as Name[]) {
			const [, size, unit] = LAYOUT[name];
			const own = this.data[name].slice(0, this.corners * size);
			g.setAttribute(name, new BufferAttribute(own, size, unit));
		}
		const Kind = this.corners > 65535 ? Uint32Array : Uint16Array;
		g.setIndex(new BufferAttribute(new Kind(this.index), 1));
		g.computeBoundingSphere();
		return g;
	}
}
