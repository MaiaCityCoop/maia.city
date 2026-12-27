// Round wood: trunks, limbs, twigs, roots and poles as tubes, put together into one mesh.
import { BufferAttribute, BufferGeometry } from 'three';
import { add, clamp, cross, unit, type V3 } from './dice';

export const BARK = { furrowed: 0, smooth: 1, root: 2, twig: 3 } as const;
export type Bark = keyof typeof BARK;

export type Tube = {
	at: readonly V3[];
	radius: readonly number[];
	sides: number;
	bark: Bark;
	/** Green on the weather side, 0 to 1. */
	moss?: number;
	/** How much the wind moves it. */
	loose?: number;
	/** Feet of old trees are not round: roots run up into the trunk as ribs. */
	ribs?: number;
	seed?: number;
};
/** Metres of radius from which on wood throws a shadow one can see. */
const THICK = 0.045;
type Lit = (at: V3, normal: V3) => number;

export class Tubes {
	private readonly tubes: Tube[] = [];
	put(tube: Tube): void {
		this.tubes.push(tube);
	}

	/** `lit` tells how much sky a place sees. */
	geometry(lit: Lit): BufferGeometry {
		const thickest = (t: Tube) => Math.max(...t.radius);
		// Thick wood first: its shadows, and a look from afar, stop where the twigs begin.
		this.tubes.sort((a, b) => thickest(b) - thickest(a));
		const rings = this.tubes.reduce((n, t) => n + t.at.length * (t.sides + 1), 0);
		const faces = this.tubes.reduce((n, t) => n + (t.at.length - 1) * t.sides * 6, 0);
		const position = new Float32Array(rings * 3);
		const normal = new Int8Array(rings * 4);
		const uv = new Float32Array(rings * 2);
		const look = new Uint8Array(rings * 4);
		const index = new Uint32Array(faces);
		let [v, f, thick] = [0, 0, 0];
		for (const t of this.tubes) {
			if (thickest(t) >= THICK) thick = f + (t.at.length - 1) * t.sides * 6;
			let side: V3 = [1, 0, 0.001];
			let along = 0;
			const mean = lit(t.at[Math.floor(t.at.length / 2)]!, [0, 1, 0]);
			t.at.forEach((p, i) => {
				const [q, o] = [t.at[Math.min(i + 1, t.at.length - 1)]!, t.at[Math.max(i - 1, 0)]!];
				const dir = unit(add(q, o, -1));
				const other = unit(cross(dir, side));
				side = cross(other, dir);
				if (i) along += Math.hypot(...add(p, o, -1));
				const radius = t.radius[i]!;
				const ribs = (t.ribs ?? 0) * Math.exp(-along * 1.5);
				const round = Math.max(Math.round((t.radius[0]! * 6.28) / 1.1), 1) * 1.1;
				for (let s = 0; s <= t.sides; s++, v++) {
					const a = (s / t.sides) * Math.PI * 2;
					const [c, d] = [Math.cos(a), Math.sin(a)];
					const n = [0, 1, 2].map((k) => side[k]! * c + other[k]! * d) as V3;
					const wide = radius * (1 + ribs * Math.cos(5 * a + (t.seed ?? 0)) * Math.cos(2 * a + 1));
					const at = add(p, n, wide);
					position.set(at, v * 3);
					normal.set([...n.map((k) => Math.round(k * 127)), 0], v * 4);
					uv.set([(s / t.sides) * (t.sides > 5 ? round : radius * 6), along], v * 2);
					// Thick wood is asked place by place, thin wood once.
					const light = radius > 0.09 && s < t.sides ? lit(add(p, n, wide + 0.3), n) : mean;
					look.set(
						[
							Math.round(clamp(light) * 255),
							Math.round(clamp(t.moss ?? 0) * 255),
							BARK[t.bark],
							Math.round(clamp(t.loose ?? 0) * 255)
						],
						v * 4
					);
					if (s === t.sides && radius > 0.09) look[v * 4] = look[(v - t.sides) * 4]!;
					if (!i || !s) continue;
					const w = t.sides + 1;
					index.set([v - w - 1, v - 1, v, v - w - 1, v, v - w], f);
					f += 6;
				}
			});
		}
		const g = new BufferGeometry();
		g.setAttribute('position', new BufferAttribute(position, 3));
		g.setAttribute('normal', new BufferAttribute(normal, 4, true));
		g.setAttribute('uv', new BufferAttribute(uv, 2));
		g.setAttribute('look', new BufferAttribute(look, 4));
		g.setIndex(new BufferAttribute(index, 1));
		g.userData.thick = thick;
		return g;
	}
}
