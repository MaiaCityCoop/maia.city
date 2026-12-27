// The body of a car as a skin stretched over cross sections. A few curves describe a model: the
// middle line over bonnet, glass and roof, the belt line, the width; everything else follows.
import type { P3, Shape, Stuff } from './shape';

/** Points of a curve: metres behind the front bumper, and the value there. */
export type Curve = [number, number][];

export type Body = {
	length: number;
	width: number;
	wheel: number;
	/** Front and rear axle, metres behind the front bumper. */
	axles: [number, number];
	/** Height of the middle line from the bonnet's edge to the boot's edge. */
	top: Curve;
	/** Height of the edge between side and glass. */
	belt: Curve;
	/** Half the width, as a share of the full half width. */
	plan: Curve;
	/** Windscreen, rear screen: from and to, metres behind the front bumper. */
	screen: [number, number];
	back: [number, number];
	/** Side windows, front to rear, and the black posts between them. */
	windows: [number, number];
	posts: [number, number][];
	/** How far the side windows lean in, metres per metre of height. */
	lean: number;
	/** The middle line of the nose and the tail from the top down: metres in from the end, height. */
	nose: [number, number][];
	tail: [number, number][];
	/** How round the corners are seen from above: 2 round, 5 square. */
	round: [number, number];
	/** Height of the sill. */
	sill: number;
	/** Dark plastic around the arches and along the sill. */
	clad?: boolean;
	/** The rear window is part of the tail. */
	hatch?: boolean;
	/** Panels instead of windows behind this place. */
	blind?: number;
};

export function curve(points: Curve, u: number): number {
	let i = 0;
	while (i < points.length - 2 && u > points[i + 1]![0]) i++;
	const [a, b] = [points[i]!, points[i + 1]!];
	const t = Math.min(Math.max((u - a[0]) / (b[0] - a[0]), 0), 1);
	return a[1] + (b[1] - a[1]) * t;
}

/** The same, rounded at the points. */
export function soft(points: Curve, u: number, r = 0.09): number {
	return (curve(points, u - r) + 2 * curve(points, u) + curve(points, u + r)) / 4;
}

/** Lines along the body, from the sill to the middle of the roof. */
const LINES = 10;
export const [SILL, LOW, WIDE, CREASE, BELT, PANE, HEAD, EDGE, CROWN, MIDDLE] = [
	0, 1, 2, 3, 4, 5, 6, 7, 8, 9
] as const;

export class Skin {
	constructor(readonly b: Body) {}

	/** Where the two ends begin, metres behind the front bumper. */
	get ends(): [number, number] {
		const reach = this.b.wheel + 0.08;
		return [
			Math.min(this.b.axles[0] - reach, 0.42),
			Math.max(this.b.axles[1] + reach, this.b.length - 0.34)
		];
	}

	/** The cross section at a place: half of it, from the sill up. */
	section(u: number): P3[] {
		const { b } = this;
		const half = (b.width / 2) * soft(b.plan, u, 0.15);
		const belt = soft(b.belt, u);
		const top = Math.max(soft(b.top, u, 0.05), belt + 0.012);
		const rise = top - belt;
		const arch = this.arch(u);
		const z = b.length / 2 - u;
		const low = Math.max(b.sill, arch);
		const wide = Math.max(b.sill + (belt - b.sill) * 0.52, low + 0.05);
		const crease = Math.max(belt - 0.1, wide + 0.02);
		const pane = Math.max(rise - 0.03, 0) * 0.93;
		const x = half - 0.045;
		const head = x - 0.02 - pane * b.lean;
		// Glass and bonnet are bowed: their middle lies further out than their edges.
		const bow = (share: number) => this.bow(u) * (1 - share * share) * Math.min(rise / 0.2, 1);
		const upper = (px: number, py: number): P3 => [px, py, z + bow(px / half)];
		const line: P3[] = [];
		line[SILL] = [half - (arch > b.sill ? 0.004 : 0.05), low, z];
		line[LOW] = [half - (arch > b.sill ? 0 : 0.03), low + 0.035, z];
		line[WIDE] = [half, wide, z];
		line[CREASE] = [half - 0.004, crease, z];
		line[BELT] = [x, belt, z];
		line[PANE] = upper(x - 0.012, belt + Math.min(0.025, rise * 0.3));
		line[HEAD] = upper(head, belt + Math.min(0.03, rise * 0.4) + pane);
		line[EDGE] = upper(head - 0.075, belt + rise * 0.97);
		line[CROWN] = upper((head - 0.075) * 0.5, belt + rise * 0.993);
		line[MIDDLE] = upper(0, top);
		return line;
	}

