// Collects faces of whatever is drawn with the dark material (dark.ts): tracks, tunnels, trains,
// moving stairs. Every corner carries what it is made of and how it moves, so one material and one
// call draw a whole carriage.
import { BufferAttribute, BufferGeometry } from 'three';
import { made } from '../render/queue';

export type P3 = [number, number, number];

/** Linear colour, roughness, metal, and `glow`: which light it sends out by itself. */
export type Stuff = {
	colour: P3;
	rough: number;
	metal?: number;
	/** What shines: 1 lamp, 2 headlight, 3 tail light, 4 a display with a picture from the sheet,
	 * 6 does not shine but is a printed plan of the train's line; 5 is the hacker trains' own. */
	glow?: 0 | 1 | 2 | 3 | 4 | 6;
	/** 1 inside a carriage, where its own lamps are and the tunnel's do not reach. */
	inside?: 0 | 1;
	/** Kind of grain the surface has: 0 none, 1 concrete, 2 ballast slab, 3 flecked rubber floor, 4 woven cloth. */
	grain?: 0 | 1 | 2 | 3 | 4;
};

/** How a corner moves: which door leaf it belongs to, -1 the back one, 1 the front one, 0 none. */
type Corner = { p: P3; uv: [number, number]; n: P3; stuff: Stuff; leaf: number };

const sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: P3, b: P3): P3 => [
	a[1] * b[2] - a[2] * b[1],
	a[2] * b[0] - a[0] * b[2],
	a[0] * b[1] - a[1] * b[0]
];
const unit = (a: P3): P3 => {
	const l = Math.hypot(...a) || 1;
	return [a[0] / l, a[1] / l, a[2] / l];
};

/** Corners after which a picture may be drawn. */
const EACH = 3000;
/** Numbers as a name: what differs by less than half a millimetre has the same. */
const round = (all: readonly (number | undefined)[]): string =>
	all.map((v) => (v === undefined ? 0 : Math.round(v * 2000))).join();

export class Form {
	private corners: Corner[] = [];
	private stuff: Stuff = { colour: [0.5, 0.5, 0.5], rough: 0.8 };
	private leaf = 0;

	of(stuff: Stuff, leaf = 0): this {
		this.stuff = stuff;
		this.leaf = leaf;
		return this;
	}

	/** A triangle, counter-clockwise as seen from its front. */
	tri(a: P3, b: P3, c: P3, uv: [number, number][] = [], n?: P3[]): this {
		const flat = cross(sub(b, a), sub(c, a));
		if (Math.hypot(...flat) < 1e-10) return this;
		const own = unit(flat);
		[a, b, c].forEach((p, i) =>
			this.corners.push({
				p,
				uv: uv[i] ?? [0, 0],
				n: n?.[i] ?? own,
				stuff: this.stuff,
				leaf: this.leaf
			})
		);
		return this;
	}

	quad(a: P3, b: P3, c: P3, d: P3, uv?: [number, number][], n?: P3[]): this {
		this.tri(a, b, c, uv && [uv[0]!, uv[1]!, uv[2]!], n && [n[0]!, n[1]!, n[2]!]);
		return this.tri(a, c, d, uv && [uv[0]!, uv[2]!, uv[3]!], n && [n[0]!, n[2]!, n[3]!]);
	}

	/** Rows of points, smooth across a row where `soft` is set. */
	grid(rows: P3[][], soft = false, cell?: (row: number, column: number) => boolean): this {
		const normal = (r: number, c: number): P3 => {
			const row = rows[r]!;
			const across = sub(row[Math.min(c + 1, row.length - 1)]!, row[Math.max(c - 1, 0)]!);
			const up = sub(rows[Math.min(r + 1, rows.length - 1)]![c]!, rows[Math.max(r - 1, 0)]![c]!);
			return unit(cross(across, up));
		};
		for (let r = 0; r + 1 < rows.length; r++)
			for (let c = 0; c + 1 < rows[r]!.length; c++) {
				if (cell && !cell(r, c)) continue;
				const [a, b] = [rows[r]!, rows[r + 1]!];
				const n = soft
					? [normal(r, c), normal(r, c + 1), normal(r + 1, c + 1), normal(r + 1, c)]
					: undefined;
				this.quad(a[c]!, a[c + 1]!, b[c + 1]!, b[c]!, undefined, n);
			}
		return this;
	}

