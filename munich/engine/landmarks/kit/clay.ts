// The one mesh every landmark is moulded in. Shapes are written into it in metres, in whatever
// frame is set, and it comes out as a single geometry: one landmark is one draw call.
import {
	Box3,
	BufferAttribute,
	BufferGeometry,
	Matrix3,
	Matrix4,
	Sphere,
	Vector3,
	type TypedArray
} from 'three';
import type { Skin } from './skins';

export type V2 = [number, number];
export type V3 = [number, number, number];

function room<T extends TypedArray>(array: T, need: number): T {
	if (need <= array.length) return array;
	const Kind = array.constructor as new (n: number) => T;
	const more = new Kind(Math.max(need, array.length * 2));
	more.set(array as unknown as ArrayLike<number> & ArrayLike<bigint>);
	return more;
}

export type Paint = {
	/** One darkness per corner, 1 is untouched: the shade that gathers in a niche. */
	shade?: readonly number[];
	/** Corners of the picture instead of metres. */
	uv?: readonly V2[];
	normals?: readonly V3[];
};

export class Clay {
	private pos = new Float32Array(3 * 4096);
	private nor = new Int8Array(4 * 4096);
	private skins = new Float32Array(3 * 4096);
	private tint = new Uint8Array(4 * 4096);
	private index = new Uint32Array(3 * 8192);
	private corners = 0;
	private used = 0;
	private matrix = new Matrix4();
	private turn = new Matrix3();
	private flips = false;
	private readonly v = new Vector3();
	/** How the floodlight falls off with height: from the ground up, in metres. */
	flood = { ground: 0, reach: 45, level: 0.6 };
	/** Darkens whatever is written next. */
	shade = 1;

	/** 1 is what stands before you, 0 is what the skyline needs. */
	constructor(readonly detail: 0 | 1) {}

	get triangles(): number {
		return this.used / 3;
	}

	/** Makes something in a frame of its own: moved, turned (radians, clockwise from above), scaled. */
	at(x: number, y: number, z: number, turn: number, make: () => void, size: number | V3 = 1): void {
		const [sx, sy, sz] = typeof size === 'number' ? [size, size, size] : size;
		const m = new Matrix4().makeRotationY(-turn).scale(this.v.set(sx, sy, sz));
		this.within(m.setPosition(x, y, z), make);
	}

	/** A wall's own frame: x runs from a to b, y goes up, z comes out towards whoever looks at it. */
	along(a: V2, b: V2, y: number, make: (length: number) => void): void {
		const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
		this.at(a[0], y, a[1], Math.atan2(b[1] - a[1], b[0] - a[0]), () => make(length));
	}

	within(m: Matrix4, make: () => void): void {
		const before = this.matrix;
		this.frame(before.clone().multiply(m));
		make();
		this.frame(before);
	}

	private frame(m: Matrix4): void {
		this.matrix = m;
		this.turn.getNormalMatrix(m);
		this.flips = m.determinant() < 0;
	}

	/** Where a point of the current frame is in the city. */
	place([x, y, z]: V3): V3 {
		return this.v.set(x, y, z).applyMatrix4(this.matrix).toArray();
	}

	private corner(p: V3, n: V3, u: number, v: number, s: Skin, shade: number): number {
		const i = this.corners++;
		this.pos = room(this.pos, i * 3 + 3);
		this.nor = room(this.nor, i * 4 + 4);
		this.skins = room(this.skins, i * 3 + 3);
		this.tint = room(this.tint, i * 4 + 4);
		const at = this.v.set(p[0], p[1], p[2]).applyMatrix4(this.matrix);
		at.toArray(this.pos, i * 3);
		const { ground, reach, level } = this.flood;
		const light = level * Math.exp(-Math.max(at.y - ground, 0) / reach);
		at.set(n[0], n[1], n[2]).applyMatrix3(this.turn).normalize().multiplyScalar(127);
		at.toArray(this.nor, i * 4);
		this.skins.set([u, v, s.layer], i * 3);
		// Stored as a square root, so eight bits are enough in the dark colours too.
		for (let k = 0; k < 3; k++)
			this.tint[i * 4 + k] = Math.min(Math.sqrt(s.tint[k]! * shade * this.shade), 1) * 255;
		this.tint[i * 4 + 3] = light * 255;
		return i;
	}

