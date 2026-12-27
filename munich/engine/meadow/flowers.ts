// Daisies, dandelions, clover, the sown strips, fallen leaves, goose feathers: laid like the
// blades, ring by ring, but only as many as really stand there.
import { Float32BufferAttribute, Group, InstancedBufferGeometry, Vector2 } from 'three';
import type { Frame } from '../part';
import { spot } from './blades';
import { FLOWER_COLOUR, FLOWER_CORNERS, FLOWER_PLACE } from './flower.glsl';
import type { Field } from './field';
import { Layers } from './layers';
import { growthMaterial } from './material';
import { roll } from './noise';
import { EFFORT, type Effort, FARTHER, perSquare, type Ring, rings } from './rings';
import type { Squares } from './squares';

/** More than this never stand on a square metre: clover's leaves among its flowers. */
const MOST = 190;
/** Corners of the bowl: six around a middle near the eye, a plain square far away. */
const NEAR = 6;

function square(count: number, near: boolean): InstancedBufferGeometry {
	const geometry = new InstancedBufferGeometry();
	const [joint, seed, index]: number[][] = [[], [], []];
	const bowl: [number, number][] = near
		? Array.from({ length: 7 }, (_, i) => {
				const a = (i / 6) * Math.PI * 2;
				// The outline touches the unit circle from outside, or petals would lose their tips.
				return i === 6 ? [0, 0] : [Math.cos(a) * 1.155, Math.sin(a) * 1.155];
			})
		: [
				[-1, -1],
				[1, -1],
				[1, 1],
				[-1, 1]
			];
	const stalk: [number, number][] = [
		[3, 0],
		[5, 0],
		[4, 1]
	];
	for (let b = 0; b < count; b++) {
		const first = joint!.length / 3;
		const corners = near ? [...bowl, ...stalk] : bowl;
		const [x, y] = spot(b, 0.3);
		for (const [u, v] of corners) {
			joint!.push(u, v, b);
			seed!.push(x, y, roll(b, 13, 7), roll(b, 14, 7));
		}
		if (near) {
			for (let k = 0; k < 6; k++) index!.push(first + 6, first + k, first + ((k + 1) % 6));
			index!.push(first + 7, first + 8, first + 9);
		} else index!.push(first, first + 1, first + 2, first, first + 2, first + 3);
	}
	geometry.setAttribute('position', new Float32BufferAttribute(joint!, 3));
	geometry.setAttribute('seed', new Float32BufferAttribute(seed!, 4));
	geometry.setIndex(index!);
	return geometry;
}

export class Flowers {
	readonly group = new Group();
	private readonly many = { value: new Vector2() };
	private readonly material;
	private layers?: Layers;
	private effort?: Effort;

	constructor(private readonly field: Field) {
		this.group.name = 'flowers';
		this.material = growthMaterial(field, this.many, {
			key: 'flowers',
			varyings: 'varying vec4 vFlower; varying vec3 vGreen;',
			corners: FLOWER_CORNERS,
			place: FLOWER_PLACE,
			colour: FLOWER_COLOUR,
			head: 'uniform vec3 uLeaf, uThrough;',
			cut: true
		});
	}

	private build(effort: Effort): void {
		this.layers?.dispose();
		this.group.clear();
		this.effort = effort;
		this.many.value.set(effort.flowers, effort.flowerReach);
		const all = rings(effort.flowerReach);
		const count = (ring: Ring, from?: number) =>
			Math.ceil(
				Math.min(
					perSquare(ring, effort.flowers, effort.flowerReach, from),
					MOST * ring.side ** 2 + 1
				)
			);
		const made = [true, false].map((near) => {
			const most = all.filter((r) => r.from < NEAR === near).map((r) => count(r));
			return square(Math.max(0, ...most), near);
		});
		this.layers = new Layers(
			all,
			(ring) => {
				const near = ring.from < NEAR;
				const counts = [count(ring), count(ring, ring.from * FARTHER)] as const;
				return { geometry: made[near ? 0 : 1]!, each: near ? 21 : 6, counts };
			},
			this.material
		);
		this.group.add(this.layers.group);
	}

	update(frame: Frame, squares: Squares): void {
		const effort = EFFORT[frame.quality];
		if (this.effort !== effort) this.build(effort);
		this.group.visible = frame.above < effort.flowerReach;
		if (this.group.visible) this.layers!.lay(squares, this.field, 0.9);
	}

	get laid(): number {
		return this.group.visible ? (this.layers?.laid ?? 0) : 0;
	}

	dispose(): void {
		this.layers?.dispose();
		this.material.dispose();
	}
}
