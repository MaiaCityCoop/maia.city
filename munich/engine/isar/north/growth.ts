// Undergrowth on the walk: herbs, ivy, shrubs and saplings around the eye. What stands where follows
// from the place alone, so it is there again when somebody comes back. Squares of some metres are
// asked once, kept, and handed to the card while they are in sight.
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
import type { Frame, Quality } from '../../part';
import { herbs, willows } from './green';
import { LIES, STEP } from './grid';
import { ease, lumps } from './land';
import { leafage, type Leafage } from './leafage';
import { clump, shrub } from './leaves';
import type { Walk } from './opened';
import { atWalk } from './plan';

/** Numbers a plant needs: place and turn, width, height, luck, and 1 for ivy or 2 for willow. */
const WORDS = 8;
type Sow = (walk: Walk, x: number, z: number, luck: (n: number) => number) => Plant | null;
type Plant = { wide: number; tall: number; ivy: number };

/** A steady number in 0..1 for a place and a question. */
const chance = (x: number, z: number, n: number): number => {
	const v = Math.sin(x * 12.9898 + z * 78.233 + n * 37.719) * 43758.5453;
	return v - Math.floor(v);
};

/** What decides about every plant: metres to path, street and water, wood, and whether it is ours. */
function site({ land, wood }: Walk, x: number, z: number) {
	const { grid } = land;
	const i = grid.index(Math.round(x / STEP), Math.round(z / STEP));
	if (i < 0 || !atWalk(x, z, -2) || land.read(grid.share, x, z) < 14) return null;
	return {
		aside: land.toPath(x, z),
		hard: land.read(grid.hard, x, z) / 10,
		wet: land.read(grid.wet, x, z, 250) / 10,
		sandy: grid.lies[i] === LIES.sand,
		wood: wood(x, z)
	};
}

/** Ground elder, nettles and ivy: in the wood's lighter patches, and as a fringe beside its paths. */
export const herb: Sow = (walk, x, z, luck) => {
	const s = site(walk, x, z);
	if (!s || s.aside < 0.28 || s.wet < 1.2 || s.hard < 0.6) return null;
	const patch = herbs(x, z);
	const fringe = ease(2.6, 0.5, s.aside) * 0.35;
	const bank = ease(9, 3, s.wet) * 0.5;
	const much =
		ease(0.15, 0.6, s.wood) * ease(-0.1, 0.45, patch + fringe) + bank * ease(0.1, 0.6, patch);
	if (luck(1) > much) return null;
	// Shoes keep it low beside the path.
	const room = ease(0.1, 1.3, s.aside);
	const ivy = ease(0.05, 0.4, lumps(x, z, 11, 31)) * ease(0.45, 0.8, s.wood);
	const tall =
		(0.16 + 0.3 * luck(2) + 0.3 * ease(0.2, 0.7, lumps(x, z, 7, 33))) * (0.4 + 0.6 * room);
	return { wide: 0.75 + 0.5 * luck(3), tall: tall * (1 - 0.55 * ivy), ivy: luck(4) < ivy ? 1 : 0 };
};

