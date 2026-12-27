// All trees of the city. Every frame the nearest ones become living models with fewer sprays the
// farther they stand, and the rest are cards; the two cross over in a fine pattern of dots, so no
// tree pops. How far the models reach follows from how many trees stand around the viewer.
import {
	BufferAttribute,
	DynamicDrawUsage,
	Frustum,
	Group,
	InstancedBufferAttribute,
	InstancedBufferGeometry,
	InstancedInterleavedBuffer,
	InterleavedBufferAttribute,
	Matrix4,
	Mesh,
	PlaneGeometry,
	Sphere,
	Vector3,
	Vector4,
	type Material
} from 'three';
import type { Season } from '../../film/types';
import type { Frame, Quality } from '../part';
import { Cells } from './cells';
import { farDepth, farMaterial } from './far';
import type { Model } from './model';
import { plants, type Reach, treeDepth, treeMaterial } from './shade';
import { chance } from './species';

/** One tree as the drawing needs it. */
export type Standing = {
	x: number;
	y: number;
	z: number;
	turn: number;
	model: number;
	tall: number;
	wide: number;
};

/** Trees drawn as full models and as far models, at most, by the quality of the picture. */
const MOST: Record<Quality, { near: number; far: number }> = {
	low: { near: 8, far: 60 },
	medium: { near: 16, far: 110 },
	high: { near: 26, far: 170 }
};
/** Metres the two may reach where trees are few. */
const NEAR = 46;
const FAR = 150;
const WORDS = 12;
/** Metres along one side of a square of the grid. */
const CELL = 40;
/** Room for trees of one model at one level. */
const ROOM = 200;

type Level = { mesh: Mesh; buffer: InstancedInterleavedBuffer; seen: number; all: number };

