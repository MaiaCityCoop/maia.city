// The body of a car as a skin stretched over cross sections. A few curves describe a model: the
// middle line over bonnet, glass and roof, the belt line, the width; everything else follows.
import { type Curve, pressed, smooth, through } from './flank';
import type { P3, Shape, Stuff } from './shape';

export type { Curve };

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
	/** Metal over the side windows: they end at this line, counted as in LINES. */
	brow?: number;
};

/** Lines along the body, from the sill to the middle of the roof. */
const LINES = 10;
export const [SILL, LOW, WIDE, CREASE, BELT, PANE, HEAD, EDGE, CROWN, MIDDLE] = [
	0, 1, 2, 3, 4, 5, 6, 7, 8, 9
] as const;

/** Marks the windscreen of a bus or a tram, behind which somebody drives. */
const SCREEN: [number, number][] = [
	[1, 1],
	[1, 1],
	[1, 1],
	[1, 1]
];
/** The gap between a tyre and the metal around it. */
export const ARCH = 0.05;
/** Half the width of the gap between two panels. */
const GAP = 0.0035;
/** Two pairs of lines close together: where the bonnet ends, and where the bumper begins. */
const [BONNET, BUMPER] = [7.12, 2.9];
/** How far the rear bumper stands out under the lid. */
const LEDGE = 0.026;

export class Skin {
	/** Gaps between the doors, metres behind the front bumper; only a near car has them. */
	seams: readonly number[] = [];
	/** The lines and steps of a coarse end, so that lamps lie on what is drawn and not under it. */
	drawn?: { lines: number[]; steps: number };
	/** Rubber instead of chrome along the foot of the windows. */
	plain = false;
	private readonly ended: P3[][][] = [];
	private readonly cuts = new Map<number, P3[]>();

	constructor(readonly b: Body) {}

	/** Where the two ends begin, metres behind the front bumper. */
	get ends(): [number, number] {
		const reach = this.b.wheel + 0.08;
		return [
			Math.min(this.b.axles[0] - reach, 0.42),
			Math.max(this.b.axles[1] + reach, this.b.length - 0.34)
		];
	}

	/** Metres from the middle to the side at a height, below the windows. */
	protected flank(u: number, y: number): number {
		const { b } = this;
		const half = (b.width / 2) * smooth(b.plan, u);
		const share = (y - b.sill) / (smooth(b.belt, u) - b.sill);
		// Around a wheel the sheet comes out to a lip.
		const d = Math.min(...b.axles.map((axle) => Math.hypot(u - axle, y - b.wheel)));
		const near = Math.min(Math.max(1 - (d - b.wheel - 0.055) / 0.12, 0), 1);
		const lip = near * near * (3 - 2 * near);
		return half - pressed(share) * (1 - 0.85 * lip) + 0.006 * lip;
	}

	/** The cross section at a place: half of it, from the sill up. */
	section(u: number): P3[] {
		const { b } = this;
		const half = (b.width / 2) * smooth(b.plan, u);
		const belt = smooth(b.belt, u);
		const top = Math.max(smooth(b.top, u), belt + 0.012);
		const rise = top - belt;
		const z = b.length / 2 - u;
		const low = Math.max(b.sill, this.arch(u));
		const wide = Math.max(b.sill + (belt - b.sill) * 0.52, low + 0.05);
		const crease = Math.max(belt - 0.1, wide + 0.02);
		const pane = Math.max(rise - 0.03, 0) * 0.93;
		const x = half - 0.045;
		const head = x - 0.02 - pane * b.lean;
		// Glass and bonnet are bowed: their middle lies further out than their edges.
		const bow = (share: number) => this.bow(u) * (1 - share * share) * Math.min(rise / 0.2, 1);
		const upper = (px: number, py: number): P3 => [px, py, z + bow(px / half)];
		const line: P3[] = [];
		for (const [j, y] of [low, low + 0.035, wide, crease].entries())
			line[j] = [this.flank(u, y), y, z];
		line[BELT] = [x, belt, z];
		line[PANE] = upper(x - 0.012, belt + Math.min(0.025, rise * 0.3));
		line[HEAD] = upper(head, belt + Math.min(0.03, rise * 0.4) + pane);
		line[EDGE] = upper(head - 0.075, belt + rise * 0.97);
		line[CROWN] = upper((head - 0.075) * 0.5, belt + rise * 0.993);
		line[MIDDLE] = upper(0, top);
		return line;
	}

