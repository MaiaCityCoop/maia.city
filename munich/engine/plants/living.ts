// The trees around the viewer as living models, with fewer sprays the farther they stand. Which trees
// there are, and how their numbers are kept, is somebody else's matter: the whole city keeps them as
// they are drawn (stand.ts), a phone as a few bytes each (engine/stream/green/grove.ts).
import {
	type BufferAttribute,
	DynamicDrawUsage,
	Frustum,
	Group,
	InstancedBufferGeometry,
	InstancedInterleavedBuffer,
	InterleavedBufferAttribute,
	Matrix4,
	Mesh,
	Sphere,
	Vector3,
	Vector4,
	type Material
} from 'three';
import type { Frame, Quality } from '../part';
import type { Model } from './model';
import { plants, type Reach, treeDepth, treeMaterial } from './shade';

/** Trees drawn as full models and as far models, at most, by the quality of the picture. */
const MOST: Record<Quality, { near: number; far: number }> = {
	low: { near: 8, far: 60 },
	medium: { near: 16, far: 110 },
	high: { near: 26, far: 170 }
};
/** Metres the two may reach where trees are few. */
const NEAR = 46;
const FAR = 150;
/** x, y, z, turn, sx, sy, luck, radius, hue, tall: what an instance needs. */
export const WORDS = 12;
/** Room for trees of one model at one level. */
const ROOM = 200;

/** Trees by their number, however they are kept. */
export type Wood = {
	/** Writes the numbers of those within `reach`, and a few more, into `out`; gives how many. */
	around(x: number, z: number, reach: number, out: Uint32Array): number;
	/** Writes the WORDS of a tree into `to`. */
	write(i: number, to: Float32Array, at: number): void;
	/** Where its foot is: x, y and z. */
	foot(i: number, to: Vector3): void;
	/** The number of its model. */
	model(i: number): number;
};

/** What of a model it takes to draw it: its season's numbers may lie somewhere else. */
export type Shape = Pick<Model, 'near' | 'far' | 'half' | 'radius' | 'species'>;
type Level = { mesh: Mesh; buffer: InstancedInterleavedBuffer; seen: number; all: number };

function levelOf(
	model: Shape,
	shared: BufferAttribute[],
	near: boolean,
	material: Material
): Level {
	const geometry = new InstancedBufferGeometry();
	const names = ['position', 'hub', 'normal', 'leaf', 'tint', 'sway'];
	names.forEach((name, i) => geometry.setAttribute(name, shared[i]!));
	geometry.setIndex(shared[names.length]!);
	const buffer = new InstancedInterleavedBuffer(new Float32Array(ROOM * WORDS), WORDS);
	buffer.setUsage(DynamicDrawUsage);
	geometry.setAttribute('iPlace', new InterleavedBufferAttribute(buffer, 4, 0));
	geometry.setAttribute('iShape', new InterleavedBufferAttribute(buffer, 4, 4));
	geometry.setAttribute('iHue', new InterleavedBufferAttribute(buffer, 3, 8));
	geometry.setAttribute('iTall', new InterleavedBufferAttribute(buffer, 1, 11));
	// Never culled, only sorted by it; the corners may be on the card alone by then.
	geometry.boundingSphere = new Sphere(new Vector3(0, model.half, 0), model.half + model.radius);
	const range = near ? model.near : model.far;
	geometry.setDrawRange(range.start, range.count);
	geometry.instanceCount = 0;
	const mesh = new Mesh(geometry, material);
	mesh.name = near ? 'near' : 'far';
	mesh.frustumCulled = false;
	mesh.matrixAutoUpdate = false;
	mesh.receiveShadow = true;
	mesh.castShadow = near;
	return { mesh, buffer, seen: 0, all: 0 };
}

export class Living {
	readonly group = new Group();
	/** How far its living trees go. Another stand with fewer trees around the viewer goes farther. */
	readonly reach = new Vector4(20, 45, 110, 130);
	/** The same for a shader. */
	readonly own: Reach = { uOwn: { value: this.reach } };
	private near: Level[];
	private far: Level[];
	private material = treeMaterial(this.own);
	private depth = treeDepth(this.own);
	private hits = new Uint32Array(12_000);
	private range = new Float32Array(12_000);
	private counts = new Float32Array(FAR + 2);
	private frustum = new Frustum();
	private view = new Matrix4();
	private ball = new Sphere(new Vector3(), 1);
	private foot = new Vector3();
	private word = new Float32Array(WORDS);

