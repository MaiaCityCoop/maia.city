// Where a walker can be: the steps, stairs and gangways of every stand, the level ground round them,
// the walls nobody passes, and the way from the pavement through a gate and up the stairs to a seat.
import type { Pt } from '../../../city/geo';
import { BARRIER, barriers } from './barriers';
import { at, locate, stretch } from './edge';
import { looks } from './frame';
import { FLATS, GATES, type Hut, HUTS, outerWalls, type Wall } from './ground';
import { lot, type Place, standOf } from './places';
import {
	aisleAt,
	deepAt,
	dOf,
	holeAt,
	length,
	MOUTH,
	type Mouth,
	mouthAt,
	mouthFloor,
	mouthTop,
	rowsAt,
	type Stand,
	yOf
} from './rows';
import { STANDS } from './stands';
import { approach } from './street';

/** The highest step a foot takes without being asked: the walker's own number. */
export const FOOT = 0.38;

/** Steps of the stairs to one row of the stand. */
export const stepsOf = (stand: Stand): number => (stand.rise > 0.24 ? 2 : 1);

/** Which row `d` metres out of the front line is, and how far behind its front edge. */
export function rowOf(stand: Stand, d: number): { row: number; into: number } {
	let row = Math.floor((d - stand.gap) / stand.tread);
	for (const c of stand.cross)
		if (row > c.after) row = Math.max(Math.floor((d - stand.gap - c.deep) / stand.tread), c.after);
	row = Math.min(row, stand.rows - 1);
	return { row, into: row < 0 ? 0 : d - dOf(stand, row) };
}

/** The floor of a stand at a spot of it: rows, half steps on the stairs, gangways, the top. */
export function standFloor(stand: Stand, s: number, d: number): number {
	const { row, into } = rowOf(stand, d);
	const last = rowsAt(stand, s) - 1;
	const steps = stepsOf(stand);
	if (row < 0) {
		const up = stand.first - stand.low;
		const n = Math.max(Math.ceil(up / (stand.rise / steps)) - 1, 0);
		if (aisleAt(stand, s, d, 0) < 0 || n === 0) return stand.low;
		const k = Math.floor((d - (stand.gap - n * 0.3)) / 0.3) + 1;
		return stand.low + (up / (n + 1)) * Math.max(k, 0);
	}
	if (row >= last) return yOf(stand, last);
	const y = yOf(stand, row);
	const cross = stand.cross.some((c) => c.after === row);
	const deep = cross ? stand.tread + stand.cross.find((c) => c.after === row)!.deep : stand.tread;
	if (steps === 1 || aisleAt(stand, s, d, row) < 0 || into < deep - stand.tread / 2) return y;
	return y + stand.rise / 2;
}

function inRing(x: number, z: number, ring: readonly Pt[]): boolean {
	let inside = false;
	for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
		const [[ax, az], [bx, bz]] = [ring[i]!, ring[j]!];
		if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside;
	}
	return inside;
}

/** The highest floor not above `y` and a step, or null outside the stadium. */
export function floor(x: number, z: number, y = Infinity): number | null {
	let best: number | null = null;
	const say = (h: number) => {
		if (h <= y + FOOT && (best === null || h > best)) best = h;
	};
	for (const stand of STANDS) {
		const on = locate(stand.edge, x, z, 30);
		if (!on || on.d > deepAt(stand, on.s)) continue;
		const what = holeAt(stand, on.s, rowOf(stand, on.d).row);
		if (!what) say(standFloor(stand, on.s, on.d));
		if (!stand.mouths || on.d < mouthTop(stand).d) continue;
		// Under the upper steps lies the concourse, level with the street, and the stairs from it.
		say(what === 'passage' ? 0 : mouthAt(stand, on.s, on.d) ? mouthFloor(stand, on.d) : 0);
	}
	for (const f of FLATS)
		if (inRing(x, z, f.ring))
			say(
				f.slope ? f.y + f.slope[0] * (x - f.ring[0]![0]) + f.slope[1] * (z - f.ring[0]![1]) : f.y
			);
	return best;
}