	/** The same cross section between two of its lines, where the metal is round. */
	at(u: number, j: number): P3 {
		let line = this.cuts.get(u);
		if (!line) this.cuts.set(u, (line = this.section(u)));
		const i = Math.floor(j);
		const t = j - i;
		if (!t) return line[i]!;
		const [p, q] = [line[i]!, line[i + 1]!];
		const mid = [0, 1, 2].map((k) => p[k]! + (q[k]! - p[k]!) * t) as P3;
		if (j < BELT) return [this.flank(u, mid[1]), mid[1], mid[2]];
		// Side windows are a little round, or the houses in them would stand as in a mirror.
		if (i === PANE) return [mid[0] + 0.06 * t * (1 - t) * Math.min(q[1] - p[1], 1), mid[1], mid[2]];
		if (i < HEAD) return mid;
		const before = i > HEAD ? line[i - 1]! : (p.map((v, k) => 2 * v - q[k]!) as P3);
		const [x, y, z] = line[CROWN]!;
		return through(before, p, q, line[i + 2] ?? [-x, y, z], t);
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
		const r = wheel + ARCH;
		const d = Math.min(Math.abs(u - axles[0]), Math.abs(u - axles[1]));
		return d < r ? wheel + Math.sqrt(r * r - d * d) : 0;
	}

	/** A row of the rounded end: from the middle line out to where the side begins. */
	private endRow(end: 0 | 1, j: number, steps: number): P3[] {
		const { b } = this;
		const from = this.ends[end];
		const edge = this.at(from, j);
		if (j === MIDDLE) return Array.from({ length: steps + 1 }, () => edge);
		const list = end ? b.tail : b.nose;
		// The list runs from the top down; the lines run from the sill up.
		const along = (k: 0 | 1) =>
			smooth(
				list.map((p, i) => [i, p[k]]),
				LINES - 1 - j
			);
		// The rear bumper is a part of its own: the lid stands a little further in, over a ledge.
		const step = end && b.length < 5 ? LEDGE * Math.min(Math.max((5.2 - j) / 1.6, 0), 1) : 0;
		const [inset, height] = [along(0) + (j > BUMPER + 0.01 ? step : 0), along(1)];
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

	/** The surface of an end at a place seen from in front or behind; pushed out a little. Where it
	 * turns round the corner a lamp needs more room towards the road for the same height over it. */
	onEnd(end: 0 | 1, x: number, y: number, out = 0.006): P3 {
		const z = this.depth(end, x, y);
		const d = 0.012;
		const across = (z - this.depth(end, Math.max(x - d, 0), y)) / d;
		const up = (this.depth(end, x, y + d) - this.depth(end, x, y - d)) / (2 * d);
		const more = Math.min(Math.hypot(1, across, up), 5) * out;
		return [x, y, z + (end ? -more : more)];
	}

	/** How far along the body an end lies at a place, on the very faces that are drawn. */
	private depth(end: 0 | 1, x: number, y: number): number {
		const steps = this.drawn?.steps ?? 24;
		const rows = (this.ended[end] ??= (
			this.drawn?.lines ?? Array.from({ length: LINES * 3 - 2 }, (_, k) => k / 3)
		).map((j) => this.endRow(end, j, steps)));
		const cut = rows.map((row): P3 => {
			const wide = row.at(-1)![0];
			const t = Math.min(wide > 0 ? x / wide : 1, 1) * steps;
			const i = Math.min(Math.floor(t), steps - 1);
			const [p, q] = [row[i]!, row[i + 1]!];
			return [x, p[1] + (q[1] - p[1]) * (t - i), p[2] + (q[2] - p[2]) * (t - i)];
		});
		let k = 0;
		while (k < cut.length - 2 && y > cut[k + 1]![1]) k++;
		const [p, q] = [cut[k]!, cut[k + 1]!];
		const f = Math.min(Math.max((y - p[1]) / (q[1] - p[1] || 1), 0), 1);
		return p[2] + (q[2] - p[2]) * f;
	}

	/** The surface of the side at a height and a place. */
	onSide(u: number, y: number, out = 0.004): P3 {
		const line = this.section(u);
		if (y < line[BELT]![1]) return [this.flank(u, y) + out, y, line[BELT]![2]];
		let k: number = BELT;
		while (k < HEAD - 1 && y > line[k + 1]![1]) k++;
		const [p, q] = [line[k]!, line[k + 1]!];
		const f = Math.min(Math.max((y - p[1]) / (q[1] - p[1] || 1), 0), 1);
		return [p[0] + (q[0] - p[0]) * f + out, y, p[2] + (q[2] - p[2]) * f];
	}

	/** What a cell of the skin is made of. */
	protected stuffAt(line: number, u: number): Stuff {
		const { b } = this;
		const j = Math.floor(line);
		const within = ([from, to]: [number, number]) => u > from && u < to;
		if (line >= 0.5 && j < BELT && this.seams.some((s) => Math.abs(u - s) < GAP)) return 'inside';
		if (line === BONNET && u < b.screen[0]) return 'inside';
		const last = b.length < 5 ? b.axles[1] + 0.3 : b.length;
		if (line === BUMPER && (u < b.axles[0] - 0.1 || u > last)) return 'inside';
		// Black under the foot of the windscreen, where the wipers lie.
		if (j >= EDGE && u > b.screen[0] - 0.07 && u < b.screen[0]) return 'plastic';
		if (j >= EDGE && (within(b.screen) || (within(b.back) && b.blind === undefined)))
			return 'glass';
		if (j === PANE && within(b.windows)) {
			if ((b.blind !== undefined && u > b.blind) || line >= (b.brow ?? 9)) return 'paint';
			return b.posts.some(within) || line > (b.brow ?? 6) - 0.1 ? 'plastic' : 'glass';
		}
		if (j === BELT && within(b.windows) && b.blind === undefined)
			return this.plain || line === 4.5 ? 'plastic' : 'chrome';
		if (j === SILL && !this.arch(u)) return 'plastic';
		return 'paint';
	}

	/** The same for the rounded ends; `t` runs from the middle to the corner. */
	protected endStuff(end: 0 | 1, line: number, t: number): Stuff {
		const j = Math.floor(line);
		// A van has two doors at the back, no lid with a line under it.
		if (end ? line === BUMPER && this.b.length < 5 : line === BONNET || line === BUMPER)
			return 'inside';
		// Near by the glass itself lies on a black field, see tail.ts.
		if (end && this.b.hatch && j === PANE && t < 0.9)
			return this.seams.length ? 'plastic' : 'glass';
		return j === SILL ? 'plastic' : 'paint';
	}

	/** One half of the body; `lines` and `stations` decide how fine it is. */
	half(shape: Shape, stations: number[], lines: number[], steps: number): void {
		const rows = lines.map((j) => stations.map((u) => this.at(u, j)));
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
					else shape.quad(p, q, s, t, SCREEN);
				}
		}
	}
}

