// The tools a bird is modelled with: tubes laid around cuts, leaves for long feathers and webs,
// balls for eyes. They collect corners, three to a triangle, in the bird's own frame at rest.
import { packNormal } from '../../../people/library';

export type V3 = readonly [number, number, number];
/** What a surface is made of; feather.glsl.ts decides how it shines. */
export const STUFF = { feather: 0, horn: 1, eye: 2, skin: 3, sheen: 4, web: 5, mirror: 6 } as const;
export type Hold = readonly [first: number, second: number, share: number];

export type Corner = {
	p: V3;
	n: V3;
	u: number;
	v: number;
	hold: Hold;
};
type Paint = { layer: number; stuff: number; colour: number; shade?: number };

/** Numbers of a corner in the table: three texels of four. */
export const TEXELS = 3;

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const cross = (a: V3, b: V3): V3 => [
	a[1] * b[2] - a[2] * b[1],
	a[2] * b[0] - a[0] * b[2],
	a[0] * b[1] - a[1] * b[0]
];
export const unit = (a: V3): V3 => {
	const l = Math.hypot(...a) || 1;
	return [a[0] / l, a[1] / l, a[2] / l];
};

export class Maker {
	readonly data: number[] = [];
	get triangles(): number {
		return this.data.length / (TEXELS * 4 * 3);
	}

	private corner(c: Corner, { layer, stuff, colour, shade = 1 }: Paint): void {
		const [a, b, share] = c.hold;
		this.data.push(
			...c.p,
			packNormal(c.n),
			c.u,
			c.v,
			layer,
			stuff,
			a + b * 32,
			share,
			colour,
			shade
		);
	}

	face(a: Corner, b: Corner, c: Corner, paint: Paint): void {
		this.corner(a, paint);
		this.corner(b, paint);
		this.corner(c, paint);
	}

	/**
	 * A skin over a grid of points, `down` rows of `across` corners each. Smooth normals come from
	 * the neighbours; `shade` may darken single points.
	 */
	grid(
		down: number,
		across: number,
		at: (i: number, k: number) => { p: V3; u: number; v: number; hold: Hold; shade?: number },
		paint: Paint,
		{ round = false, flip = false } = {}
	): void {
		const points = Array.from({ length: down }, (_, i) =>
			Array.from({ length: across }, (_, k) => at(i, k))
		);
		const wrap = (k: number) => (round ? (k + across - 1) % (across - 1) : k);
		const get = (i: number, k: number) =>
			points[Math.min(Math.max(i, 0), down - 1)]![
				Math.min(Math.max(round && (k < 0 || k >= across) ? wrap(k) : k, 0), across - 1)
			]!.p;
		const corners = points.map((line, i) =>
			line.map((c, k) => {
				const along = sub(get(i + 1, k), get(i - 1, k));
				const over = sub(get(i, k + 1), get(i, k - 1));
				const n = unit(cross(over, along));
				return { ...c, n: flip ? ([-n[0], -n[1], -n[2]] as const) : n };
			})
		);
		const put = (c: (typeof corners)[number][number]) =>
			this.corner(c, { ...paint, shade: (paint.shade ?? 1) * (c.shade ?? 1) });
		for (let i = 0; i + 1 < down; i++)
			for (let k = 0; k + 1 < across; k++) {
				const [a, b, c, d] = [
					corners[i]![k]!,
					corners[i]![k + 1]!,
					corners[i + 1]![k + 1]!,
					corners[i + 1]![k]!
				];
				// A corner's normal and its triangle look the same way, or the light comes from behind.
				for (const t of flip ? [a, c, b, a, d, c] : [a, b, c, a, c, d]) put(t);
			}
	}

	/** A ball, for an eye, or stretched for a knee. */
	ball(middle: V3, r: V3, hold: Hold, paint: Paint, fine = 8): void {
		this.grid(
			fine + 1,
			fine * 2 + 1,
			(i, k) => {
				const [a, b] = [(i / fine) * Math.PI, (k / fine) * Math.PI];
				const [s, c] = [Math.sin(a), Math.cos(a)];
				return {
					p: [
						middle[0] + r[0] * s * Math.cos(b),
						middle[1] + r[1] * c,
						middle[2] + r[2] * s * Math.sin(b)
					],
					u: k / (fine * 2),
					v: i / fine,
					hold
				};
			},
			paint,
			{ round: true, flip: true }
		);
	}

	/** A round stick between points, for legs and toes; in a coat of feathers if it has a `rect`. */
	stick(
		path: readonly V3[],
		radii: readonly number[],
		hold: Hold,
		paint: Paint & { rect?: readonly [number, number, number, number] },
		around = 6
	): void {
		const { rect } = paint;
		const cuts = path.length;
		this.grid(
			cuts,
			around + 1,
			(i, k) => {
				const way = unit(sub(path[Math.min(i + 1, cuts - 1)]!, path[Math.max(i - 1, 0)]!));
				const side = unit(cross(way, Math.abs(way[1]) > 0.8 ? [0, 0, 1] : [0, 1, 0]));
				const up = cross(side, way);
				const a = (k / around) * Math.PI * 2;
				const [c, s] = [Math.cos(a) * radii[i]!, Math.sin(a) * radii[i]!];
				const p = path[i]!;
				return {
					p: [
						p[0] + side[0] * c + up[0] * s,
						p[1] + side[1] * c + up[1] * s,
						p[2] + side[2] * c + up[2] * s
					],
					// Feathers point down the leg, and their picture is folded so that it has no seam.
					u: rect ? rect[0] + rect[2] * (1 - i / (cuts - 1)) : k / around,
					v: rect ? rect[1] + rect[3] * Math.abs(1 - (2 * k) / around) : i / (cuts - 1),
					hold
				};
			},
			paint,
			{ round: true }
		);
	}

	/** One long feather: a narrow leaf along a path, arched across, round at its tip. */
	leaf(
		path: readonly V3[],
		up: V3,
		wide: number,
		hold: Hold,
		paint: Paint & { rect: readonly [number, number, number, number] },
		{ arch = 0.12, fine = true, blunt = 0.55 } = {}
	): void {
		const [x, y, w, h] = paint.rect;
		const ks = fine ? [-1, -0.35, 0.35, 1] : [-1, 1];
		const n = path.length;
		this.grid(
			n,
			ks.length,
			(i, k) => {
				const t = i / (n - 1);
				const way = unit(sub(path[Math.min(i + 1, n - 1)]!, path[Math.max(i - 1, 0)]!));
				const side = unit(cross(way, up));
				const over = cross(side, way);
				const end = t > blunt ? Math.sqrt(Math.max(1 - ((t - blunt) / (1 - blunt)) ** 2.2, 0)) : 1;
				const half = (wide / 2) * end * (0.7 + 0.3 * Math.min(t * 3, 1));
				const a = ks[k]!;
				const lift = -arch * wide * a * a * end;
				const p = path[i]!;
				return {
					p: [
						p[0] + side[0] * half * a + over[0] * lift,
						p[1] + side[1] * half * a + over[1] * lift,
						p[2] + side[2] * half * a + over[2] * lift
					],
					u: x + w * t,
					v: y + h * (0.5 + 0.5 * a * end),
					hold
				};
			},
			paint
		);
	}
}
