// Collects the faces of one model and hands them over as a geometry. A vehicle is drawn with one
// material, so every face says what it is made of and how it moves.
import { BufferAttribute, BufferGeometry } from 'three';

export type P3 = [number, number, number];

/** What a face is made of. The table in look/stuff.ts gives each its colour and shine. */
export const STUFF = {
	paint: 0,
	glass: 1,
	plastic: 2,
	tyre: 3,
	rim: 4,
	chrome: 5,
	headlight: 6,
	taillight: 7,
	left: 8,
	right: 9,
	plate: 10,
	inside: 11,
	display: 12,
	white: 13,
	blue: 14,
	grey: 15,
	skin: 16,
	shirt: 17,
	trousers: 18,
	helmet: 19,
	leather: 20,
	box: 21,
	sign: 22,
	pane: 23,
	bellows: 24,
	steel: 25,
	number: 26,
	reverse: 27
} as const;
export type Stuff = keyof typeof STUFF;

/** How a face moves against the body. */
export const MOTION = {
	still: 0,
	/** Rolls about its pivot; a front wheel also turns with the steering. */
	wheel: 1,
	front: 2,
	/** Turns with the steering alone. */
	fork: 3,
	crank: 4,
	/** Legs of a rider: upper and lower, left and right. */
	thighL: 5,
	shinL: 6,
	thighR: 7,
	shinR: 8,
	/** Only there on a taxi. */
	taxi: 9
} as const;
export type Motion = keyof typeof MOTION;

type Corner = { p: P3; uv: [number, number] };
type Face = {
	c: [Corner, Corner, Corner];
	stuff: number;
	motion: number;
	pivot: P3;
	/** Square to the face: as long as twice its area, and one metre long. */
	n: P3;
	own: P3;
};
type Point = { stuff: number; n: P3; uv: [number, number]; pivot: P3; id: number };
type Spot = { faces: Face[]; points: Point[] };

const sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: P3, b: P3): P3 => [
	a[1] * b[2] - a[2] * b[1],
	a[2] * b[0] - a[0] * b[2],
	a[0] * b[1] - a[1] * b[0]
];
const dot = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: P3): P3 => {
	const l = Math.hypot(...a) || 1;
	return [a[0] / l, a[1] / l, a[2] / l];
};

/** One number for a place, to half a millimetre, and how it moves. */
const spotOf = (p: P3, motion: number): number =>
	(((Math.round(p[0] * 2000) + 16384) * 32768 + Math.round(p[1] * 2000) + 8192) * 65536 +
		Math.round(p[2] * 2000) +
		32768) *
		16 +
	motion;

export class Shape {
	readonly faces: Face[] = [];
	private stuff = 0;
	private motion = 0;
	private pivot: P3 = [0, 0, 0];

	/** What the next faces are made of and how they move. */
	of(stuff: Stuff, motion: Motion = 'still', pivot: P3 = [0, 0, 0]): this {
		this.stuff = STUFF[stuff];
		this.motion = MOTION[motion];
		this.pivot = pivot;
		return this;
	}

	/** A triangle, counter-clockwise as seen from outside. */
	tri(a: P3, b: P3, c: P3, uv: [number, number][] = []): this {
		const n = cross(sub(b, a), sub(c, a));
		if (Math.hypot(...n) < 1e-9) return this;
		const corner = (p: P3, i: number): Corner => ({ p, uv: uv[i] ?? [0, 0] });
		const { stuff, motion, pivot } = this;
		this.faces.push({
			c: [corner(a, 0), corner(b, 1), corner(c, 2)],
			stuff,
			motion,
			pivot,
			n,
			own: unit(n)
		});
		return this;
	}

	quad(a: P3, b: P3, c: P3, d: P3, uv?: [number, number][]): this {
		this.tri(a, b, c, uv && [uv[0]!, uv[1]!, uv[2]!]);
		return this.tri(a, c, d, uv && [uv[0]!, uv[2]!, uv[3]!]);
	}

	/** A grid of points, rows first; `skip` leaves cells out, `with` may change their stuff. */
	grid(rows: P3[][], cell?: (row: number, column: number) => Stuff | null): this {
		for (let r = 0; r + 1 < rows.length; r++)
			for (let c = 0; c + 1 < rows[r]!.length; c++) {
				const stuff = cell?.(r, c);
				if (stuff === null) continue;
				if (stuff) this.stuff = STUFF[stuff];
				const [a, b] = [rows[r]!, rows[r + 1]!];
				this.quad(a[c]!, a[c + 1]!, b[c + 1]!, b[c]!);
			}
		return this;
	}

