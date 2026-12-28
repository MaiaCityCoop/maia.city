// Every street a bus could use, in the whole world and not only in the middle: which one lies under
// a told way and where a driver keeps on it, and the shortest way over them where a bus turns round.
import type { Pt } from '../../../../city/geo';
import { WORLD } from '../../../../city/geo';
import { even, lengthOf, nearest, reversed } from '../../network/line';
import { keyOf, RANK, type Street } from '../../network/streets';

/** Metres beyond the edge of the world that still count, and the size of a square of the search. */
const BEYOND = 620;
const CELL = 14;
/** What a bus may use besides the streets of the cars: roads of stations, squares, bus lanes. */
const ALSO = new Set(['service', 'pedestrian', 'busway', 'track']);
/** A detour over these counts as so much longer. */
const DEAR: Record<string, number> = { pedestrian: 4, track: 6, service: 1.6, living_street: 1.6 };

export type Under = {
	x: number;
	z: number;
	dx: number;
	dz: number;
	/** Metres from the middle to the kerb, and to the lane, right of the way it is drawn. */
	half: number;
	street: Street;
};
type Step = { to: string; line: Pt[]; cost: number };

const near = ([x, z]: Pt) =>
	x > WORLD.minX - BEYOND &&
	x < WORLD.maxX + BEYOND &&
	z > WORLD.minZ - BEYOND &&
	z < WORLD.maxZ + BEYOND;

const [WIDE, LONG] = [512, 512];
const cellOf = (x: number, z: number) =>
	((Math.floor(x / CELL) + WIDE / 2) & (WIDE - 1)) * LONG +
	((Math.floor(z / CELL) + LONG / 2) & (LONG - 1));

export class BusStreets {
	private list: Street[] = [];
	private rails: Street[] = [];
	/** Marks along all streets: place, direction, number of the street; and which come next in a square. */
	private marks = new Float32Array(0);
	private of = new Uint16Array(0);
	private readonly from = new Int32Array(WIDE * LONG + 1);
	private items = new Int32Array(0);
	/** Marks along the tracks of the trams, each in the direction in which they are used. */
	private readonly tracks = new Map<number, { p: Pt; dir: Pt }[]>();
	/** Which way leads on from each point where streets meet. */
	private readonly steps = new Map<string, Step[]>();
	private spots?: { key: string; x: number; z: number }[];

	/** Marks all of them, step by step: it is the whole city. */
	*laying(streets: Street[]): Generator<void, this> {
		this.list = streets.filter((s) => (s.kind in RANK || ALSO.has(s.kind)) && s.line.some(near));
		this.rails = streets.filter((s) => s.kind === 'rail-standard_gauge' && s.line.some(near));
		for (const s of streets) if (s.kind === 'rail-tram' && s.line.some(near)) this.lay(s.line);
		yield;
		const marks: number[] = [];
		const of: number[] = [];
		for (const [n, street] of this.list.entries()) {
			if (n % 32 === 31) yield;
			const line = even(street.line, 3);
			line.forEach((p, i) => {
				if (!near(p)) return;
				const [a, b] = [line[Math.max(i - 1, 0)]!, line[Math.min(i + 1, line.length - 1)]!];
				const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
				marks.push(p[0], p[1], (b[0] - a[0]) / d, (b[1] - a[1]) / d);
				of.push(n);
			});
		}
		yield;
		this.marks = Float32Array.from(marks);
		this.of = Uint16Array.from(of);
		const cells = of.map((_, k) => cellOf(marks[k * 4]!, marks[k * 4 + 1]!));
		yield;
		for (const c of cells) this.from[c + 1]!++;
		for (let c = 0; c < WIDE * LONG; c++) this.from[c + 1]! += this.from[c]!;
		const at = this.from.slice();
		this.items = new Int32Array(of.length);
		cells.forEach((c, k) => {
			this.items[at[c]!++] = k;
		});
		return this;
	}

	private lay(track: Pt[]): void {
		const line = even(track, 2);
		line.forEach((p, i) => {
			const [a, b] = [line[Math.max(i - 1, 0)]!, line[Math.min(i + 1, line.length - 1)]!];
			const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
			const cell = cellOf(p[0], p[1]);
			const list = this.tracks.get(cell) ?? [];
			if (!list.length) this.tracks.set(cell, list);
			list.push({ p, dir: [(b[0] - a[0]) / d, (b[1] - a[1]) / d] });
		});
	}