/** Elder, hazel and young maples: thick on the slope, in groups, and as hedges towards streets. */
export const bush: Sow = (walk, x, z, luck) => {
	const s = site(walk, x, z);
	if (!s || s.aside < 1.25 || s.wet < 2.2 || s.hard < 1.6) return null;
	if (s.sandy) {
		// Willows on the gravel, round and grey, lower towards the water that bends them every June.
		if (luck(1) > ease(0, 0.3, willows(x, z)) || s.wet < 3) return null;
		if (s.wet > 20 || s.hard < 6) return null;
		const tall = 0.7 + ease(3, 9, s.wet) * (0.6 + 1.2 * luck(2));
		return { wide: 0.8 + 0.75 * tall, tall, ivy: 2 };
	}
	const { land } = walk;
	const steep =
		Math.hypot(land.at(x + 2, z) - land.at(x - 2, z), land.at(x, z + 2) - land.at(x, z - 2)) / 4;
	const group = lumps(x, z, 9, 41) * 0.75 + lumps(x, z, 4, 42) * 0.25;
	const deep = ease(0.1, 0.5, s.wood);
	const hedge = ease(9, 3, s.hard) * deep * 0.5;
	const bank = ease(11, 5, s.wet) * 0.5 * ease(-300, -900, z);
	const much = deep * (0.3 + 0.55 * ease(0.12, 0.45, steep)) + hedge + bank;
	if (luck(1) > much * ease(-0.45, 0.3, group + 0.35 * ease(0.15, 0.45, steep))) return null;
	// Low ones by the path, where the gardeners cut; behind them some have become small trees.
	const back = ease(1.2, 5, s.aside);
	const tall =
		0.9 + 0.7 * luck(2) + back * (0.9 * luck(3) + (luck(5) < 0.24 ? 1.2 + 2.2 * luck(6) : 0));
	return { wide: Math.min(0.9 + 0.5 * tall * (0.7 + 0.6 * luck(4)), 3.2), tall, ivy: 0 };
};

type Level = { shape: () => BufferGeometry; to: number; most: number; shadow: boolean };
type Crop = {
	kind: 'herb' | 'shrub';
	sow: Sow;
	/** Metres from plant to plant, and along a square of the grid that is asked at once. */
	apart: number;
	cell: number;
	levels: readonly [Level, Level];
};
export const CROPS: readonly Crop[] = [
	{
		...{ kind: 'herb', sow: herb, apart: 0.62, cell: 6 },
		levels: [
			{ shape: () => clump(80, 0.19), to: 10, most: 700, shadow: false },
			{ shape: () => clump(28, 0.29, false), to: 48, most: 4200, shadow: false }
		]
	},
	{
		...{ kind: 'shrub', sow: bush, apart: 1.9, cell: 12 },
		levels: [
			{ shape: () => shrub(9, 38, 0.24), to: 22, most: 130, shadow: true },
			{ shape: () => shrub(9, 20, 0.31, 1), to: 130, most: 1300, shadow: false }
		]
	}
];
const REACH: Record<Quality, number> = { low: 0.45, medium: 0.75, high: 1 };

type Stock = { mesh: Mesh; place: InstancedBufferAttribute; shape: InstancedBufferAttribute };