	/** Whether three corners lie on one line: such a triangle shows nothing but specks. */
	private thin(a: number, b: number, c: number): boolean {
		const side = (from: number, to: number) =>
			[0, 1, 2].map((k) => this.pos[to * 3 + k]! - this.pos[from * 3 + k]!) as V3;
		const [u, v, w] = [side(a, b), side(a, c), side(b, c)];
		const across = Math.hypot(
			u[1] * v[2] - u[2] * v[1],
			u[2] * v[0] - u[0] * v[2],
			u[0] * v[1] - u[1] * v[0]
		);
		return across < 0.001 * Math.max(Math.hypot(...u), Math.hypot(...v), Math.hypot(...w));
	}

	private join(a: number, b: number, c: number): void {
		if (this.thin(a, b, c)) return;
		this.index = room(this.index, this.used + 3);
		this.index.set(this.flips ? [a, c, b] : [a, b, c], this.used);
		this.used += 3;
	}

	/** A flat piece, its corners counter-clockwise as seen from the front. `cuts` lists triangles. */
	flat(points: readonly V3[], skin: Skin, paint: Paint = {}, cuts?: readonly number[][]): void {
		const n = facing(points);
		if (!n) return;
		const level = Math.abs(n[1]) > 0.96;
		const slope = Math.hypot(n[0], n[2]) || 1;
		const [tx, tz] = level ? [1, 0] : [n[2] / slope, -n[0] / slope];
		const up: V3 = level ? [0, 0, -1] : [n[1] * tz, n[2] * tx - n[0] * tz, -n[1] * tx];
		const first = this.corners;
		points.forEach((p, i) => {
			const [u, v] = paint.uv?.[i] ?? [
				(p[0] * tx + p[2] * tz) / skin.span,
				(p[0] * up[0] + p[1] * up[1] + p[2] * up[2]) / skin.span
			];
			this.corner(p, paint.normals?.[i] ?? n, u, v, skin, paint.shade?.[i] ?? 1);
		});
		if (cuts) for (const [a, b, c] of cuts) this.join(first + a!, first + b!, first + c!);
		else for (let i = 2; i < points.length; i++) this.join(first, first + i - 1, first + i);
	}

	geometry(): BufferGeometry {
		const g = new BufferGeometry();
		const n = this.corners;
		g.setAttribute('position', new BufferAttribute(this.pos.slice(0, n * 3), 3));
		g.setAttribute('normal', new BufferAttribute(this.nor.slice(0, n * 4), 4, true));
		g.setAttribute('aSkin', new BufferAttribute(this.skins.slice(0, n * 3), 3));
		g.setAttribute('aTint', new BufferAttribute(this.tint.slice(0, n * 4), 4, true));
		g.setIndex(new BufferAttribute(this.index.slice(0, this.used), 1));
		g.boundingBox = new Box3().setFromBufferAttribute(g.attributes.position as BufferAttribute);
		g.boundingSphere = g.boundingBox.getBoundingSphere(new Sphere());
		return g;
	}
}

/** Which way a flat piece looks, or null when it has no area. */
function facing(points: readonly V3[]): V3 | null {
	let [x, y, z] = [0, 0, 0];
	for (let i = 0; i < points.length; i++) {
		const a = points[i]!;
		const b = points[(i + 1) % points.length]!;
		x += (a[1] - b[1]) * (a[2] + b[2]);
		y += (a[2] - b[2]) * (a[0] + b[0]);
		z += (a[0] - b[0]) * (a[1] + b[1]);
	}
	const size = Math.hypot(x, y, z);
	return size < 1e-9 ? null : [x / size, y / size, z / size];
}
