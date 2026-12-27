// Everything that stands in one hall in one draw call. A thing has a fine shape for near by and
// plainer ones for farther off; which is shown is decided anew when the viewer has moved a little.
import { BatchedMesh, Color, type Material, Matrix4, Vector3 } from 'three';
import type { Loam } from './clay';

/** A shape and the metres up to which it is used. */
export type Level = { shape: Loam; until: number };
type Kind = { levels: { geometry: number; until: number; triangles: number }[] };
type Item = { kind: Kind; id: number; at: Vector3; now: number };

const up = new Vector3(0, 1, 0);
/** A thing at a place of the hall, turned by `face`: 0 looks to the doors. */
export const at = (x: number, y: number, z: number, face = 0, size = 1): Matrix4 =>
	new Matrix4()
		.makeRotationAxis(up, face)
		.scale(new Vector3(size, size, size))
		.setPosition(x, y, z);

export class Stock {
	private readonly shapes: Loam[] = [];
	private readonly kinds: { shape: number; until: number }[][] = [];
	private readonly wishes: { kind: number; matrix: Matrix4; tint?: Color }[] = [];
	private readonly items: Item[] = [];
	private readonly eye = new Vector3(1e9, 0, 0);
	mesh?: BatchedMesh;

	/** Tells of a kind of thing; the answer is its number. */
	kind(...levels: Level[]): number {
		return (
			this.kinds.push(
				levels.map(({ shape, until }) => ({ shape: this.shapes.push(shape) - 1, until }))
			) - 1
		);
	}
	put(kind: number, matrix: Matrix4, tint?: Color): void {
		this.wishes.push({ kind, matrix, tint });
	}
	/** One thing that is there at any distance. */
	set(shape: Loam): void {
		if (shape.corners) this.put(this.kind({ shape, until: 1e6 }), new Matrix4());
	}

	/** Lowest and highest point and widest reach of all that stands here, for the gate. */
	bounds(): { low: number; high: number; wide: number; near: number; far: number } {
		const box = { low: 1e9, high: -1e9, wide: 0, near: -1e9, far: 1e9 };
		const p = new Vector3();
		for (const { kind, matrix } of this.wishes) {
			const shape = this.shapes[this.kinds[kind]![0]!.shape]!;
			for (let i = 0; i < shape.corners; i++) {
				p.fromArray(shape.p, i * 3).applyMatrix4(matrix);
				box.low = Math.min(box.low, p.y);
				box.high = Math.max(box.high, p.y);
				box.wide = Math.max(box.wide, Math.abs(p.x));
				box.near = Math.max(box.near, p.z);
				box.far = Math.min(box.far, p.z);
			}
		}
		return box;
	}
	/** Every corner of the finest shapes, for the gate. */
	*corners(): Generator<Vector3> {
		const p = new Vector3();
		for (const { kind, matrix } of this.wishes) {
			const shape = this.shapes[this.kinds[kind]![0]!.shape]!;
			for (let i = 0; i < shape.corners; i++)
				yield p.fromArray(shape.p, i * 3).applyMatrix4(matrix);
		}
	}
	/** The same with what every corner is made of. */
	*told(): Generator<{ p: Vector3; code: number }> {
		const p = new Vector3();
		for (const { kind, matrix } of this.wishes) {
			const shape = this.shapes[this.kinds[kind]![0]!.shape]!;
			for (let i = 0; i < shape.corners; i++)
				yield { p: p.fromArray(shape.p, i * 3).applyMatrix4(matrix), code: shape.codes[i]! };
		}
	}
	/** Triangles for an eye at a place, before anything is built: for the gate as well. */
	triangles(eye: Vector3, reach = 1): number {
		const p = new Vector3();
		return this.wishes.reduce((n, { kind, matrix }) => {
			const far = p.setFromMatrixPosition(matrix).distanceTo(eye) / reach;
			const level = this.kinds[kind]!.find((l) => far <= l.until);
			return n + (level ? this.shapes[level.shape]!.index.length / 3 : 0);
		}, 0);
	}
	get count(): number {
		return this.wishes.length;
	}

	/** Makes the one mesh, a few shapes a step; nothing can be told or put up after that. */
	*build(material: Material, name: string): Generator<void, BatchedMesh> {
		const sum = (of: (l: Loam) => number) => this.shapes.reduce((n, s) => n + of(s), 0);
		const [corners, index] = [sum((s) => s.corners), sum((s) => s.index.length)];
		const mesh = new BatchedMesh(this.wishes.length, corners, index, material);
		yield;
		const made: { geometry: number; triangles: number }[] = [];
		let done = 0;
		for (const shape of this.shapes) {
			const geometry = shape.geometry();
			made.push({ geometry: mesh.addGeometry(geometry), triangles: shape.index.length / 3 });
			geometry.dispose();
			done += shape.corners;
			if (done > 12000) {
				done = 0;
				yield;
			}
		}
		const kinds = this.kinds.map(
			(levels): Kind => ({ levels: levels.map((l) => ({ ...made[l.shape]!, until: l.until })) })
		);
		const white = new Color(1, 1, 1);
		for (const [i, { kind, matrix, tint }] of this.wishes.entries()) {
			const own = kinds[kind]!;
			const id = mesh.addInstance(own.levels[0]!.geometry);
			mesh.setMatrixAt(id, matrix);
			mesh.setColorAt(id, tint ?? white);
			this.items.push({
				...{ kind: own, id, now: 0 },
				at: new Vector3().setFromMatrixPosition(matrix)
			});
			if (i % 400 === 399) yield;
		}
		this.shapes.length = 0;
		mesh.name = name;
		mesh.frustumCulled = false;
		mesh.sortObjects = false;
		mesh.matrixAutoUpdate = false;
		return (this.mesh = mesh);
	}

	/** `eye` in the hall's own metres; `reach` stretches all distances on a strong machine. */
	see(eye: Vector3, reach = 1): void {
		if (!this.mesh || eye.distanceToSquared(this.eye) < 0.25) return;
		this.eye.copy(eye);
		for (const item of this.items) {
			const far = item.at.distanceTo(eye) / reach;
			const { levels } = item.kind;
			let level = 0;
			while (level < levels.length && far > levels[level]!.until) level++;
			if (level === item.now) continue;
			item.now = level;
			this.mesh.setVisibleAt(item.id, level < levels.length);
			if (level < levels.length) this.mesh.setGeometryIdAt(item.id, levels[level]!.geometry);
		}
	}

	dispose(): void {
		this.mesh?.dispose();
	}
}
