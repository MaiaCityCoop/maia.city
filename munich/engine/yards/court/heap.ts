// A pile of solid shapes that share one draw: every corner says what it is made of, so wood, iron,
// brick and paint lie in one geometry.
import {
	BufferAttribute,
	BufferGeometry,
	Color,
	Float32BufferAttribute,
	type Matrix4
} from 'three';
import { Mould, type V2, type V3 } from '../../lake/seehaus/mould';
import { layerOf, type MaterialName } from '../../materials';

/** Which surface of engine/materials, roughness, glow at night, metal. Below nothing it is none of
 * them: -1 plain paint, -2 snow, -3 a pane before a lift's shaft, -4 any other pane. */
export type Skin = readonly [layer: number, rough: number, glow: number, metal: number];
const of = (name: MaterialName, rough: number): Skin => [layerOf(name), rough, 0, 0];
export const SKIN = {
	paint: [-1, 0.55, 0, 0],
	matt: [-1, 0.9, 0, 0],
	rubber: [-1, 0.8, 0, 0],
	steel: [-1, 0.38, 0, 0.75],
	glaze: [-1, 0.06, 0, 0],
	glass: [-4, 0.06, 0, 0],
	snow: [-2, 0.95, 0, 0],
	lit: [-1, 0.4, 1, 0],
	bulb: [-1, 0.4, 9, 0],
	wood: of('oak', 0.75),
	plaster: of('plasterRough', 0.92),
	brick: of('brick', 0.9),
	stone: of('granite', 0.75),
	zinc: of('zinc', 0.55),
	sand: of('gravel', 0.97),
	bark: of('bark', 0.95)
} as const satisfies Record<string, Skin>;

const colour = new Color();
/** A colour as the corners hold it: linear, and `k` times as bright. */
export function tone(hex: number, k = 1): V3 {
	colour.setHex(hex);
	return [colour.r * k, colour.g * k, colour.b * k];
}

export class Heap extends Mould {
	readonly skins: number[] = [];
	skin: Skin = SKIN.paint;

	/** What the next shapes are made of. */
	of(skin: Skin, hex: number, k = 1): this {
		this.skin = skin;
		this.tint = tone(hex, k);
		return this;
	}

	override corner(p: V3, n: V3, uv: V2, shade = 1): number {
		this.skins.push(this.skin[0], this.skin[1], this.skin[2], this.skin[3]);
		return super.corner(p, n, uv, shade);
	}

	override join(other: Mould, by: Matrix4): this {
		super.join(other, by);
		if (other instanceof Heap) for (const v of other.skins) this.skins.push(v);
		else for (let i = 0; i < other.corners; i++) this.skins.push(...this.skin);
		return this;
	}
}

/** Numbers of one kind for one yard, ready to be laid end to end with those of its neighbours. */
export type Pile = { at: Record<string, { data: Float32Array; size: number }>; index: Uint32Array };

export function pileOf(h: Heap): Pile {
	return {
		at: {
			position: { data: new Float32Array(h.p), size: 3 },
			normal: { data: new Float32Array(h.n), size: 3 },
			uv: { data: new Float32Array(h.uv), size: 2 },
			color: { data: new Float32Array(h.c), size: 3 },
			aSkin: { data: new Float32Array(h.skins), size: 4 }
		},
		index: new Uint32Array(h.index)
	};
}

/** One geometry from the piles of several yards. */
export function merged(piles: readonly Pile[]): BufferGeometry {
	const g = new BufferGeometry();
	const some = piles.filter((p) => p.index.length);
	const [first] = some;
	if (!first) {
		g.setAttribute('position', new Float32BufferAttribute([], 3));
		return g;
	}
	for (const [name, { size }] of Object.entries(first.at)) {
		const all = new Float32Array(some.reduce((n, p) => n + p.at[name]!.data.length, 0));
		let from = 0;
		for (const p of some) {
			all.set(p.at[name]!.data, from);
			from += p.at[name]!.data.length;
		}
		g.setAttribute(name, new BufferAttribute(all, size));
	}
	const index = new Uint32Array(some.reduce((n, p) => n + p.index.length, 0));
	let [from, corner] = [0, 0];
	for (const p of some) {
		for (let i = 0; i < p.index.length; i++) index[from + i] = p.index[i]! + corner;
		from += p.index.length;
		corner += p.at.position!.data.length / 3;
	}
	g.setIndex(new BufferAttribute(index, 1));
	g.computeBoundingSphere();
	return g;
}
