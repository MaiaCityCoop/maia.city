// All trees of the city. Every frame the nearest ones become living models with fewer sprays the
// farther they stand, and the rest are cards; the two cross over in a fine pattern of dots, so no
// tree pops. How far the models reach follows from how many trees stand around the viewer.
import {
	BufferAttribute,
	DynamicDrawUsage,
	type Group,
	InstancedBufferAttribute,
	InstancedBufferGeometry,
	type Material,
	Mesh,
	PlaneGeometry,
	Sphere,
	Vector3,
	type Vector4
} from 'three';
import type { Season } from '../../film/types';
import type { Frame } from '../part';
import { Cells } from './cells';
import { farDepth, farMaterial } from './far';
import { Living, type Wood, WORDS } from './living';
import type { Model } from './model';
import { plants, type Reach } from './shade';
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

/** Metres along one side of a square of the grid. */
const CELL = 40;

/** The attributes both levels of a model share. Every season dresses leaves and tints again, so those
 * two say that they change: what stands still lets go of its numbers (render/once.ts). */
export function attributesOf({
	arrays: a,
	index
}: Pick<Model, 'arrays' | 'index'>): BufferAttribute[] {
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

/** How far apart the greens of two neighbours are in a season. */
export const hueWide = (season: Season): number => (season === 'autumn' ? 0.2 : 0.07);

/** Every tree has its own shade of green, and in autumn its own progress: its WORDS. */
export function wordsOf(
	t: Omit<Standing, 'model'>,
	m: Pick<Model, 'half' | 'radius'>,
	wide: number,
	to: Float32Array,
	at: number
): void {
	const [a, b, c] = [chance(t.x, 1), chance(t.z, 2), chance(t.x, t.z)];
	const bright = 0.93 + c * 0.14;
	to[at] = t.x;
	to[at + 1] = t.y;
	to[at + 2] = t.z;
	to[at + 3] = t.turn;
	to[at + 4] = t.wide / 2 / m.radius;
	to[at + 5] = t.tall / 2 / m.half;
	to[at + 6] = a;
	to[at + 7] = t.wide / 2;
	to[at + 8] = bright * (1 + (a - 0.5) * wide * 2);
	to[at + 9] = bright * (1 + (b - 0.5) * wide);
	to[at + 10] = bright * (1 - a * wide);
	to[at + 11] = t.tall;
}

export class Stand implements Wood {
	readonly group: Group;
	readonly reach: Vector4;
	readonly cells: Cells;
	private readonly living: Living;
	private readonly cards: Mesh[];
	/** The cards' own copies of the hues, with the trees they belong to. */
	private hues: { list: number[]; hue: InstancedBufferAttribute }[] = [];
	/** The WORDS of all trees, ready to copy. */
	private words: Float32Array;

	constructor(
		private trees: Standing[],
		private models: Model[],
		attributes: BufferAttribute[][],
		cards = true
	) {
		this.living = new Living(this, models, attributes);
		({ group: this.group, reach: this.reach } = this.living);
		this.words = new Float32Array(trees.length * WORDS);
		this.cells = new Cells(trees, CELL);
		this.season('summer');
		this.cards = cards ? quarters(trees, this.words, this.hues, this.living.own) : [];
		for (const mesh of this.cards) this.group.add(mesh);
	}

	around = (x: number, z: number, reach: number, out: Uint32Array): number =>
		this.cells.around(x, z, reach, out);
	model = (i: number): number => this.trees[i]!.model;
	foot(i: number, to: Vector3): void {
		to.fromArray(this.words, i * WORDS);
	}
	write(i: number, to: Float32Array, at: number): void {
		for (let w = 0; w < WORDS; w++) to[at + w] = this.words[i * WORDS + w]!;
	}

	season(season: Season): void {
		const wide = hueWide(season);
		this.trees.forEach((t, i) => wordsOf(t, this.models[t.model]!, wide, this.words, i * WORDS));
		for (const { list, hue } of this.hues) {
			list.forEach((i, k) => hue.set(this.words.subarray(i * WORDS + 8, i * WORDS + 11), k * 3));
			hue.needsUpdate = true;
		}
	}

	update(frame: Frame): void {
		this.living.update(frame);
	}

	dispose(): void {
		this.living.dispose();
		letGo(this.cards);
	}
}

/** Off the card with all cards of a stand: each has its own lists, and all share their materials. */
export function letGo(cards: readonly Mesh[]): void {
	for (const { geometry } of cards) geometry.dispose();
	const [one] = cards;
	(one?.material as Material | undefined)?.dispose();
	one?.customDepthMaterial?.dispose();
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
		mesh.onBeforeShadow = towardLamp;
		return mesh;
	});
}

/** A card in the shadow map turns to the light that throws it. */
export const towardLamp: Mesh['onBeforeShadow'] = (_renderer, _object, _camera, lamp) => {
	plants.uLamp.value.setFromMatrixColumn(lamp.matrixWorld, 2).normalize();
};
