// The things that stand at a stop, as plain triangles: the post with the H, the shelter with its
// bench, the board on its mast. Everything looks the way the vehicles drive (-z); the pavement lies
// at +x. Heights in metres over the paving.
import { BufferAttribute, BufferGeometry, Color } from 'three';

type V3 = readonly [number, number, number];

/** Collects triangles with a colour; `glow` is how much of the colour shines at night. */
export class Solid {
	private readonly at: number[] = [];
	private readonly normal: number[] = [];
	private readonly colour: number[] = [];
	private readonly glow: number[] = [];
	private paint: [number, number, number, number] = [1, 1, 1, 0];

	with(hex: number, glow = 0): this {
		const c = new Color(hex);
		this.paint = [c.r, c.g, c.b, glow];
		return this;
	}

	private corner(p: V3, n: V3): void {
		this.at.push(...p);
		this.normal.push(...n);
		this.colour.push(this.paint[0], this.paint[1], this.paint[2]);
		this.glow.push(this.paint[3]);
	}

	/** Four corners, counter-clockwise as seen from outside. */
	quad(a: V3, b: V3, c: V3, d: V3, n: V3): this {
		for (const p of [a, b, c, a, c, d]) this.corner(p, n);
		return this;
	}

	box([x, y, z]: V3, [w, h, d]: V3): this {
		const [a, b] = [
			[x - w / 2, y - h / 2, z - d / 2],
			[x + w / 2, y + h / 2, z + d / 2]
		] as [number[], number[]];
		for (let axis = 0; axis < 3; axis++)
			for (const side of [0, 1]) {
				const [u, v] = [(axis + 1) % 3, (axis + 2) % 3];
				const n = [0, 0, 0];
				n[axis] = side ? 1 : -1;
				const put = (p: number, q: number): V3 => {
					const out = [0, 0, 0];
					out[axis] = side ? b[axis]! : a[axis]!;
					out[u] = p ? b[u]! : a[u]!;
					out[v] = q ? b[v]! : a[v]!;
					return out as unknown as V3;
				};
				const round = [put(0, 0), put(1, 0), put(1, 1), put(0, 1)];
				if (!side) round.reverse();
				this.quad(round[0]!, round[1]!, round[2]!, round[3]!, n as unknown as V3);
			}
		return this;
	}

	/** An upright round post. */
	post(x: number, z: number, r: number, from: number, to: number, sides = 10): this {
		for (let i = 0; i < sides; i++) {
			const [a, b] = [i, i + 1].map((k) => (k / sides) * Math.PI * 2) as [number, number];
			const [p, q] = [a, b].map((t): V3 => [Math.cos(t), 0, Math.sin(t)]) as [V3, V3];
			const on = (n: V3, y: number): V3 => [x + n[0] * r, y, z + n[2] * r];
			const mid: V3 = [Math.cos((a + b) / 2), 0, Math.sin((a + b) / 2)];
			this.quad(on(q, from), on(p, from), on(p, to), on(q, to), mid);
			this.quad(on(p, to), [x, to, z], [x, to, z], on(q, to), [0, 1, 0]);
		}
		return this;
	}

	/** A round plate that looks along z on both sides. */
	disc([x, y, z]: V3, r: number, thick: number, sides = 24): this {
		for (let i = 0; i < sides; i++) {
			const [a, b] = [i, i + 1].map((k) => (k / sides) * Math.PI * 2) as [number, number];
			const on = (t: number, side: number): V3 => [
				x + Math.cos(t) * r,
				y + Math.sin(t) * r,
				z + (side * thick) / 2
			];
			const n: V3 = [Math.cos((a + b) / 2), Math.sin((a + b) / 2), 0];
			this.quad(on(a, 1), on(a, -1), on(b, -1), on(b, 1), n);
			for (const side of [1, -1]) {
				const middle: V3 = [x, y, z + (side * thick) / 2];
				const [p, q] = side > 0 ? [on(a, side), on(b, side)] : [on(b, side), on(a, side)];
				this.quad(middle, p, q, middle, [0, 0, side]);
			}
		}
		return this;
	}

	get triangles(): number {
		return this.at.length / 9;
	}