/** Whether the back wall is open at `s`: at a door, or at the passage beside the main stand. */
const doorAt = (stand: Stand, s: number): boolean =>
	s < (stand.sides?.[0] ?? 0) ||
	(stand.doors?.some(
		(d) => Math.abs(d.s - s) * stretch(stand.edge, s, deepAt(stand, s)) < d.wide / 2
	) ??
		false);

/** Metres of a bend that one straight piece of wall may stand for. */
const CHORD = 1.6;

/** A wall along a stand, `d` out of its front line, from `a` to `b`. */
function along(
	stand: Stand,
	[a, b]: Pt,
	d: number | ((s: number) => number),
	how: Omit<Wall, 'from' | 'to'> | ((s: number) => Omit<Wall, 'from' | 'to'>)
): Wall[] {
	const out: Wall[] = [];
	const deep = (s: number) => (typeof d === 'number' ? d : d(s));
	const bent = stand.edge.pieces.length > 1;
	const long = (b - a) * stretch(stand.edge, b - a > 20 ? 40 : a, deep(a));
	const n = bent ? Math.ceil(long / CHORD) : 1;
	for (let i = 0; i < n; i++) {
		const [s, t] = [a + ((b - a) * i) / n, a + ((b - a) * (i + 1)) / n];
		const [p, q] = [at(stand.edge, s, deep(s)), at(stand.edge, t, deep(t))];
		const w = typeof how === 'function' ? how((s + t) / 2) : how;
		out.push({ from: [p.x, p.z], to: [q.x, q.z], ...w });
	}
	return out;
}

/** A wall straight up through the rows at `s`: the side of a stand, or a fence between blocks. */
function through(stand: Stand, s: number, over: number, kind: Wall['kind'], thick: number): Wall[] {
	const out: Wall[] = [];
	const deep = deepAt(stand, s);
	const n = Math.ceil(deep / 2);
	for (let i = 0; i < n; i++) {
		const [d, e] = [(deep * i) / n, (deep * (i + 1)) / n];
		const [p, q] = [at(stand.edge, s, d), at(stand.edge, s, e)];
		const high = standFloor(stand, s, e - 0.01) + over;
		const low = kind === 'side' ? 0 : standFloor(stand, s, d);
		out.push({ from: [p.x, p.z], to: [q.x, q.z], low, high, thick, kind, name: stand.name });
	}
	return out;
}

/** The front fence of a stand with its gates left open, its sides, its back and its screens. */
function wallsOf(stand: Stand): Wall[] {
	const long = length(stand);
	const name = stand.name;
	const fence = { low: 0, high: stand.fence, thick: 0.06, kind: 'fence' as const, name };
	const out = along(stand, [0, long], 0, fence);
	out.push(
		...along(
			stand,
			[0, long],
			(s) => deepAt(stand, s),
			(s) => {
				const high = yOf(stand, rowsAt(stand, s) - 1) + stand.back.high;
				const low = doorAt(stand, s) ? MOUTH.door : 0;
				return { low, high, thick: stand.back.thick, kind: 'wall', name };
			}
		)
	);
	for (const { s, e, d, y } of barriers(stand))
		out.push(
			...along(stand, [s, e], d, {
				low: y,
				high: y + BARRIER.high,
				thick: BARRIER.pipe,
				kind: 'rail',
				name
			})
		);
	for (const m of stand.mouths ?? []) out.push(...mouthWalls(stand, m));
	for (const [s, open] of [
		[stand.sides?.[0] ?? 0, stand.open[0]],
		[stand.sides?.[1] ?? long, stand.open[1]]
	] as const)
		out.push(...through(stand, s, 1.1, 'side', 0.12).slice(open ? 1 : 0));
	for (const s of stand.screens ?? []) out.push(...through(stand, s, 2.2, 'screen', 0.06));
	return out;
}

