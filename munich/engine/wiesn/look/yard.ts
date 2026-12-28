// Everything that stands on the field in one draw call: tents, booths, tables, rides and their
// moving parts. Each thing has a fine shape for near by and plainer ones for further off, or none
// at all; which is shown is decided anew when the viewer has moved a little.
import {
	BatchedMesh,
	type BufferAttribute,
	type BufferGeometry,
	Color,
	type Matrix4,
	type MeshStandardMaterial,
	Vector3
} from 'three';
import { carry, FULL } from '../../render/carry';
import { shortNormal } from '../../render/slim';
import { made } from '../../render/queue';

/** A shape and the metres up to which it is used. */
export type Level = {
	shape: { p: ArrayLike<number>; geometry(): BufferGeometry };
	until: number;
};
type Kind = { levels: { geometry: number; until: number; triangles: number }[] };
type Item = { kind: Kind; id: number; at: Vector3; now: number };

const spot = new Vector3();
/** Corners told to the card, and things put up, before somebody else has a turn. */
const [CORNERS, THINGS] = [6000, 600];

export class Yard {
	private readonly shapes: { geometry: BufferGeometry }[] = [];
	private readonly kinds: { levels: { shape: number; until: number }[] }[] = [];
	private readonly wishes: { kind: number; matrix: Matrix4; tint?: Color; hung: boolean }[] = [];
	private readonly items: Item[] = [];
	private readonly lows: number[] = [];
	private readonly eye = new Vector3(1e9, 0, 0);
	private reach = 1;
	mesh!: BatchedMesh;

	/** Tells of a kind of thing; the answer is its number. */
	kind(...levels: Level[]): number {
		const { p } = levels[0]!.shape;
		let low = Number.POSITIVE_INFINITY;
		for (let i = 1; i < p.length; i += 3) low = Math.min(low, p[i]!);
		this.lows.push(low);
		const kept = levels.map(({ shape, until }) => {
			this.shapes.push({ geometry: shape.geometry() });
			return { shape: this.shapes.length - 1, until };
		});
		return this.kinds.push({ levels: kept }) - 1;
	}

	/** Puts one up; the answer is its number, for whoever wants to move it later. */
	put(kind: number, matrix: Matrix4, tint?: Color, hung = false): number {
		return this.wishes.push({ kind, matrix: matrix.clone(), tint, hung }) - 1;
	}

	/** Where everything that is not hung up stands and how low it reaches, for the gate. */
	feet(): { x: number; z: number; low: number }[] {
		return this.wishes
			.filter((w) => !w.hung)
			.map(({ kind, matrix: { elements: e } }) => ({
				...{ x: e[12]!, z: e[14]! },
				low: e[13]! + this.lows[kind]!
			}));
	}
	/** Triangles of all that is shown now. */
	shown(): number {
		return this.items.reduce((n, { kind, now }) => n + (kind.levels[now]?.triangles ?? 0), 0);
	}

	get count(): number {
		return this.wishes.length;
	}

	/** On a phone directions take four bytes instead of twelve, as in render/once.ts; all or none,
	 * for the shapes share one store. */
	private *shorten(): Generator<void> {
		if (carry.side >= FULL.side) return;
		// Four stretched shapes have longer ones, which would keep all the others long as well.
		for (const { geometry } of this.shapes) {
			geometry.normalizeNormals();
			if (geometry.getAttribute('normal').count > CORNERS) yield;
		}
		yield;
		const short: ReturnType<typeof shortNormal>[] = [];
		for (const { geometry } of this.shapes) {
			const normal = geometry.getAttribute('normal') as BufferAttribute;
			short.push(shortNormal(normal));
			if (normal.count > CORNERS) yield;
		}
		yield;
		if (!short.every((normal) => normal)) return;
		this.shapes.forEach(({ geometry }, i) => {
			geometry.setAttribute('normal', short[i]!);
		});
	}

	/** Makes the one mesh; nothing can be told or put up after that. */
	build = (material: MeshStandardMaterial, name: string): BatchedMesh =>
		made(this.building(material, name));

	/** The same in pieces, beside a running picture. */
	*building(material: MeshStandardMaterial, name: string): Generator<void, BatchedMesh> {
		yield* this.shorten();
		const sum = (of: (g: BufferGeometry) => number) =>
			this.shapes.reduce((n, s) => n + of(s.geometry), 0);
		const [corners, index] = [
			sum((g) => g.getAttribute('position').count),
			sum((g) => g.index!.count)
		];
		const mesh = new BatchedMesh(this.wishes.length, corners, index, material);
		const told: { geometry: number; triangles: number }[] = [];
		let waits = 0;
		for (const { geometry } of this.shapes) {
			const triangles = geometry.index!.count / 3;
			told.push({ geometry: mesh.addGeometry(geometry), triangles });
			geometry.dispose();
			waits += geometry.getAttribute('position').count;
			if (waits < CORNERS) continue;
			waits = 0;
			yield;
		}
		const kinds = this.kinds.map(
			({ levels }): Kind => ({
				levels: levels.map(({ shape, until }) => ({ ...told[shape]!, until }))
			})
		);
		const white = new Color(1, 1, 1);
		yield;
		for (const { kind, matrix, tint } of this.wishes) {
			if (this.items.length % THINGS === THINGS - 1) yield;
			const own = kinds[kind]!;
			const id = mesh.addInstance(own.levels[0]!.geometry);
			mesh.setMatrixAt(id, matrix);
			mesh.setColorAt(id, tint ?? white);
			this.items.push({ kind: own, id, at: spot.setFromMatrixPosition(matrix).clone(), now: 0 });
		}
		this.shapes.length = 0;
		mesh.name = name;
		mesh.castShadow = mesh.receiveShadow = true;
		mesh.frustumCulled = false;
		// Thousands of small things: putting them in order every frame costs more than it saves.
		mesh.sortObjects = false;
		mesh.matrixAutoUpdate = false;
		return (this.mesh = mesh);
	}

	/** Its shape for near and far is chosen by where it is now, not by where it was put up. */
	move(item: number, matrix: Matrix4): void {
		const it = this.items[item]!;
		it.at.setFromMatrixPosition(matrix);
		this.mesh.setMatrixAt(it.id, matrix);
		this.fit(it);
	}

	/** `eye` in the field's own metres; `reach` stretches all distances on a strong machine. */
	see(eye: Vector3, reach = 1): void {
		if (eye.distanceToSquared(this.eye) < 1) return;
		this.eye.copy(eye);
		this.reach = reach;
		for (const item of this.items) this.fit(item);
	}
	private fit(item: Item): void {
		const far = item.at.distanceTo(this.eye) / this.reach;
		const { levels } = item.kind;
		let level = 0;
		while (level < levels.length && far > levels[level]!.until) level++;
		if (level === item.now) return;
		item.now = level;
		this.mesh.setVisibleAt(item.id, level < levels.length);
		if (level < levels.length) this.mesh.setGeometryIdAt(item.id, levels[level]!.geometry);
	}

	dispose(): void {
		this.mesh?.dispose();
	}
}
