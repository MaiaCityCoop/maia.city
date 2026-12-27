// The grass one can count: blades around the eye, made on the graphics card from one square that
// is laid again and again. Squares are chosen on the processor (squares.ts), everything else about
// a blade is worked out where it stands (blade.glsl.ts), so the same place always has the same.
import { Float32BufferAttribute, Group, InstancedBufferGeometry, Vector2 } from 'three';
import type { Frame } from '../part';
import { PLACE } from './blade.glsl';
import type { Field } from './field';
import { Layers } from './layers';
import { growthMaterial } from './material';
import { roll } from './noise';
import { EFFORT, type Effort, FARTHER, perSquare, type Ring, rings } from './rings';
import type { Squares } from './squares';

/** Joints along a blade by the distance of its ring: bent near, a mere triangle far away. */
export const joints = (from: number) => (from < 2 ? 3 : from < 5 ? 2 : 1);

/** A row of points that fills a square evenly at every length (M. Roberts, 2018), a bit shaken. */
export function spot(i: number, shake: number): [number, number] {
	const at = (step: number, seed: number) =>
		(((0.5 + i * step + (roll(i, seed, 7) - 0.5) * shake) % 1) + 1) % 1;
	return [at(0.7548776662, 1), at(0.569840291, 2)];
}

/** `count` blades in a square of side 1. */
function square(count: number, parts: number): InstancedBufferGeometry {
	const geometry = new InstancedBufferGeometry();
	const each = parts * 2 + 1;
	const joint = new Float32Array(count * each * 3);
	const seed = new Float32Array(count * each * 4);
	const index: number[] = [];
	for (let b = 0; b < count; b++) {
		const [x, y] = spot(b, 0.035);
		for (let v = 0; v < each; v++) {
			const at = b * each + v;
			const t = Math.floor(v / 2) / parts;
			joint.set([v === each - 1 ? 0 : (v % 2) * 2 - 1, t, b], at * 3);
			seed.set([x, y, roll(b, 3, 7), roll(b, 4, 7)], at * 4);
		}
		for (let v = 0; v + 2 < each; v++)
			index.push(b * each + v, b * each + v + 1 + (v % 2), b * each + v + 2 - (v % 2));
	}
	geometry.setAttribute('position', new Float32BufferAttribute(joint, 3));
	geometry.setAttribute('seed', new Float32BufferAttribute(seed, 4));
	geometry.setIndex(index);
	return geometry;
}

export class Blades {
	readonly group = new Group();
	private readonly many = { value: new Vector2() };
	private readonly material;
	private layers?: Layers;
	private effort?: Effort;

	constructor(private readonly field: Field) {
		this.group.name = 'blades';
		this.material = growthMaterial(field, this.many, {
			key: 'blades',
			varyings: 'varying vec3 vLeaf, vThrough;',
			corners: 'attribute vec4 seed;\n#define joint position',
			place: PLACE,
			colour: 'bladeLeaf = vLeaf; bladeThrough = vThrough;'
		});
	}

	/** Builds the rings for a quality; rings with equally bent blades share their square. */
	private build(effort: Effort): void {
		this.layers?.dispose();
		this.group.clear();
		this.effort = effort;
		this.many.value.set(effort.blades, effort.reach);
		const all = rings(effort.reach);
		const count = (ring: Ring, from?: number) => perSquare(ring, effort.blades, effort.reach, from);
		const made = [1, 2, 3].map((parts) => {
			const most = all.filter((r) => joints(r.from) === parts).map((r) => count(r));
			return square(Math.max(0, ...most), parts);
		});
		this.layers = new Layers(
			all,
			(ring) => {
				const parts = joints(ring.from);
				const counts = [count(ring), count(ring, ring.from * FARTHER)] as const;
				return { geometry: made[parts - 1]!, each: (parts * 2 - 1) * 3, counts };
			},
			this.material
		);
		this.group.add(this.layers.group);
	}

	update(frame: Frame, squares: Squares): void {
		const effort = EFFORT[frame.quality];
		if (this.effort !== effort) this.build(effort);
		this.group.visible = frame.above < effort.reach;
		if (this.group.visible) this.layers!.lay(squares, this.field, 0.7);
	}

	get laid(): number {
		return this.group.visible ? (this.layers?.laid ?? 0) : 0;
	}

	dispose(): void {
		this.layers?.dispose();
		this.material.dispose();
	}
}