/** Both sides of a mouth: walls under the rows, with a railing where it is open above. */
function mouthWalls(stand: Stand, m: Mouth): Wall[] {
	const out: Wall[] = [];
	const { d: from, y } = mouthTop(stand);
	const to = from + MOUTH.tread * Math.round(y / MOUTH.step);
	const open = dOf(stand, stand.cross[0]!.after + m.cut + 1) - 0.1;
	const steps = [from];
	for (const end of [open, to])
		while (steps.at(-1)! < end) steps.push(Math.min(steps.at(-1)! + 1, end));
	for (const side of [-1, 1])
		for (let i = 1; i < steps.length; i++) {
			const [d, e] = [steps[i - 1]!, steps[i]!];
			const [a, b] = [d, e].map((v): Pt => {
				const p = at(
					stand.edge,
					m.s + (side * (m.wide / 2 + 0.06)) / stretch(stand.edge, m.s, v),
					v
				);
				return [p.x, p.z];
			});
			const under = yOf(stand, rowOf(stand, d + 0.01).row) - 0.3;
			const high = e <= open ? yOf(stand, rowOf(stand, e).row) + 1.1 : under;
			out.push({ from: a!, to: b!, low: 0, high, thick: 0.12, kind: 'side', name: 'mouth' });
		}
	return out;
}

/** The four sides of a hut. */
function hutWalls({ name, x, z, long, wide, high, face }: Hut): Wall[] {
	const [fx, fz] = looks(face);
	const corner = (a: number, b: number): Pt => [
		x + (fx * a * wide - fz * b * long) / 2,
		z + (fz * a * wide + fx * b * long) / 2
	];
	const ring = [corner(1, 1), corner(1, -1), corner(-1, -1), corner(-1, 1)];
	return ring.map((from, i) => ({
		from,
		to: ring[(i + 1) % 4]!,
		low: 0,
		high,
		thick: 0.1,
		kind: 'hut',
		name
	}));
}

let built: Wall[] | null = null;
/** Every wall a walker cannot pass, once. */
export function walls(): readonly Wall[] {
	built ??= [...STANDS.flatMap(wallsOf), ...outerWalls(), ...HUTS.flatMap(hutWalls)];
	return built;
}

/** Whether a body of `radius` at a height may be here. */
export function free(x: number, y: number, z: number, radius = 0.25): boolean {
	for (const w of walls()) {
		if (y + 1.7 < w.low || y + FOOT > w.high) continue;
		const [dx, dz] = [w.to[0] - w.from[0], w.to[1] - w.from[1]];
		const u = ((x - w.from[0]) * dx + (z - w.from[1]) * dz) / (dx * dx + dz * dz);
		const k = Math.min(Math.max(u, 0), 1);
		const far = Math.hypot(x - w.from[0] - dx * k, z - w.from[1] - dz * k);
		if (far < radius + w.thick / 2) return false;
	}
	return true;
}

const spot = (stand: Stand, s: number, d: number) => {
	const { x, z } = at(stand.edge, s, d);
	return { x, z };
};
export type Leg = { x: number; y: number; z: number; what: string };

/** From the pavement to a place: along the street, gate, forecourt, gangway, stairs, along the row. */
export function wayTo(p: Place): Leg[] {
	const inside = wayIn(p);
	let rest = 0;
	for (let i = 1; i < inside.length; i++) {
		const [a, b] = [inside[i - 1]!, inside[i]!];
		rest += Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
	}
	const [first] = inside;
	const gate = GATES.find((g) => g.name === gateOf(p))!;
	const street = approach(gate, [first!.x, first!.z], rest, lot(p, 5), lot(p, 6));
	return [...street.map(([x, z]) => ({ x, y: 0, z, what: 'pavement' })), ...inside];
}

const entryOf = (p: Place) => standOf(p.stand).entries.find((e) => e.blocks.includes(p.block))!;
const gateOf = (p: Place): string => entryOf(p).gate;

