// What everything on the field is built with: the beer garden's mould of boards, tubes and turned
// bodies, in which every corner also says what it is made of. One material draws all of it.
import {
	BufferAttribute,
	BufferGeometry,
	Color,
	Float32BufferAttribute,
	type Matrix4,
	ShapeUtils,
	Vector2
} from 'three';
import { Mould, type V2, type V3 } from '../../lake/seehaus/mould';

export type { V2, V3 } from '../../lake/seehaus/mould';

/** What a corner is made of; the numbers are read in skin.glsl.ts. */
export const STUFF = {
	paint: 0,
	planks: 1,
	canvas: 2,
	stripes: 3,
	window: 4,
	sign: 5,
	green: 6,
	metal: 7,
	bulbs: 8,
	lozenge: 9,
	ornament: 10,
	wood: 11,
	goods: 12,
	stone: 13,
	glow: 14,
	bronze: 15,
	indoors: 16,
	flowers: 17,
	rust: 18,
	/** Water in a trough: red is how white it runs, green how fast. */
	water: 19,
	/** Water in the air, full of holes. */
	spray: 20
} as const;
export type Stuff = keyof typeof STUFF;
/** Added to the number of a stuff that takes the colour of its instance. */
export const DYED = 64;

const mixer = new Color();
export const linear = (hex: number): V3 => {
	mixer.set(hex);
	return [mixer.r, mixer.g, mixer.b];
};

export class Clay extends Mould {
	readonly codes: number[] = [];
	private code = 0;

	/** What comes next: its colour as 0xrrggbb and its stuff. */
	of(hex: number, stuff: Stuff = 'paint', dyed = false): this {
		this.tint = linear(hex);
		this.code = STUFF[stuff] + (dyed ? DYED : 0);
		return this;
	}

	override corner(p: V3, n: V3, uv: V2, shade = 1): number {
		this.codes.push(this.code);
		return super.corner(p, n, uv, shade);
	}

	override join(other: Mould, by: Matrix4): this {
		super.join(other, by);
		if (other instanceof Clay) this.codes.push(...other.codes);
		else for (let i = 0; i < other.corners; i++) this.codes.push(this.code);
		return this;
	}

	/** A flat board of any outline, `holes` cut out, its face at `z` looking along +z. */
	plate(outline: readonly V2[], z: number, thick: number, holes: readonly (readonly V2[])[] = []) {
		const flat = (ring: readonly V2[]) => ring.map(([x, y]) => new Vector2(x, y));
		const [ring, cut] = [flat(outline), holes.map(flat)];
		if (ShapeUtils.isClockWise(ring)) ring.reverse();
		for (const hole of cut) if (!ShapeUtils.isClockWise(hole)) hole.reverse();
		const all = [ring, ...cut].flat();
		const first = this.corners;
		for (const { x, y } of all) this.corner([x, y, z], [0, 0, 1], [x, y]);
		for (const [a, b, c] of ShapeUtils.triangulateShape(ring, cut) as [number, number, number][])
			this.index.push(first + a, first + b, first + c);
		if (thick > 0)
			for (const edge of [ring, ...cut])
				edge.forEach((p, i) => {
					const q = edge[(i + 1) % edge.length]!;
					this.quad([p.x, p.y, z], [p.x, p.y, z - thick], [q.x, q.y, z - thick], [q.x, q.y, z]);
				});
		return this;
	}

	/** Four corners with uv of one's own: `at` is where the first lies, `size` how much they span. */
	pane(a: V3, b: V3, c: V3, d: V3, at: V2, size: V2): this {
		const first = this.corners;
		this.quad(a, b, c, d);
		const uv: V2[] = [
			at,
			[at[0] + size[0], at[1]],
			[at[0] + size[0], at[1] + size[1]],
			[at[0], at[1] + size[1]]
		];
		uv.forEach((v, i) => {
			this.uv[(first + i) * 2] = v[0];
			this.uv[(first + i) * 2 + 1] = v[1];
		});
		return this;
	}

	/** A flat piece both sides of which are seen. */
	leaf(a: V3, b: V3, c: V3, d: V3): this {
		return this.quad(a, b, c, d).quad(b, a, d, c);
	}

	override geometry(): BufferGeometry {
		const g = new BufferGeometry();
		const paint = new Uint8Array(this.corners * 4);
		for (let i = 0; i < this.corners; i++) {
			// Colours are kept as roots: eight bits are too coarse for dark ones otherwise.
			for (let k = 0; k < 3; k++)
				paint[i * 4 + k] = Math.round(Math.sqrt(Math.min(this.c[i * 3 + k]!, 1)) * 255);
			paint[i * 4 + 3] = this.codes[i]!;
		}
		g.setAttribute('position', new Float32BufferAttribute(this.p, 3));
		g.setAttribute('normal', new Float32BufferAttribute(this.n, 3));
		g.setAttribute('uv', new Float32BufferAttribute(this.uv, 2));
		g.setAttribute('paint', new BufferAttribute(paint, 4, true));
		g.setIndex(this.index);
		return g;
	}
}