	geometry(): BufferGeometry {
		const g = new BufferGeometry();
		const put = (name: string, list: number[], size: number) =>
			g.setAttribute(name, new BufferAttribute(new Float32Array(list), size));
		put('position', this.at, 3);
		put('normal', this.normal, 3);
		put('color', this.colour, 3);
		put('glowing', this.glow, 1);
		return g;
	}
}

const STEEL = 0x6d7478;
const DARK = 0x4c5359;
const YELLOW = 0xffd400;
const GREEN = 0x00713b;

/** Middle, width and height of what is printed: on the post, over the shelter, on the board. */
export const FLAG = { x: 0.4, y: 2.2, w: 0.66, h: 0.54 } as const;
export const SHEET = { x: 0.34, y: 1.35, w: 0.56, h: 0.7 } as const;
export const NAME = { y: 2.56, w: 2.6, h: 0.17 } as const;
export const BOARD = { x: 0.78, y: 2.86, w: 1.36, h: 0.51 } as const;
/** Half the thickness of the plates they are printed on, and a hair more. */
export const PROUD = { flag: 0.0135, sheet: 0.0335, board: 0.0915 } as const;
export const SHELTER = { long: 4.2, deep: 1.5 } as const;

/** The post: H in green on yellow, the plate for the lines, the case for the timetable. */
export function post(fine: boolean): Solid {
	const s = new Solid().with(STEEL).post(0, 0, 0.042, 0, 2.62, fine ? 12 : 5);
	s.with(YELLOW).disc([0, 2.84, 0], 0.235, 0.03, fine ? 32 : 10);
	s.with(GREEN);
	if (fine) ring(s, [0, 2.84], 0.235, 0.203, 0.0185);
	for (const x of [-0.07, 0.07]) s.box([x, 2.84, 0], [0.048, 0.25, 0.037]);
	s.box([0, 2.84, 0], [0.1, 0.048, 0.037]);
	s.with(fine ? DARK : 0xd9dbd8).box([FLAG.x, FLAG.y, 0], [FLAG.w + 0.02, FLAG.h + 0.02, 0.025]);
	s.with(fine ? DARK : 0xb9bcbc).box([SHEET.x, SHEET.y, 0], [SHEET.w + 0.06, SHEET.h + 0.06, 0.05]);
	if (!fine) return s;
	s.with(STEEL).box([SHEET.x, SHEET.y + SHEET.h / 2 + 0.045, 0], [SHEET.w + 0.08, 0.03, 0.08]);
	for (const y of [FLAG.y - 0.18, FLAG.y + 0.18, SHEET.y]) s.box([0.03, y, 0], [0.1, 0.04, 0.06]);
	return s.post(0, 0, 0.09, 0, 0.03, 12);
}

/** A flat green ring on both faces of the disc. */
function ring(s: Solid, [x, y]: [number, number], out: number, inner: number, z: number): void {
	const on = (t: number, r: number, side: number): V3 => [
		x + Math.cos(t) * r,
		y + Math.sin(t) * r,
		side * z
	];
	for (let i = 0; i < 32; i++) {
		const [a, b] = [(i / 32) * Math.PI * 2, ((i + 1) / 32) * Math.PI * 2];
		s.quad(on(a, inner, 1), on(a, out, 1), on(b, out, 1), on(b, inner, 1), [0, 0, 1]);
		s.quad(on(b, inner, -1), on(b, out, -1), on(a, out, -1), on(a, inner, -1), [0, 0, -1]);
	}
}