function levelOf(
	model: Model,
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

/** The attributes both levels of a model share. Every season dresses leaves and tints again, so those
 * two say that they change: what stands still lets go of its numbers (render/once.ts). */
export function attributesOf({ arrays: a, index }: Model): BufferAttribute[] {
	return [
		new BufferAttribute(a.position, 3),
		new BufferAttribute(a.hub, 3),
		new BufferAttribute(a.normal, 4, true),
		new BufferAttribute(a.leaf, 3).setUsage(DynamicDrawUsage),
		new BufferAttribute(a.tint, 4, true).setUsage(DynamicDrawUsage),
		new BufferAttribute(a.sway, 4, true),
		new BufferAttribute(index, 1)
	];
}

export class Stand {
	readonly group = new Group();
	/** How far its living trees go. Another stand with fewer trees around the viewer goes farther. */
	readonly reach = new Vector4(20, 45, 110, 130);
	private own: Reach = { uOwn: { value: this.reach } };
	private near: Level[];
	private far: Level[];
	private material = treeMaterial(this.own);
	private depth = treeDepth(this.own);
	readonly cells: Cells;
	/** The cards' own copies of the hues, with the trees they belong to. */
	private hues: { list: number[]; hue: InstancedBufferAttribute }[] = [];
	/** x, y, z, turn, sx, sy, luck, radius, hue, tall: what an instance needs, ready to copy. */
	private words: Float32Array;
	private hits = new Uint32Array(12_000);
	private range = new Float32Array(12_000);
	private counts = new Float32Array(FAR + 2);
	private frustum = new Frustum();
	private view = new Matrix4();
	private ball = new Sphere(new Vector3(), 1);

	constructor(
		private trees: Standing[],
		private models: Model[],
		attributes: BufferAttribute[][],
		cards = true
	) {
		this.group.name = 'stand';
		this.near = models.map((m, i) => levelOf(m, attributes[i]!, true, this.material));
		this.far = models.map((m, i) => levelOf(m, attributes[i]!, false, this.material));
		this.near.forEach((level, i) => this.shade(level, models[i]!));
		this.group.add(...this.near.map((l) => l.mesh), ...this.far.map((l) => l.mesh));
		this.words = new Float32Array(trees.length * WORDS);
		this.cells = new Cells(trees, CELL);
		this.season('summer');
		if (cards) this.group.add(...quarters(trees, this.words, this.hues, this.own));
	}

	/** In the shadow pass a near tree is its far model, and trees behind the viewer count too. */
	private shade(level: Level, model: Model): void {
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

	/** Every tree has its own shade of green, and in autumn its own progress. */
	season(season: Season): void {
		const wide = season === 'autumn' ? 0.2 : 0.07;
		this.trees.forEach((t, i) => {
			const m = this.models[t.model]!;
			const [a, b, c] = [chance(t.x, 1), chance(t.z, 2), chance(t.x, t.z)];
			const bright = 0.93 + c * 0.14;
			const scale = t.wide / 2 / m.radius;
			this.words.set([t.x, t.y, t.z, t.turn, scale, t.tall / 2 / m.half, a, t.wide / 2], i * WORDS);
			this.words.set(
				[
					bright * (1 + (a - 0.5) * wide * 2),
					bright * (1 + (b - 0.5) * wide),
					bright * (1 - a * wide),
					t.tall
				],
				i * WORDS + 8
			);
		});
		for (const { list, hue } of this.hues) {
			list.forEach((i, k) => hue.set(this.words.subarray(i * WORDS + 8, i * WORDS + 11), k * 3));
			hue.needsUpdate = true;
		}
	}

	update(frame: Frame): void {
		const { camera } = frame;
		const eye = camera.position;
		plants.uEye.value.copy(eye);
		camera.updateMatrixWorld();
		this.view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
		this.frustum.setFromProjectionMatrix(this.view);
		// A long lens brings trees closer: they are judged by the size they have in the picture.
		const lens = Math.max(Math.tan((camera.fov * Math.PI) / 360) / Math.tan(Math.PI / 6), 0.25);
		const n = this.cells.around(eye.x, eye.z, FAR / lens, this.hits);
		this.counts.fill(0);
		for (let k = 0; k < n; k++) {
			const at = this.hits[k]! * WORDS;
			const d =
				Math.hypot(
					this.words[at]! - eye.x,
					this.words[at + 1]! - eye.y,
					this.words[at + 2]! - eye.z
				) * lens;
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
		const tree = this.trees[i]!;
		this.ball.center.set(tree.x, tree.y + tree.tall / 2, tree.z);
		this.ball.radius = Math.max(tree.tall, tree.wide) * 0.6;
		if (this.frustum.intersectsSphere(this.ball) !== inView) return;
		const level = (this.range[k]! < near ? this.near : this.far)[tree.model]!;
		if (level.all >= ROOM) return;
		const to = level.buffer.array as Float32Array;
		for (let w = 0; w < WORDS; w++) to[level.all * WORDS + w] = this.words[i * WORDS + w]!;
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

const QUARTER = 1408;

/** Every tree once more as a card, in a few large squares of the map that can be left out. */
function quarters(
	trees: Standing[],
	words: Float32Array,
	hues: { list: number[]; hue: InstancedBufferAttribute }[],
	own: Reach
): Mesh[] {
	const squares = new Map<string, number[]>();
	trees.forEach((t, i) => {
		const key = `${Math.floor(t.x / QUARTER)},${Math.floor(t.z / QUARTER)}`;
		const square = squares.get(key);
		if (square) square.push(i);
		else squares.set(key, [i]);
	});
	const material = farMaterial(own);
	const depth = farDepth(own);
	const plane = new PlaneGeometry(2, 2);
	return [...squares.values()].map((list) => {
		const geometry = new InstancedBufferGeometry();
		geometry.setIndex(plane.index);
		for (const name of ['position', 'normal'])
			geometry.setAttribute(name, plane.getAttribute(name));
		const [place, box, own] = [4, 4, 3].map((n) => new Float32Array(list.length * n));
		const ball = new Sphere();
		const spots: Vector3[] = [];
		list.forEach((i, k) => {
			const t = trees[i]!;
			place!.set(words.subarray(i * WORDS, i * WORDS + 4), k * 4);
			box!.set([t.tall / 2, t.wide / 2, t.model, words[i * WORDS + 6]!], k * 4);
			own!.set(words.subarray(i * WORDS + 8, i * WORDS + 11), k * 3);
			spots.push(new Vector3(t.x, t.y + t.tall / 2, t.z));
		});
		geometry.setAttribute('iPlace', new InstancedBufferAttribute(place!, 4));
		geometry.setAttribute('iBox', new InstancedBufferAttribute(box!, 4));
		const hue = new InstancedBufferAttribute(own!, 3);
		geometry.setAttribute('iHue', hue);
		hues.push({ list, hue });
		geometry.instanceCount = list.length;
		ball.setFromPoints(spots);
		ball.radius += 20;
		geometry.boundingSphere = ball;
		const mesh = new Mesh(geometry, material);
		mesh.name = 'cards';
		mesh.matrixAutoUpdate = false;
		mesh.castShadow = mesh.receiveShadow = true;
		mesh.customDepthMaterial = depth;
		mesh.onBeforeShadow = (_renderer, _object, _camera, lamp) => {
			plants.uLamp.value.setFromMatrixColumn(lamp.matrixWorld, 2).normalize();
		};
		return mesh;
	});
}