	constructor(
		private readonly wood: Wood,
		models: readonly Shape[],
		attributes: BufferAttribute[][]
	) {
		this.group.name = 'stand';
		this.near = models.map((m, i) => levelOf(m, attributes[i]!, true, this.material));
		this.far = models.map((m, i) => levelOf(m, attributes[i]!, false, this.material));
		this.near.forEach((level, i) => this.shade(level, models[i]!));
		this.group.add(...this.near.map((l) => l.mesh), ...this.far.map((l) => l.mesh));
	}

	/** In the shadow pass a near tree is its far model, and trees behind the viewer count too. */
	private shade(level: Level, model: Shape): void {
		const { mesh } = level;
		const geometry = mesh.geometry as InstancedBufferGeometry;
		mesh.customDepthMaterial = this.depth;
		mesh.onBeforeShadow = () => {
			geometry.setDrawRange(model.far.start, model.far.count);
			geometry.instanceCount = level.all;
		};
		mesh.onAfterShadow = () => {
			geometry.setDrawRange(model.near.start, model.near.count);
			geometry.instanceCount = level.seen;
		};
	}

	update(frame: Frame): void {
		const { camera } = frame;
		const { wood, foot } = this;
		const eye = camera.position;
		plants.uEye.value.copy(eye);
		camera.updateMatrixWorld();
		this.view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
		this.frustum.setFromProjectionMatrix(this.view);
		// A long lens brings trees closer: they are judged by the size they have in the picture.
		const lens = Math.max(Math.tan((camera.fov * Math.PI) / 360) / Math.tan(Math.PI / 6), 0.25);
		const n = wood.around(eye.x, eye.z, FAR / lens, this.hits);
		this.counts.fill(0);
		for (let k = 0; k < n; k++) {
			wood.foot(this.hits[k]!, foot);
			const d = Math.hypot(foot.x - eye.x, foot.y - eye.y, foot.z - eye.z) * lens;
			this.range[k] = d;
			if (d >= FAR) continue;
			// Shared between two metres, so the reach below changes smoothly as the viewer walks.
			const m = Math.floor(d);
			this.counts[m]! += 1 - (d - m);
			this.counts[m + 1]! += d - m;
		}
		const most = MOST[frame.quality];
		const near = Math.min(this.radiusFor(most.near), NEAR);
		const far = Math.max(this.radiusFor(most.far), near * 1.35);
		this.reach.set(near * 0.45, near, far * 0.9, far).divideScalar(lens);
		for (const level of this.near) level.all = level.seen = 0;
		for (const level of this.far) level.all = level.seen = 0;
		for (let k = 0; k < n; k++) if (this.range[k]! < far) this.place(k, near, true);
		for (let k = 0; k < n; k++) if (this.range[k]! < near) this.place(k, near, false);
		for (const level of this.near) send(level);
		for (const level of this.far) send(level);
	}

	/** The distance within which so many trees stand. */
	private radiusFor(most: number): number {
		let sum = 0;
		for (let m = 0; m < FAR; m++) {
			const next = sum + this.counts[m]!;
			if (next > most) return m + (most - sum) / this.counts[m]!;
			sum = next;
		}
		return FAR;
	}

	private place(k: number, near: number, inView: boolean): void {
		const i = this.hits[k]!;
		const { word } = this;
		this.wood.write(i, word, 0);
		const [half, tall] = [word[7]!, word[11]!];
		this.ball.center.set(word[0]!, word[1]! + tall / 2, word[2]!);
		this.ball.radius = Math.max(tall, half * 2) * 0.6;
		if (this.frustum.intersectsSphere(this.ball) !== inView) return;
		const level = (this.range[k]! < near ? this.near : this.far)[this.wood.model(i)]!;
		if (level.all >= ROOM) return;
		(level.buffer.array as Float32Array).set(word, level.all * WORDS);
		level.all++;
		if (inView) level.seen = level.all;
	}

	dispose(): void {
		for (const { mesh } of [...this.near, ...this.far]) mesh.geometry.dispose();
		this.material.dispose();
		this.depth.dispose();
	}
}

function send({ mesh, buffer, seen, all }: Level): void {
	(mesh.geometry as InstancedBufferGeometry).instanceCount = seen;
	mesh.visible = all > 0;
	if (!all) return;
	buffer.clearUpdateRanges();
	buffer.addUpdateRange(0, all * WORDS);
	buffer.needsUpdate = true;
}