function stockOf({ shape, most, shadow }: Level, look: Leafage): Stock {
	const g = new InstancedBufferGeometry();
	const own = shape();
	for (const [name, list] of Object.entries(own.attributes)) g.setAttribute(name, list);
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
export function plantsIn(walk: Walk, crop: Crop, i: number, j: number): Float32Array {
	const { cell, apart, sow } = crop;
	const n = Math.round(cell / apart);
	const out: number[] = [];
	for (let b = 0; b < n; b++)
		for (let a = 0; a < n; a++) {
			const [u, v] = [i * n + a, j * n + b];
			const luck = (k: number) => chance(u, v, k);
			const x = i * cell + ((a + 0.1 + 0.8 * luck(11)) * cell) / n;
			const z = j * cell + ((b + 0.1 + 0.8 * luck(12)) * cell) / n;
			const plant = sow(walk, x, z, luck);
			if (!plant) continue;
			const y = walk.land.at(x, z) - 0.03;
			out.push(x, y, z, luck(13) * 6.283, plant.wide, plant.tall, luck(14), plant.ivy);
		}
	return Float32Array.from(out);
}

class Field {
	readonly stocks: Stock[];
	readonly look: Leafage;
	private readonly kept = new Map<number, Float32Array>();
	private seen = '';

	constructor(
		private readonly walk: Walk,
		private readonly crop: Crop
	) {
		this.look = leafage(crop.kind);
		this.stocks = crop.levels.map((level) => stockOf(level, this.look));
	}

	/** The plants of a square; while a picture runs only a few squares are asked anew. */
	private square(i: number, j: number, spare: { left: number }): Float32Array | null {
		const key = (i + 2048) * 8192 + j + 4096;
		const old = this.kept.get(key);
		if (old || spare.left <= 0) return old ?? null;
		spare.left--;
		const made = plantsIn(this.walk, this.crop, i, j);
		if (this.kept.size > 6000) this.kept.clear();
		this.kept.set(key, made);
		return made;
	}

	update(eye: Vector3, sight: Frustum, share: number, spare: { left: number }): void {
		const { cell, levels } = this.crop;
		const [near, far] = [levels[0].to * share, levels[1].to * share];
		const [ci, cj, n] = [Math.floor(eye.x / cell), Math.floor(eye.z / cell), Math.ceil(far / cell)];
		const ball = new Sphere(new Vector3(), cell * 0.75 + 1.5);
		const list: Float32Array[] = [];
		let sign = `${Math.round(eye.x)},${Math.round(eye.z)},${share}`;
		for (let j = cj - n; j <= cj + n; j++)
			for (let i = ci - n; i <= ci + n; i++) {
				const [x, z] = [(i + 0.5) * cell, (j + 0.5) * cell];
				if (Math.hypot(x - eye.x, z - eye.z) > far + cell || !atWalk(x, z, -cell)) continue;
				ball.center.set(x, this.walk.land.at(x, z), z);
				if (!sight.intersectsSphere(ball)) continue;
				const plants = this.square(i, j, spare);
				sign += plants ? `;${i},${j}` : '';
				if (plants?.length) list.push(plants);
			}
		if (sign === this.seen) return;
		this.seen = sign;
		this.fill(list, eye, near, far);
	}

	/** Hands the plants in sight to the card. Towards the border of the reach fewer and fewer are
	 * left, and the ones that stay are wider, so that the border itself is never seen. */
	private fill(list: readonly Float32Array[], eye: Vector3, near: number, far: number): void {
		const counts = [0, 0];
		for (const plants of list)
			for (let k = 0; k < plants.length; k += WORDS) {
				const off = Math.hypot(plants[k]! - eye.x, plants[k + 2]! - eye.z);
				const luck = plants[k + 6]!;
				const thin = ease(near * 1.2, far, off);
				if (off > far || luck > 1.02 - 0.8 * thin) continue;
				// The two shapes change over within some metres, plant by plant.
				const level = off < near * (0.8 + 0.4 * luck) ? 0 : 1;
				const at = counts[level]!;
				if (at >= this.crop.levels[level]!.most) continue;
				counts[level] = at + 1;
				const { place, shape } = this.stocks[level]!;
				place.array.set(plants.subarray(k, k + 4), at * 4);
				shape.array.set(plants.subarray(k + 4, k + 8), at * 4);
				const low = ease(far, far * 0.82, off);
				shape.array[at * 4] *= 1 + 0.55 * thin;
				shape.array[at * 4 + 1] *= low;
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

	constructor(walk: Walk) {
		this.object.name = 'undergrowth of the Isar walk';
		this.fields = CROPS.map((crop) => new Field(walk, crop));
		for (const { stocks } of this.fields) for (const { mesh } of stocks) this.object.add(mesh);
	}

	update({ camera, above, air, quality, dt }: Frame): void {
		this.object.visible = above < HIGH;
		if (!this.object.visible) return;
		camera.updateMatrixWorld();
		this.view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
		this.sight.setFromProjectionMatrix(this.view);
		const spare = { left: dt > 0 ? 6 : Number.POSITIVE_INFINITY };
		for (const field of this.fields) {
			field.look.dress(air.season);
			field.update(camera.position, this.sight, REACH[quality], spare);
		}
	}

	dispose(): void {
		for (const field of this.fields) field.dispose();
	}
}