/** Steel, roof, bench and the lit case at the end; the road is at -x, its middle at the origin. */
export function shelter(fine: boolean): Solid {
	const { long, deep } = SHELTER;
	const s = new Solid().with(DARK);
	s.box([-0.05, 2.56, 0], [deep + 0.35, 0.1, long + 0.3]);
	s.box([-0.96, NAME.y, 0], [0.04, NAME.h + 0.02, NAME.w + 0.04]);
	for (const z of [-long / 2 + 0.06, long / 2 - 0.06])
		for (const x of [deep / 2 - 0.06, -deep / 2 + 0.3]) s.box([x, 1.26, z], [0.07, 2.52, 0.07]);
	if (!fine) {
		s.with(0x9fb0b4).box([deep / 2 - 0.06, 1.25, 0], [0.02, 1.9, long - 0.2]);
	} else {
		for (const z of [-long / 6, long / 6]) s.box([deep / 2 - 0.06, 1.26, z], [0.05, 2.52, 0.05]);
		for (const y of [0.28, 2.24]) s.box([deep / 2 - 0.06, y, 0], [0.045, 0.045, long - 0.12]);
	}
	// The bench: slats of wood on steel feet, with a rail to lean on.
	s.with(0x8a6238);
	const slats = fine ? 4 : 1;
	for (let i = 0; i < slats; i++)
		s.box([0.2 + (0.4 / slats) * (i + 0.5) - 0.02, 0.47, 0.35], [0.4 / slats - 0.015, 0.035, 2.5]);
	s.with(STEEL);
	for (const z of [-0.7, 1.4]) s.box([0.38, 0.23, z], [0.3, 0.46, 0.05]);
	// The case with a poster closes the end the vehicles come to rest at.
	const z = -long / 2 + 0.12;
	s.with(DARK).box([0.1, 1.24, z], [1.24, 1.9, 0.16]);
	for (const side of [1, -1]) poster(s, 0.1, 1.24, z + side * 0.083, side, fine);
	return s;
}

/** A poster of coloured fields: hills, a sun, a river. It advertises nothing. */
function poster(s: Solid, x: number, y: number, z: number, side: number, fine: boolean): void {
	const field = (l: number, b: number, r: number, t: number, hex: number, up = 0) => {
		const at = (u: number, v: number): V3 => [x + u * side, y + v, z + side * up];
		s.with(hex, 1).quad(at(l, b), at(r, b), at(r, t), at(l, t), [0, 0, side]);
	};
	field(-0.56, -0.86, 0.56, 0.86, 0xf2d9a4);
	if (!fine) return;
	/** What lies below a line of points from edge to edge, down to the foot. */
	const hill = (line: readonly number[], hex: number, up: number) => {
		const at = (u: number, v: number): V3 => [x + u * side, y + v, z + side * up];
		const step = 1.12 / (line.length - 1);
		s.with(hex, 1);
		line.slice(1).forEach((v, i) => {
			const [l, r] = [-0.56 + i * step, -0.56 + (i + 1) * step];
			s.quad(at(l, -0.86), at(r, -0.86), at(r, v), at(l, line[i]!), [0, 0, side]);
		});
	};
	const sun = (k: number): V3 => {
		const a = (k / 20) * Math.PI * 2;
		return [x + (0.2 + Math.cos(a) * 0.17) * side, y + 0.42 + Math.sin(a) * 0.17, z + side * 0.001];
	};
	s.with(0xe8683a, 1);
	for (let k = 0; k < 20; k += 2)
		s.quad([x + 0.2 * side, y + 0.42, z + side * 0.001], sun(k), sun(k + 1), sun(k + 2), [
			0,
			0,
			side
		]);
	hill([-0.05, 0.1, 0.02, 0.24, 0.12, 0.3, 0.08, 0.16], 0x8fa9b8, 0.002);
	hill([-0.1, -0.04, 0, -0.02, -0.08, -0.16, -0.2, -0.22], 0x6aa06a, 0.003);
	hill([-0.42, -0.38, -0.32, -0.3, -0.33, -0.38, -0.4, -0.36], 0x4d9fc4, 0.004);
	hill([-0.6, -0.55, -0.52, -0.5, -0.53, -0.6, -0.64, -0.62], 0x3f7d5a, 0.005);
}

/** The panes, each a thin sheet: along the back, and at the end the vehicles come from. */
export function panes(): Solid {
	const { long, deep } = SHELTER;
	const s = new Solid().with(0xdfeeee);
	for (const k of [-1, 0, 1])
		s.box([deep / 2 - 0.06, 1.26, (k * long) / 3], [0.012, 1.88, long / 3 - 0.09]);
	return s.box([0.18, 1.26, long / 2 - 0.06], [0.95, 1.88, 0.012]);
}

/** Mast and cabinet of the board. */
export function board(fine: boolean): Solid {
	const s = new Solid().with(STEEL).post(0, 0, 0.065, 0, BOARD.y + BOARD.h / 2, fine ? 12 : 5);
	s.with(0x1d2126).box([BOARD.x, BOARD.y, 0], [BOARD.w + 0.12, BOARD.h + 0.12, 0.18]);
	return fine ? s.with(STEEL).post(0, 0, 0.13, 0, 0.04, 12) : s;
}
