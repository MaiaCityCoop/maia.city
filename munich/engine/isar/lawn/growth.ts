// The undergrowth around the eye, in the leaf shapes of the northern walk. Squares of some metres
// are asked once and kept; what is in sight goes to the card, close by with all leaves, farther off
// with a few large ones.
import {
	type BufferGeometry,
	DynamicDrawUsage,
	Frustum,
	Group,
	InstancedBufferAttribute,
	InstancedBufferGeometry,
	Matrix4,
	Mesh,
	Sphere,
	Vector3
} from 'three';
import type { HeightAt } from '../../../city/height';
import type { Frame, Quality } from '../../part';
import { onCourse } from '../course';
import { ours } from '../ways';
import { type Leafage, leafage } from '../north/leafage';
import { clump, shrub } from '../north/leaves';
import { ease, type Sow } from './wood';

const WORDS = 8;
type Level = { shape: () => BufferGeometry; to: number; most: number; shadow: boolean };
type Crop = { kind: 'herb' | 'shrub'; sow: Sow; apart: number; cell: number; levels: Level[] };
type Stock = { mesh: Mesh; place: InstancedBufferAttribute; shape: InstancedBufferAttribute };

/** The willows among the bushes, or all but them. */
const only =
	(bush: Sow, willow: boolean): Sow =>
	(x, z, luck) => {
		const plant = bush(x, z, luck);
		return plant && plant.ivy > 1.5 === willow ? plant : null;
	};

const cropsOf = ({ herb, bush }: { herb: Sow; bush: Sow }): Crop[] => [
	{
		...{ kind: 'herb', sow: herb, apart: 0.7, cell: 6 },
		levels: [
			// Three leaflets on every stalk, a hand long, as ground elder has them.
			{ shape: () => clump(120, 0.13), to: 7.5, most: 330, shadow: false },
			{ shape: () => clump(56, 0.15, false), to: 46, most: 3300, shadow: false }
		]
	},
	{
		// Willow scrub: soft cushions of many thin rods, closer to each other than other bushes.
		...{ kind: 'shrub', sow: only(bush, true), apart: 1.35, cell: 12 },
		levels: [
			{ shape: () => shrub(16, 40, 0.17), to: 14, most: 70, shadow: true },
			{ shape: () => shrub(12, 24, 0.24, 1), to: 170, most: 700, shadow: false }
		]
	},
	{
		...{ kind: 'shrub', sow: only(bush, false), apart: 1.9, cell: 12 },
		levels: [
			{ shape: () => shrub(9, 38, 0.23), to: 22, most: 130, shadow: true },
			{ shape: () => shrub(9, 14, 0.33, 1), to: 170, most: 1700, shadow: false }
		]
	}
];
const REACH: Record<Quality, number> = { low: 0.45, medium: 0.75, high: 1 };

/** A steady number in 0..1 for a plant's place in the grid and a question. */
const chance = (i: number, j: number, n: number): number => {
	const v = Math.sin(i * 12.9898 + j * 78.233 + n * 37.719) * 43758.5453;
	return v - Math.floor(v);
};

function stockOf({ shape, most, shadow }: Level, look: Leafage): Stock {
	const g = new InstancedBufferGeometry();
	for (const [name, list] of Object.entries(shape().attributes)) g.setAttribute(name, list);
	const list = () =>
		new InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(DynamicDrawUsage);
	const [place, size] = [list(), list()];
	g.setAttribute('iPlace', place);
	g.setAttribute('iShape', size);
	g.instanceCount = 0;
	const mesh = new Mesh(g, look.material);
	mesh.customDepthMaterial = look.depth;
	mesh.frustumCulled = false;
	mesh.matrixAutoUpdate = false;
	mesh.receiveShadow = true;
	mesh.castShadow = shadow;
	return { mesh, place, shape: size };
}

/** All plants of one crop in one square. */
export function plantsIn({ cell, apart, sow }: Crop, at: HeightAt, i: number, j: number) {
	const n = Math.round(cell / apart);
	const out: number[] = [];
	for (let k = 0; k < n * n; k++) {
		const [u, v] = [i * n + (k % n), j * n + Math.floor(k / n)];
		const luck = (q: number) => chance(u, v, q);
		const x = ((u + 0.1 + 0.8 * luck(11)) * cell) / n;
		const z = ((v + 0.1 + 0.8 * luck(12)) * cell) / n;
		const plant = sow(x, z, luck);
		if (!plant) continue;
		out.push(x, at(x, z) - 0.03, z, luck(13) * 6.283, plant.wide, plant.tall, luck(14), plant.ivy);
	}
	return Float32Array.from(out);
}

class Field {
	readonly stocks: Stock[];
	readonly look: Leafage;
	private readonly kept = new Map<number, Float32Array>();
	private readonly squares = new Map<number, number | null>();
	private readonly ball: Sphere;
	private seen = '';

	constructor(
		private readonly crop: Crop,
		private readonly at: HeightAt
	) {
		this.look = leafage(crop.kind);
		// Leaves by the thousand shine in every direction: seen flat, a bed must not turn grey.
		this.look.material.roughness = 0.92;
		this.ball = new Sphere(new Vector3(), crop.cell * 0.75 + 4);
		this.stocks = crop.levels.map((level) => stockOf(level, this.look));
	}

