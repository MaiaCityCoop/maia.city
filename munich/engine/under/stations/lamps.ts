// Where a plain station's light comes from: tubes along the platforms, over the ways and up the
// stairs. The same list is baked, drawn and mirrored.
import { within } from '../../../city/outlines';
import type { Lamp, V2, V3 } from '../../rooms/contract';
import { block, joined } from '../../rooms/shapes';
import type { Ways } from '../data';
import { EDGE } from '../places';
import type { Area, Well } from '../plan';
import type { Built } from './plain';
import { CLEAR, wellFrame } from './shape';

/** `y` is its height at `a`; towards `b` it climbs by `climb`. `flush` ones lie in the ceiling. */
export type Tube = { a: V2; b: V2; y: number; long: number; climb?: number; flush?: boolean };

/** Metres from row to row, from the middle of a lamp to the next in its row, and of a lamp. */
export type Rows = { across: number; along: number; long: number };

/** Metres from the platform's edge to the first row, and from row to row where it is wide. */
const FIRST = 1.2;
const NEXT = 3.1;

/** One row of tubes. The first along a platform has no gap; others leave out stairs and walls. */
function row({ floor, turn }: Built, tubes: Tube[], points: V2[], first: boolean): boolean {
	const halls = floor.cells.filter((c) => c.kind === 'hall');
	const others = tubes.length;
	for (let i = 1; i < points.length; i++) {
		const [a, b] = [points[i - 1]!, points[i]!];
		const at = turn.back([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
		const hall = halls.find((c) =>
			c.floor.some((f) => within(f.ring, ...at) && !f.holes.some((h) => within(h, ...at)))
		);
		const near = (t: Tube) => Math.hypot(t.a[0] - a[0], t.a[1] - a[1]) < 2.4;
		if (!first && (!hall || tubes.slice(0, others).some(near))) continue;
		tubes.push({ a, b, y: (hall ?? halls[0]!).high - 0.09, long: 1.5 });
	}
	return tubes.length > others;
}

const SHORT = 1.2;
const under = (areas: readonly Area[], [x, z]: readonly [number, number]) =>
	areas.some((a) => within(a.ring, x, z) && !a.holes.some((h) => within(h, x, z)));
const clear = (tubes: readonly Tube[], [x, z]: V2, far: number) =>
	!tubes.some((t) => Math.hypot((t.a[0] + t.b[0]) / 2 - x, (t.a[1] + t.b[1]) / 2 - z) < far);

/** Short tubes over the ways people take across a floor; with `flush` only where no row came. */
function alongWays({ floor, turn }: Built, tubes: Tube[], flush = false): void {
	const cells = floor.cells.filter((c) => c.kind === 'way');
	for (const path of floor.paths)
		for (let i = 1; i < path.length; i++) {
			const [p, q] = [turn.at(path[i - 1]!), turn.at(path[i]!)];
			const long = Math.hypot(q[0] - p[0], q[1] - p[1]);
			const [ux, uz] = [(q[0] - p[0]) / long, (q[1] - p[1]) / long];
			for (let s = 2.2; s < long; s += 3.2) {
				const m: V2 = [p[0] + ux * s, p[1] + uz * s];
				const cell = cells.find((c) => under(c.ceiling, turn.back(m)));
				if (!cell || !clear(tubes, m, flush ? 3.4 : 2.6)) continue;
				const [hx, hz] = [(ux * SHORT) / 2, (uz * SHORT) / 2];
				tubes.push({
					...{ a: [m[0] - hx, m[1] - hz], b: [m[0] + hx, m[1] + hz] },
					...{ y: cell.high - (flush ? 0.012 : 0.09), long: SHORT, flush }
				});
			}
		}
}

/** The rest of a wide floor gets a grid, so that no corner of a mezzanine stays dark. */
function fill({ floor, turn }: Built, tubes: Tube[]): void {
	const EVERY = 4.2;
	for (const cell of floor.cells) {
		if (cell.kind !== 'way') continue;
		const ring = cell.area.ring.map(turn.at);
		const [xs, zs] = [ring.map((p) => p[0]), ring.map((p) => p[1])];
		const [x1, z1] = [Math.max(...xs), Math.max(...zs)];
		for (let x = Math.min(...xs) + EVERY / 2; x < x1; x += EVERY)
			for (let z = Math.min(...zs) + EVERY / 2; z < z1; z += EVERY) {
				const free = [-0.9, 0, 0.9].every((d) => under(cell.ceiling, turn.back([x, z + d])));
				if (!free || !clear(tubes, [x, z], 3)) continue;
				tubes.push({
					...{ a: [x, z - SHORT / 2], b: [x, z + SHORT / 2] },
					...{ y: cell.high - 0.09, long: SHORT }
				});
			}
	}
}

/** Straight rows over the whole floor, all the same way, wherever there is ceiling around a lamp. */
function inRows({ floor, turn }: Built, tubes: Tube[], { across, along, long }: Rows): void {
	for (const cell of floor.cells) {
		const ring = cell.area.ring.map(turn.at);
		const [xs, zs] = [ring.map((p) => p[0]), ring.map((p) => p[1])];
		const [x0, z0] = [Math.min(...xs), Math.min(...zs)];
		for (let i = Math.floor(x0 / across); (i + 0.5) * across < Math.max(...xs); i++)
			for (let k = Math.floor(z0 / along); (k + 0.5) * along < Math.max(...zs); k++) {
				const [x, z] = [(i + 0.5) * across, (k + 0.5) * along];
				const free = [-long / 2 - 0.2, 0, long / 2 + 0.2].every((d) =>
					[-0.35, 0.35].every((e) => under(cell.ceiling, turn.back([x + e, z + d])))
				);
				if (!free) continue;
				tubes.push({
					...{ a: [x, z - long / 2], b: [x, z + long / 2], long, flush: true },
					y: cell.high - 0.012
				});
			}
	}
}

/** Tubes that climb with the stairs: under the shaft's roof, and on its wall where it is open. */
function overStairs(
	{ at, up, run, slope, low, high }: ReturnType<typeof wellFrame>,
	{ closes, hole, wide }: Well,
	/** Short ways up have no room for a lamp over one's head; then it burns beside the hand. */
	low1 = false
): (Tube & { on: 'roof' | 'wall' })[] {
	const out: (Tube & { on: 'roof' | 'wall' })[] = [];
	const flat = SHORT / Math.hypot(1, slope);
	for (let d = closes + 0.7; d < run; d += 2.6) {
		const on = d + flat / 2 < hole ? 'roof' : 'wall';
		const step = low + slope * d;
		const lift = low1 ? Math.min(1.95, high - 0.35 - step) : 1.95;
		const y = step + (on === 'roof' ? CLEAR - 0.1 : lift);
		if (on === 'wall' && (y > high - 0.3 || lift < 0.9)) break;
		const [x, z] = at(d, on === 'roof' ? 0 : 0.09 - wide / 2);
		const [hx, hz] = [(up[0] * flat) / 2, (up[1] * flat) / 2];
		out.push({
			...{ a: [x - hx, z - hz], b: [x + hx, z + hz], long: SHORT, on },
			...{ y: y - (slope * flat) / 2, climb: slope * flat }
		});
	}
	return out;
}

/** Where tubes hang: along the platforms, along the mapped ways, and over the stairs. */
export function lampsOf(
	b: Built,
	ways: Ways,
	colour: V3,
	rows?: Rows
): { lamps: Lamp[]; tubes: Tube[] } {
	const { floor, turn, rails, wells } = b;
	const tubes: Tube[] = [];
	const sides = rails.flatMap((rail) =>
		(['left', 'right'] as const).filter((side) => rail[side]).map((side) => ({ rail, side }))
	);
	const line = ({ rail, side }: (typeof sides)[number], off: number) => {
		const { system } = ways.tracks.find((t) => t.name === rail.track)!;
		return b.edge(rail, side, EDGE[system] + off, 1.62);
	};
	for (const s of sides) row(b, tubes, line(s, FIRST), true);
	for (const s of sides)
		for (let off = FIRST + NEXT; off < 14 && row(b, tubes, line(s, off), false); off += NEXT);
	if (rows) inRows(b, tubes, rows);
	alongWays(b, tubes, !!rows);
	if (!rows) fill(b, tubes);
	const lamps = tubes.map(
		({ a, b: e, y, long, flush }): Lamp => ({
			at: [(a[0] + e[0]) / 2, y - 0.14, (a[1] + e[1]) / 2],
			// Alone over a way a tube has to do more than in a row over a platform.
			power: flush ? 430 : long > SHORT ? 270 : 760,
			colour,
			group: 'candles'
		})
	);
	for (const w of wells.up) {
		for (const { on, ...tube } of overStairs(wellFrame(w, turn, floor.y), w, !!rows)) {
			const { a, b: e, y, climb = 0 } = tube;
			lamps.push({
				...{ at: [(a[0] + e[0]) / 2, y + climb / 2 - 0.14, (a[1] + e[1]) / 2] },
				...{ power: on === 'roof' ? 480 : 240, colour, group: 'candles' }
			});
			tubes.push(tube);
		}
	}
	return { lamps, tubes };
}

/** The white rim around a lamp that lies in the ceiling, and the shallow box behind it. */
const frame = (long: number) =>
	joined([
		...[-1, 1].map((s) => block([s * 0.068, -0.006, 0], [0.026, 0.03, long + 0.06])),
		...[-1, 1].map((s) => block([0, -0.006, s * (long / 2 + 0.015)], [0.16, 0.03, 0.03]))
	]);

export function tubesOf(tubes: readonly Tube[], pick: 'shade' | 'tube') {
	return joined(
		tubes.map(({ a, b, y, long, climb = 0, flush }) => {
			const turn = Math.atan2(b[0] - a[0], b[1] - a[1]);
			const g = flush
				? pick === 'shade'
					? frame(long)
					: block([0, 0, 0], [0.1, 0.012, long])
				: pick === 'shade'
					? block([0, 0.03, 0], [0.24, 0.07, long + 0.08])
					: block([0, 0, 0], [0.13, 0.03, long]);
			return g
				.rotateX(-Math.asin(climb / long))
				.rotateY(turn)
				.translate((a[0] + b[0]) / 2, y + climb / 2, (a[1] + b[1]) / 2);
		})
	);
}