/** Places along the body where the skin needs a cross section: its corners, its arches, its posts. */
export function stationsOf(skin: Skin, fine: 0 | 1 | 2 | 3): number[] {
	const { b } = skin;
	const [from, to] = skin.ends;
	const within = (u: number) => u > from + 0.03 && u < to - 0.03;
	const corners = [b.screen[0], b.screen[1], b.back[0], b.back[1]];
	if (fine < 3) corners.push(...b.windows);
	if (fine < 2) corners.push(...b.posts.flat(), ...(b.blind === undefined ? [] : [b.blind]));
	const round: number[] = [];
	if (fine < 2) {
		round.push(...b.top.map(([u]) => u));
		const n = fine ? 5 : 12;
		for (const axle of b.axles)
			for (let i = 1; i < n; i++)
				(fine ? corners : round).push(axle + (b.wheel + ARCH) * Math.cos((i / n) * Math.PI));
		const step = fine ? (b.length > 5 ? 0.8 : 0.46) : b.length > 5 ? 0.18 : 0.13;
		for (let u = from; u < to; u += step) round.push(u);
	} else if (fine === 2)
		for (const axle of b.axles)
			for (const k of [-0.98, -0.6, 0.6, 0.98]) round.push(axle + k * (b.wheel + 0.05));
	else round.push((b.screen[1] + to) / 2);
	// The metal ends sharply at a wheel arch and at the gap between two doors.
	const cuts: [at: number, half: number][] = [];
	if (fine < 2)
		for (const axle of b.axles)
			for (const s of [-1, 1]) cuts.push([axle + s * (b.wheel + ARCH), 0.002]);
	if (!fine) for (const u of skin.seams) cuts.push([u, GAP]);
	const kept = [from, to, ...cuts.filter(([u]) => within(u)).flatMap(([u, h]) => [u - h, u + h])];
	// Corners come first; what only makes the metal rounder fills the room between them.
	const add = (list: number[], apart: number) => {
		for (const u of list)
			if (u > from && u < to && kept.every((k) => Math.abs(k - u) > apart)) kept.push(u);
	};
	add(corners, [0.01, 0.025, 0.14, 0.3][fine]!);
	add(round, [0.018, 0.13, 0.14, 0.3][fine]!);
	return kept.sort((x, y) => x - y);
}

export const ALL_LINES = Array.from({ length: LINES }, (_, i) => i);
/** A car one could touch: round everywhere, with the gaps around bonnet and bumpers. */
export const NEAR_LINES = [
	...[0, 1, 1.3, 1.65, 2, 2.3, 2.6, 2.67, 2.9, 2.935, 3, 3.33, 3.66, 4, 4.5, 5, 5.3, 5.6, 5.93],
	...[6, 6.33, 6.66, 7, 7.12, 7.165, 7.5, 8, 8.5, 9]
];
export const MOST_LINES = [SILL, 1, WIDE, 2.5, CREASE, BELT, PANE, HEAD, EDGE, CROWN, MIDDLE];
export const FEW_LINES = [SILL, WIDE, BELT, PANE, HEAD, MIDDLE];
export const LEAST_LINES = [SILL, BELT, HEAD, MIDDLE];