	box([x0, y0, z0]: P3, [x1, y1, z1]: P3): this {
		const p = (x: number, y: number, z: number): P3 => [x ? x1 : x0, y ? y1 : y0, z ? z1 : z0];
		return this.quad(p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1))
			.quad(p(1, 0, 0), p(0, 0, 0), p(0, 1, 0), p(1, 1, 0))
			.quad(p(1, 0, 1), p(1, 0, 0), p(1, 1, 0), p(1, 1, 1))
			.quad(p(0, 0, 0), p(0, 0, 1), p(0, 1, 1), p(0, 1, 0))
			.quad(p(0, 1, 1), p(1, 1, 1), p(1, 1, 0), p(0, 1, 0))
			.quad(p(0, 0, 0), p(1, 0, 0), p(1, 0, 1), p(0, 0, 1));
	}

	/** A round bar along some points. */
	bar(points: P3[], r: number, sides = 6): this {
		const ways = points.map((_, i) =>
			unit(sub(points[Math.min(i + 1, points.length - 1)]!, points[Math.max(i - 1, 0)]!))
		);
		// One direction for the whole bar that it never follows, or it would twist where that changes.
		const axes: P3[] = [
			[0, 1, 0],
			[1, 0, 0],
			[0, 0, 1]
		];
		const along = axes.map((_, k) => Math.max(...ways.map((d) => Math.abs(d[[1, 0, 2][k]!]!))));
		const away = axes[along.indexOf(Math.min(...along))]!;
		const rows = points.map((m, i) => {
			const d = ways[i]!;
			const side = unit(cross(d, away));
			const up = cross(side, d);
			return Array.from({ length: sides + 1 }, (_, k): P3 => {
				const t = (k / sides) * Math.PI * 2;
				const [c, s] = [Math.cos(t) * r, Math.sin(t) * r];
				return [
					m[0] + side[0] * c + up[0] * s,
					m[1] + side[1] * c + up[1] * s,
					m[2] + side[2] * c + up[2] * s
				];
			});
		});
		return this.grid(rows, true);
	}

	/** Adds another form, moved; a move that mirrors keeps the faces' fronts outside. */
	add(other: Form, move: (p: P3) => P3, turn: (n: P3) => P3 = (n) => n, mirrored = false): this {
		made(this.adding(other.corners, move, turn, mirrored));
		return this;
	}

	private *adding(
		corners: readonly Corner[],
		move: (p: P3) => P3,
		turn: (n: P3) => P3,
		mirrored: boolean
	): Generator<void, void> {
		for (let i = 0; i < corners.length; i += 3) {
			if (i % EACH === EACH - 3) yield;
			const three = corners.slice(i, i + 3).map((c) => ({ ...c, p: move(c.p), n: turn(c.n) }));
			if (mirrored) three.reverse();
			this.corners.push(...three);
		}
	}

	/** The same on the other side of the middle. */
	mirror(): this {
		made(this.mirroring());
		return this;
	}
	/** This and `building` in pieces, for whoever does it beside a running picture. */
	*mirroring(): Generator<void, void> {
		const over = ([x, y, z]: P3): P3 => [-x, y, z];
		yield* this.adding(this.corners.slice(), over, over, true);
	}

	get triangles(): number {
		return this.corners.length / 3;
	}

	/** Same corners become one, which spares the graphics card half of the work. */
	build(): BufferGeometry {
		return made(this.building());
	}
	*building(): Generator<void, BufferGeometry> {
		const known = new Map<string, number>();
		const names = new Map<Stuff, string>();
		const nameOf = (s: Stuff): string => {
			const own = names.get(s) ?? round([...s.colour, s.rough, s.metal, s.glow, s.inside, s.grain]);
			names.set(s, own);
			return own;
		};
		const list: Corner[] = [];
		const index: number[] = [];
		for (const [n, c] of this.corners.entries()) {
			if (n % EACH === EACH - 1) yield;
			const key = `${round([...c.p, ...c.n, ...c.uv, c.leaf])},${nameOf(c.stuff)}`;
			let i = known.get(key);
			if (i === undefined) {
				i = list.push(c) - 1;
				known.set(key, i);
			}
			index.push(i);
		}
		yield;
		const g = new BufferGeometry();
		const set = (name: string, size: number, of: (c: Corner) => number[]) =>
			g.setAttribute(name, new BufferAttribute(new Float32Array(list.flatMap(of)), size));
		set('position', 3, (c) => c.p);
		set('normal', 3, (c) => c.n);
		yield;
		set('uv', 2, (c) => c.uv);
		set('aColour', 3, (c) => c.stuff.colour);
		set('aStuff', 4, ({ stuff: s }) => [s.rough, s.metal ?? 0, s.glow ?? 0, s.grain ?? 0]);
		set('aHow', 2, (c) => [c.stuff.inside ?? 0, c.leaf]);
		g.setIndex(index);
		return g;
	}
}