	private bow(u: number): number {
		const { screen, back } = this.b;
		if (u < (screen[1] + back[0]) / 2)
			return 0.13 * Math.max(1 - Math.max(u - screen[1], 0) / 0.5, 0);
		return -0.1 * Math.max(1 - Math.max(back[0] - u, 0) / 0.5, 0);
	}

	/** The upper edge of the wheel arch, or 0 between the wheels. */
	arch(u: number): number {
		const { wheel, axles } = this.b;
		const r = wheel + 0.055;
		const d = Math.min(Math.abs(u - axles[0]), Math.abs(u - axles[1]));
		return d < r ? wheel + Math.sqrt(r * r - d * d) : 0;
	}

	/** A row of the rounded end: from the middle line out to where the side begins. */
	private endRow(end: 0 | 1, j: number, steps: number): P3[] {
		const { b } = this;
		const from = this.ends[end];
		const edge = this.section(from)[j]!;
		if (j === MIDDLE) return Array.from({ length: steps + 1 }, () => edge);
		const list = end ? b.tail : b.nose;
		// The list runs from the top down; the lines run from the sill up.
		const [inset, height] = list[LINES - 1 - j]!;
		return Array.from({ length: steps + 1 }, (_, i): P3 => {
			const t = i / steps;
			const s = t ** b.round[end];
			const deep = end ? b.length - inset : inset;
			const zMid = b.length / 2 - deep;
			return [edge[0] * t, height + (edge[1] - height) * s * s, zMid + (edge[2] - zMid) * s];
		});
	}

	end(end: 0 | 1, steps: number, lines: number[]): P3[][] {
		return lines.map((j) => this.endRow(end, j, steps));
	}

	/** The surface of an end at a place seen from in front or behind; pushed out a little. */
	onEnd(end: 0 | 1, x: number, y: number, out = 0.006): P3 {
		const rows = Array.from({ length: LINES }, (_, j) => this.endRow(end, j, 24));
		const cut = rows.map((row): P3 => {
			const wide = row.at(-1)![0];
			const t = Math.min(wide > 0 ? x / wide : 1, 1) * 24;
			const i = Math.min(Math.floor(t), 23);
			const [p, q] = [row[i]!, row[i + 1]!];
			return [x, p[1] + (q[1] - p[1]) * (t - i), p[2] + (q[2] - p[2]) * (t - i)];
		});
		let k = 0;
		while (k < LINES - 2 && y > cut[k + 1]![1]) k++;
		const [p, q] = [cut[k]!, cut[k + 1]!];
		const f = Math.min(Math.max((y - p[1]) / (q[1] - p[1] || 1), 0), 1);
		return [x, y, p[2] + (q[2] - p[2]) * f + (end ? -out : out)];
	}

	/** The surface of the side at a height and a place. */
	onSide(u: number, y: number, out = 0.004): P3 {
		const line = this.section(u);
		let k = 0;
		while (k < HEAD - 1 && y > line[k + 1]![1]) k++;
		const [p, q] = [line[k]!, line[k + 1]!];
		const f = Math.min(Math.max((y - p[1]) / (q[1] - p[1] || 1), 0), 1);
		return [p[0] + (q[0] - p[0]) * f + out, y, p[2] + (q[2] - p[2]) * f];
	}

	/** What a cell of the skin is made of. */
	protected stuffAt(j: number, u: number): Stuff {
		const { b } = this;
		const within = ([from, to]: [number, number]) => u > from && u < to;
		if (j >= EDGE && (within(b.screen) || (within(b.back) && b.blind === undefined)))
			return 'glass';
		if (j === PANE && within(b.windows)) {
			if (b.blind !== undefined && u > b.blind) return 'paint';
			return b.posts.some(within) ? 'plastic' : 'glass';
		}
		if (j === BELT && within(b.windows) && b.blind === undefined) return 'chrome';
		if (b.clad && j <= SILL + (this.arch(u) ? 1 : 0)) return 'plastic';
		if (j === SILL && !this.arch(u)) return 'plastic';
		return 'paint';
	}