/** The same from the spot before the gate. */
function wayIn(p: Place): Leg[] {
	const stand = standOf(p.stand);
	const entry = entryOf(p);
	const gate = GATES.find((g) => g.name === entry.gate)!;
	const [ix, iz] = looks(gate.in);
	const out: Leg[] = [
		{ x: gate.x - ix * 2.4, y: 0, z: gate.z - iz * 2.4, what: 'pavement' },
		{ x: gate.x, y: 0, z: gate.z, what: 'gate' },
		{ x: gate.x + ix * 1.6, y: 0, z: gate.z + iz * 1.6, what: 'forecourt' },
		...entry.via.map(([x, y, z]) => ({ x, y, z, what: y > 0 ? 'stairs' : 'forecourt' }))
	];
	const put = (s: number, d: number, what: string) => {
		const { x, z } = at(stand.edge, s, d);
		out.push({ x, z, y: standFloor(stand, s, d), what });
	};
	const goal = locate(stand.edge, p.x, p.z, 40)!;
	const near = stand.aisles
		.filter((a) => (a.low ?? 0) <= p.row && (a.high ?? 99) >= p.row)
		.filter(
			(a) =>
				rowsAt(stand, a.s) > p.row &&
				!crosses(stand, a.s, goal.s, p.row) &&
				(!entry.s || !crosses(stand, a.s, entry.s))
		)
		.sort((a, b) => Math.abs(a.s - goal.s) - Math.abs(b.s - goal.s))[0]!;
	const go = (from: number, to: number, d: number, what: string) => {
		const n = Math.ceil(
			(Math.abs(to - from) * stretch(stand.edge, to, d)) / (what === 'row' ? 1 : 2)
		);
		for (let i = 1; i <= n; i++) put(from + ((to - from) * i) / n, d, what);
	};
	let [on, deep] = [entry.s, entry.d];
	if (entry.mouth !== undefined) {
		const { s } = stand.mouths![entry.mouth]!;
		const top = mouthTop(stand).d;
		const door = locate(stand.edge, gate.x, gate.z, 40)!.s;
		// Through the concourse to the foot of the stairs, then up.
		const n = Math.ceil(Math.abs(s - door) / 1.5);
		for (let i = 0; i <= n; i++) {
			const q = door + ((s - door) * i) / n;
			out.push({ ...spot(stand, q, deepAt(stand, q) - 1.4), y: 0, what: 'concourse' });
		}
		for (let d = deepAt(stand, s) - 1.8; d > top; d -= 0.4)
			out.push({ ...spot(stand, s, d), y: mouthFloor(stand, d), what: 'stairs' });
		[on, deep] = [s, top - 0.6];
	}
	put(on, deep, 'gangway');
	go(on, near.s, deep, 'gangway');
	const start = rowOf(stand, deep).row;
	const up = Math.sign(p.row - start);
	for (let r = start; r !== p.row + up && up; r += up)
		if (r >= 0) put(near.s, dOf(stand, r) + 0.2, 'stairs');
	go(near.s, goal.s, dOf(stand, p.row) + (stand.kind === 'seat' ? 0.2 : 0.14), 'row');
	out.push({ x: p.x, y: p.y, z: p.z, what: p.kind });
	return out;
}

/** Whether a fence, or in a row beside it a mouth, lies between two spots. */
function crosses(stand: Stand, a: number, b: number, row = -1): boolean {
	const between = (s: number) => s > Math.min(a, b) && s < Math.max(a, b);
	if (stand.screens?.some(between)) return true;
	const cut = row - (stand.cross[0]?.after ?? 0);
	return cut > 0 && (stand.mouths?.some((m) => cut <= m.cut + 5 && between(m.s)) ?? false);
}

/** Whether a spot of a stand is a hole of its rows. */
export const hole = (stand: Stand, s: number, d: number) => holeAt(stand, s, rowOf(stand, d).row);