	/** Metres to the right of a place at which the track of the trams runs the same way, if any. */
	track([x, z]: Pt, [dx, dz]: Pt): number | null {
		let [best, least] = [0, 4.5];
		for (let i = -1; i <= 1; i++)
			for (let j = -1; j <= 1; j++)
				for (const { p, dir } of this.tracks.get(cellOf(x + i * CELL, z + j * CELL)) ?? []) {
					const [ax, az] = [p[0] - x, p[1] - z];
					if (dir[0] * dx + dir[1] * dz < 0.9 || Math.abs(ax * dx + az * dz) > 1.6) continue;
					const off = az * dx - ax * dz;
					if (Math.abs(off) < least) [best, least] = [off, Math.abs(off)];
				}
		return least < 4.5 ? best : null;
	}

	/** The street that runs along a told way here: the closest one with the same direction. */
	under(x: number, z: number, dx: number, dz: number, reach = 12): Under | null {
		const { marks, from, items } = this;
		let best = -1;
		let least = reach * reach;
		for (let i = -1; i <= 1; i++)
			for (let j = -1; j <= 1; j++) {
				const c = cellOf(x + i * CELL, z + j * CELL);
				for (let n = from[c]!; n < from[c + 1]!; n++) {
					const k = items[n]! * 4;
					const [ax, az] = [marks[k]! - x, marks[k + 1]! - z];
					const d = ax * ax + az * az;
					if (d >= least) continue;
					const dot = marks[k + 2]! * dx + marks[k + 3]! * dz;
					const street = this.list[this.of[k / 4]!]!;
					if (Math.abs(dot) < 0.8) continue;
					// Roads beside the street are often as near; the street itself is meant. Against a
					// one-way street only buses go, and only where there is no other.
					const worse = (street.kind in RANK ? 0 : 2) + (street.oneway && dot < 0 ? 6 : 0);
					const far = worse ? (Math.sqrt(d) + worse) ** 2 : d;
					if (far < least) [least, best] = [far, k];
				}
			}
		if (best < 0) return null;
		const street = this.list[this.of[best / 4]!]!;
		return {
			...{ x: marks[best]!, z: marks[best + 1]!, dx: marks[best + 2]!, dz: marks[best + 3]! },
			...{ half: street.width / 2, street }
		};
	}

	/** Whether others come towards one here although the street found is a one-way street: where two
	 * of them end in one point, and where they open into a street for both directions. */
	meets({ x, z, dx, dz }: Under): boolean {
		const { marks, from, items } = this;
		for (let i = -1; i <= 1; i++)
			for (let j = -1; j <= 1; j++) {
				const c = cellOf(x + i * CELL, z + j * CELL);
				for (let n = from[c]!; n < from[c + 1]!; n++) {
					const k = items[n]! * 4;
					if ((marks[k]! - x) ** 2 + (marks[k + 1]! - z) ** 2 > 3) continue;
					const { oneway, kind } = this.list[this.of[k / 4]!]!;
					const dot = marks[k + 2]! * dx + marks[k + 3]! * dz;
					if (kind in RANK && (oneway ? dot < -0.9 : Math.abs(dot) > 0.9)) return true;
				}
			}
		return false;
	}