	/** Height of the middle of a square; null where it does not lie beside the southern river. */
	private high(key: number, x: number, z: number): number | null {
		let y = this.squares.get(key);
		if (y === undefined) {
			const c = onCourse(x, z);
			y = c && ours(c[0], c[1] + 9 * Math.sign(-c[1])) ? this.at(x, z) : null;
			this.squares.set(key, y);
		}
		return y;
	}

	update(eye: Vector3, sight: Frustum, share: number, spare: { left: number }): void {
		const { cell, levels } = this.crop;
		const [near, far] = [levels[0]!.to * share, levels[1]!.to * share];
		const [ci, cj, n] = [Math.floor(eye.x / cell), Math.floor(eye.z / cell), Math.ceil(far / cell)];
		const { ball } = this;
		const list: Float32Array[] = [];
		let sign = `${Math.round(eye.x)},${Math.round(eye.z)},${share}`;
		for (let j = cj - n; j <= cj + n; j++)
			for (let i = ci - n; i <= ci + n; i++) {
				const [x, z] = [(i + 0.5) * cell, (j + 0.5) * cell];
				const key = (i + 2048) * 8192 + j + 4096;
				if (Math.hypot(x - eye.x, z - eye.z) > far + cell) continue;
				const y = this.high(key, x, z);
				if (y === null) continue;
				ball.center.set(x, y, z);
				if (!sight.intersectsSphere(ball)) continue;
				let plants = this.kept.get(key);
				if (!plants && spare.left-- > 0) {
					if (this.kept.size > 6000) this.kept.clear();
					this.kept.set(key, (plants = plantsIn(this.crop, this.at, i, j)));
				}
				if (!plants) continue;
				sign += `;${i},${j}`;
				if (plants.length) list.push(plants);
			}
		if (sign === this.seen) return;
		this.seen = sign;
		this.fill(list, eye, near, far);
	}

	/** Hands the plants in sight to the card; towards the end of the reach fewer and wider ones. */
	private fill(list: readonly Float32Array[], eye: Vector3, near: number, far: number): void {
		const counts = [0, 0];
		for (const plants of list)
			for (let k = 0; k < plants.length; k += WORDS) {
				const off = Math.hypot(plants[k]! - eye.x, plants[k + 2]! - eye.z);
				const luck = plants[k + 6]!;
				const thin = ease(near * 1.2, far, off);
				if (off > far || luck > 1.02 - 0.72 * thin) continue;
				const level = off < near * (0.8 + 0.4 * luck) ? 0 : 1;
				const at = counts[level]!;
				if (at >= this.crop.levels[level]!.most) continue;
				counts[level] = at + 1;
				const { place, shape } = this.stocks[level]!;
				place.array.set(plants.subarray(k, k + 4), at * 4);
				shape.array.set(plants.subarray(k + 4, k + 8), at * 4);
				shape.array[at * 4]! *= 1 + 0.55 * thin;
				shape.array[at * 4 + 1]! *= ease(far, far * 0.82, off);
			}
		this.stocks.forEach(({ mesh, place, shape }, i) => {
			(mesh.geometry as InstancedBufferGeometry).instanceCount = counts[i]!;
			mesh.visible = counts[i]! > 0;
			for (const it of [place, shape]) {
				it.clearUpdateRanges();
				it.addUpdateRange(0, counts[i]! * 4);
				it.needsUpdate = true;
			}
		});
	}

	dispose(): void {
		for (const { mesh } of this.stocks) mesh.geometry.dispose();
		this.look.material.dispose();
		this.look.depth.dispose();
	}
}

/** Metres over the ground from which on nobody can tell a shrub from the crowns over it. */
const HIGH = 140;

export class Growth {
	readonly object = new Group();
	private readonly fields: Field[];
	private readonly sight = new Frustum();
	private readonly view = new Matrix4();
	private readonly last = new Matrix4();
	private whole = false;
	private of?: Frame['quality'];

	/** The same crop by crop, for a picture that is running already. */
	static *sown(sows: { herb: Sow; bush: Sow }, at: HeightAt): Generator<void, Growth> {
		const fields: Field[] = [];
		for (const crop of cropsOf(sows)) {
			fields.push(new Field(crop, at));
			yield;
		}
		return new Growth(sows, at, fields);
	}

	constructor(sows: { herb: Sow; bush: Sow }, at: HeightAt, fields?: Field[]) {
		this.object.name = 'undergrowth by the river';
		this.fields = fields ?? cropsOf(sows).map((crop) => new Field(crop, at));
		for (const { stocks } of this.fields) for (const { mesh } of stocks) this.object.add(mesh);
	}

	update({ camera, above, air, quality, dt }: Frame): void {
		this.object.visible = above < HIGH;
		if (!this.object.visible) return;
		camera.updateMatrixWorld();
		this.view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
		for (const field of this.fields) field.look.dress(air.season);
		// Whoever stands still and has seen everything grow needs nothing chosen anew.
		if (this.whole && dt > 0 && this.of === quality && this.view.equals(this.last)) return;
		this.last.copy(this.view);
		this.of = quality;
		this.sight.setFromProjectionMatrix(this.view);
		const spare = { left: dt > 0 ? 5 : Number.POSITIVE_INFINITY };
		for (const field of this.fields)
			field.update(camera.position, this.sight, REACH[quality], spare);
		this.whole = spare.left > 0;
	}

	dispose(): void {
		for (const field of this.fields) field.dispose();
	}
}