	/** A box from one corner to the opposite one. */
	box([x0, y0, z0]: P3, [x1, y1, z1]: P3): this {
		const p = (x: number, y: number, z: number): P3 => [x ? x1 : x0, y ? y1 : y0, z ? z1 : z0];
		return this.quad(p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1))
			.quad(p(1, 0, 0), p(0, 0, 0), p(0, 1, 0), p(1, 1, 0))
			.quad(p(1, 0, 1), p(1, 0, 0), p(1, 1, 0), p(1, 1, 1))
			.quad(p(0, 0, 0), p(0, 0, 1), p(0, 1, 1), p(0, 1, 0))
			.quad(p(0, 1, 1), p(1, 1, 1), p(1, 1, 0), p(0, 1, 0))
			.quad(p(0, 0, 0), p(1, 0, 0), p(1, 0, 1), p(0, 0, 1));
	}

	/** A round bar between two points, thinner at one end if asked. */
	bar(a: P3, b: P3, ra: number, rb = ra, sides = 6, closed = false): this {
		const d = unit(sub(b, a));
		const side = unit(cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
		const up = cross(d, side);
		const ring = (m: P3, r: number) =>
			Array.from({ length: sides + 1 }, (_, i): P3 => {
				const t = ((i % sides) / sides) * Math.PI * 2;
				const [c, s] = [Math.cos(t) * r, Math.sin(t) * r];
				return [
					m[0] + side[0] * c + up[0] * s,
					m[1] + side[1] * c + up[1] * s,
					m[2] + side[2] * c + up[2] * s
				];
			});
		const [low, high] = [ring(a, ra), ring(b, rb)];
		for (let i = 0; i < sides; i++) {
			this.quad(low[i]!, low[i + 1]!, high[i + 1]!, high[i]!);
			if (closed) this.tri(b, high[i]!, high[i + 1]!).tri(a, low[i + 1]!, low[i]!);
		}
		return this;
	}

	/** An egg: its middle and half its size each way. Boxier with a higher `square`. */
	egg([x, y, z]: P3, [a, b, c]: P3, sides = 8, rings = 5, square = 1): this {
		const pow = (v: number) => Math.sign(v) * Math.abs(v) ** (1 / square);
		const rows: P3[][] = [];
		for (let r = 0; r <= rings; r++) {
			const t = -Math.PI / 2 + (r / rings) * Math.PI;
			rows.push(
				Array.from({ length: sides + 1 }, (_, i): P3 => {
					const u = ((i % sides) / sides) * Math.PI * 2;
					const w = pow(Math.cos(t));
					return [
						x + a * w * pow(Math.cos(u)),
						y + b * pow(Math.sin(t)),
						z - c * w * pow(Math.sin(u))
					];
				})
			);
		}
		return this.grid(rows);
	}

	/** Adds everything in another shape, moved. */
	add(other: Shape, move: (p: P3) => P3 = (p) => p): this {
		for (const f of other.faces) {
			const c = f.c.map(({ p, uv }) => ({ p: move(p), uv })) as Face['c'];
			const n = cross(sub(c[1].p, c[0].p), sub(c[2].p, c[0].p));
			this.faces.push({ ...f, c, n, own: unit(n), pivot: move(f.pivot) });
		}
		return this;
	}

	/** Adds the mirror image to the other side of the middle. */
	mirror(swap: Partial<Record<Stuff, Stuff>> = {}): this {
		const other = (p: P3): P3 => [-p[0], p[1], p[2]];
		const names = Object.keys(STUFF) as Stuff[];
		for (const f of this.faces.slice()) {
			// Writing reads on across the middle instead of turning back.
			const flip = ({ p, uv }: Corner): Corner => ({
				p: other(p),
				uv: f.stuff === STUFF.plate ? [1 - uv[0], uv[1]] : uv
			});
			const c: Face['c'] = [flip(f.c[0]), flip(f.c[2]), flip(f.c[1])];
			const to = swap[names[f.stuff]!];
			this.faces.push({
				...f,
				c,
				stuff: to ? STUFF[to] : f.stuff,
				pivot: other(f.pivot),
				n: [-f.n[0], f.n[1], f.n[2]],
				own: [-f.own[0], f.own[1], f.own[2]]
			});
		}
		return this;
	}

	get triangles(): number {
		return this.faces.length;
	}

	/** The geometry: edges sharper than `crease` degrees stay sharp, all others are rounded. */
	build(crease = 38): BufferGeometry {
		const limit = Math.cos((crease * Math.PI) / 180);
		const spots = this.spots();
		const [position, normal, uv, part, pivot, index]: number[][] = [[], [], [], [], [], []];
		let count = 0;
		for (const f of this.faces) {
			for (const c of f.c) {
				const spot = spots.get(spotOf(c.p, f.motion))!;
				let [x, y, z] = [0, 0, 0];
				for (const g of spot.faces)
					if (dot(g.own, f.own) > limit) {
						x += g.n[0];
						y += g.n[1];
						z += g.n[2];
					}
				const n = unit([x, y, z]);
				let point = spot.points.find(
					(p) =>
						p.stuff === f.stuff &&
						dot(p.n, n) > 0.9998 &&
						Math.abs(p.uv[0] - c.uv[0]) + Math.abs(p.uv[1] - c.uv[1]) < 1e-6 &&
						p.pivot[0] === f.pivot[0] &&
						p.pivot[1] === f.pivot[1] &&
						p.pivot[2] === f.pivot[2]
				);
				if (!point) {
					point = { stuff: f.stuff, n, uv: c.uv, pivot: f.pivot, id: count++ };
					spot.points.push(point);
					position!.push(...c.p);
					normal!.push(...n);
					uv!.push(...c.uv);
					part!.push(f.stuff, f.motion);
					pivot!.push(...f.pivot);
				}
				index!.push(point.id);
			}
		}
		const g = new BufferGeometry();
		const put = (name: string, from: number[], size: number) =>
			g.setAttribute(name, new BufferAttribute(new Float32Array(from), size));
		put('position', position!, 3);
		put('normal', normal!, 3);
		put('uv', uv!, 2);
		put('part', part!, 2);
		put('pivot', pivot!, 3);
		g.setIndex(new BufferAttribute(new Uint32Array(index!), 1));
		return g;
	}

	/** All faces that meet in each place. */
	private spots(): Map<number, Spot> {
		const spots = new Map<number, Spot>();
		for (const f of this.faces)
			for (const c of f.c) {
				const key = spotOf(c.p, f.motion);
				const spot = spots.get(key);
				if (spot) spot.faces.push(f);
				else spots.set(key, { faces: [f], points: [] });
			}
		return spots;
	}
}