	/** Marks the one-way streets that buses use against the others: cars leave them room there. */
	mark(told: Pt[]): void {
		const line = even(told, 12);
		for (let i = 1; i < line.length; i++) {
			const [a, b] = [line[i - 1]!, line[i]!];
			const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
			const [dx, dz] = [(b[0] - a[0]) / d, (b[1] - a[1]) / d];
			const u = this.under((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, dx, dz, 9);
			if (u?.street.oneway && u.dx * dx + u.dz * dz < 0) u.street.contra = true;
		}
	}

	/** Whether a stretch without a street passes below a railway: it is a tunnel then. */
	below(line: Pt[]): boolean {
		const side = (a: Pt, b: Pt, p: Pt) =>
			(b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
		const [a, b] = [line[0]!, line.at(-1)!];
		return this.rails.some((r) =>
			r.line.some((q, i) => {
				const p = r.line[i - 1];
				return p && side(a, b, p) * side(a, b, q) < 0 && side(p, q, a) * side(p, q, b) < 0;
			})
		);
	}

	/** The name of the street around a place, for whoever has to be told where something is. */
	nameAt(x: number, z: number): string {
		let [best, least] = ['', 300];
		for (const s of this.list) {
			if (!s.name) continue;
			const [a] = s.line;
			if (Math.hypot(a![0] - x, a![1] - z) > 900) continue;
			const { d } = nearest(s.line, [x, z]);
			if (d < least) [least, best] = [d, s.name];
		}
		return best;
	}

	/** Finds where streets meet, for whoever wants to be led over them afterwards. */
	*joining(): Generator<void, void> {
		const { steps } = this;
		const uses = new Map<string, number>();
		for (const [n, { line }] of this.list.entries()) {
			if (n % 32 === 31) yield;
			line.forEach((p, i) => {
				const end = i === 0 || i === line.length - 1;
				uses.set(keyOf(p), (uses.get(keyOf(p)) ?? 0) + (end ? 2 : 1));
			});
		}
		const add = (line: Pt[], dear: number) => {
			const from = keyOf(line[0]!);
			const step = { to: keyOf(line.at(-1)!), line, cost: lengthOf(line) * dear };
			steps.set(from, [...(steps.get(from) ?? []), step]);
		};
		for (const [n, s] of this.list.entries()) {
			if (n % 32 === 31) yield;
			let now: Pt[] = [s.line[0]!];
			const dear = DEAR[s.kind] ?? 1;
			for (let i = 1; i < s.line.length; i++) {
				now.push(s.line[i]!);
				if (uses.get(keyOf(s.line[i]!))! < 2) continue;
				add(now, dear);
				if (!s.oneway) add(reversed(now), dear);
				now = [s.line[i]!];
			}
		}
	}

	/** The points where streets meet close to a place, ahead of it or behind it, and how far. */
	private nodes(p: Pt, dir: Pt, ahead: boolean): Map<string, number> {
		this.spots ??= [...this.steps.keys()].map((key) => {
			const [x, z] = key.split(',').map((v) => Number(v) / 100) as Pt;
			return { key, x, z };
		});
		const found: [string, number][] = [];
		for (const { key, x, z } of this.spots) {
			const [dx, dz] = [x - p[0], z - p[1]];
			const along = (dx * dir[0] + dz * dir[1]) * (ahead ? 1 : -1);
			if (along < 4 || along > 140) continue;
			const d = Math.abs(dx * dir[1] - dz * dir[0]) * 4 + along;
			if (d < 140) found.push([key, d]);
		}
		return new Map(found.sort((a, b) => a[1] - b[1]).slice(0, 5));
	}

	/** The shortest way over the streets from one place and direction to another, or nothing. */
	round(from: { p: Pt; dir: Pt }, to: { p: Pt; dir: Pt }, most: number): Pt[] {
		const [starts, ends] = [this.nodes(from.p, from.dir, true), this.nodes(to.p, to.dir, false)];
		const cost = new Map(starts);
		const before = new Map<string, { from: string; line: Pt[] }>();
		const open = new Set(starts.keys());
		let [goal, least] = ['', most];
		while (open.size) {
			let now = '';
			for (const k of open) if (now === '' || cost.get(k)! < cost.get(now)!) now = k;
			open.delete(now);
			const c = cost.get(now)!;
			if (c >= least) break;
			const left = ends.get(now);
			if (left !== undefined && before.has(now) && c + left < least)
				[goal, least] = [now, c + left];
			for (const step of this.steps.get(now) ?? []) {
				if (c + step.cost >= (cost.get(step.to) ?? Infinity)) continue;
				// Nobody turns a bus round on the spot.
				if (before.get(now)?.from === step.to) continue;
				cost.set(step.to, c + step.cost);
				before.set(step.to, { from: now, line: step.line });
				open.add(step.to);
			}
		}
		const parts: Pt[][] = [];
		for (let k = goal; before.has(k); k = before.get(k)!.from) parts.unshift(before.get(k)!.line);
		return parts.flatMap((l, i) => (i ? l.slice(1) : l));
	}
}