	/** The same for the rounded ends; `t` runs from the middle to the corner. */
	protected endStuff(end: 0 | 1, j: number, t: number): Stuff {
		if (end && this.b.hatch && j === PANE && t < 0.86) return 'glass';
		return j === SILL ? 'plastic' : 'paint';
	}

	/** One half of the body; `lines` and `stations` decide how fine it is. */
	half(shape: Shape, stations: number[], lines: number[], steps: number): void {
		const rows = lines.map((j) => stations.map((u) => this.section(u)[j]!));
		for (let r = 0; r + 1 < lines.length; r++)
			for (let c = 0; c + 1 < stations.length; c++) {
				const u = (stations[c]! + stations[c + 1]!) / 2;
				shape.of(this.stuffAt(lines[r]!, u));
				const [a, d] = [rows[r]!, rows[r + 1]!];
				shape.quad(a[c]!, a[c + 1]!, d[c + 1]!, d[c]!);
			}
		// Under the sill and into the arches it is dark.
		shape.of('inside');
		const deep = this.b.width / 2 - 0.3;
		const low = rows[0]!;
		for (let c = 0; c + 1 < stations.length; c++) {
			const [p, q] = [low[c]!, low[c + 1]!];
			shape.quad(p, [deep, p[1], p[2]], [deep, q[1], q[2]], q);
			shape.quad(
				[deep, p[1], p[2]],
				[0, this.b.sill, p[2]],
				[0, this.b.sill, q[2]],
				[deep, q[1], q[2]]
			);
		}
		for (const end of [0, 1] as const) {
			const grid = this.end(end, steps, lines);
			for (let r = 0; r + 1 < lines.length; r++)
				for (let c = 0; c < steps; c++) {
					shape.of(this.endStuff(end, lines[r]!, (c + 0.5) / steps));
					const [p, q, s, t] = [
						grid[r]![c]!,
						grid[r]![c + 1]!,
						grid[r + 1]![c + 1]!,
						grid[r + 1]![c]!
					];
					if (end) shape.quad(q, p, t, s);
					else shape.quad(p, q, s, t);
				}
		}
	}
}

/** Places along the body where the skin needs a cross section: its corners, its arches, its posts. */
export function stationsOf(skin: Skin, fine: 0 | 1 | 2 | 3): number[] {
	const { b } = skin;
	const [from, to] = skin.ends;
	const out = [from, to, b.screen[0], b.screen[1], b.back[0], b.back[1]];
	if (fine < 2) out.push(...b.top.map(([u]) => u));
	if (fine < 3) out.push(b.windows[0], b.windows[1]);
	if (fine < 2) {
		out.push(...b.posts.flat(), ...(b.blind === undefined ? [] : [b.blind]));
		const n = fine ? 5 : 12;
		for (const axle of b.axles)
			for (let i = 0; i <= n; i++)
				out.push(axle + (b.wheel + 0.055) * Math.cos((i / n) * Math.PI) * 0.9999);
	} else if (fine === 2)
		for (const axle of b.axles)
			for (const k of [-0.98, -0.6, 0.6, 0.98]) out.push(axle + k * (b.wheel + 0.05));
	if (fine === 0) for (let u = from; u < to; u += 0.22) out.push(u);
	if (fine === 3) out.push((b.screen[1] + to) / 2);
	const sorted = out.filter((u) => u >= from && u <= to).sort((x, y) => x - y);
	const apart = [0.018, 0.08, 0.14, 0.3][fine]!;
	const kept: number[] = [];
	for (const u of sorted) if (!kept.length || u - kept.at(-1)! > apart) kept.push(u);
	if (to - kept.at(-1)! > 1e-6) kept[kept.length - 1] = to;
	return kept;
}

export const ALL_LINES = Array.from({ length: LINES }, (_, i) => i);
export const MOST_LINES = [SILL, WIDE, CREASE, BELT, PANE, HEAD, EDGE, MIDDLE];
export const FEW_LINES = [SILL, WIDE, BELT, PANE, HEAD, MIDDLE];
export const LEAST_LINES = [SILL, BELT, HEAD, MIDDLE];
