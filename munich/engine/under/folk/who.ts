// Who is in the stations: people waiting along the platforms' edges and on the benches, and people
// walking through the floors above them. Everybody has a number, so the same ones are always there.
import { within } from '../../../city/outlines';
import type { Pt } from '../../../city/geo';
import { type Person, someone } from '../../people/crowd';
import type { Loop, Ways as Lanes } from '../../people/loops';
import { chance } from '../../people/random';
import type { Ways } from '../data';
import { spot } from '../line';
import { EDGE } from '../places';
import type { Area, Floor } from '../plan';
import { places } from '../stations/furniture';
import { frameOf } from '../stations/plain';

/** Metres of platform per person when it is fullest, and the rows they stand in from the edge. */
const EVERY = 1.5;
const [NEAREST, DEEP] = [0.95, 2.9];
/** Metres between two people who do not know each other. */
const APART = 0.85;
/** Metres between two samples of a lane, and of a floor's way per person on it. */
const [STEP, WALKER] = [0.8, 7];

export const on = (areas: readonly Area[], p: Pt): boolean =>
	areas.some((a) => within(a.ring, p[0], p[1]) && !a.holes.some((h) => within(h, p[0], p[1])));
/** Room for shoulders all round. */
const free = (areas: readonly Area[], [x, z]: Pt, wide: number): boolean =>
	[0, 1, 2, 3, 4, 5].every((i) => {
		const a = (i * Math.PI) / 3;
		return on(areas, [x + Math.cos(a) * wide, z + Math.sin(a) * wide]);
	});
/** 0 looks north, and it turns with the clock. */
const looking = (dx: number, dz: number) => Math.atan2(dx, -dz);

type Put = (p: Partial<Person> & { x: number; z: number }) => void;

/** Along both sides of every track: most look at the rails, some at their hand, some talk. */
function atEdges(floor: Floor, ways: Ways, areas: readonly Area[], put: Put, seed: number): void {
	const at = spot();
	const taken: Pt[] = [];
	const rails = floor.halls.flatMap((k) => ways.halls.find((h) => h.place === k)!.rails);
	const lines = rails.map((rail) => ways.tracks.find((t) => t.name === rail.track)!);
	const clear = (p: Pt) =>
		free(areas, p, 0.45) &&
		!taken.some((t) => Math.hypot(t[0] - p[0], t[1] - p[1]) < APART) &&
		lines.every((t) => t.line.nearest(p[0], p[1]).off > EDGE[t.system] + NEAREST - 0.15);
	rails.forEach((rail, r) => {
		const { line, system } = lines[r]!;
		for (const side of [-1, 1] as const) {
			if (!(side < 0 ? rail.left : rail.right)) continue;
			for (let i = 0; i < (rail.to - rail.from - 4) / EVERY; i++) {
				const s = seed + r * 5003 + side * 977 + i * 13;
				line.read(rail.from + 2 + (i + chance(s, 1)) * EVERY, at);
				// To the right of a train that goes this way.
				const [ox, oz] = [-at.dz * side, at.dx * side];
				const off = EDGE[system] + NEAREST + chance(s, 2) ** 1.6 * DEEP;
				const p: Pt = [at.x + ox * off, at.z + oz * off];
				if (!clear(p)) continue;
				taken.push(p);
				const own = looking(-ox, -oz) + (chance(s, 3) - 0.5) * 1.5;
				const pair = chance(s, 4) < 0.24;
				const arms = ['phone', 'phone', 'pockets', '', '', 'folded', '', 'phone'];
				put({
					...{ x: p[0], z: p[1], heading: own, seed: s, doing: pair ? 'talk' : 'stand' },
					arms: pair ? '' : arms[Math.floor(chance(s, 5) * arms.length)]!
				});
				if (!pair) continue;
				const q: Pt = [p[0] + Math.sin(own) * 0.95, p[1] - Math.cos(own) * 0.95];
				if (!clear(q)) continue;
				taken.push(q);
				put({ x: q[0], z: q[1], heading: own + Math.PI + 0.2, seed: s + 5, doing: 'talk' });
			}
		}
	});
}

/** Two on every bench at most, each at their own end of it. */
function onBenches(floor: Floor, ways: Ways, put: Put, seed: number): void {
	const b = frameOf(floor, ways);
	places(b, ways).forEach(({ at, facing }, i) => {
		for (const e of [-0.62, 0.05, 0.66]) {
			const s = seed + i * 31 + Math.round(e * 10);
			if (chance(s, 1) > 0.5) continue;
			const along: Pt = [at[0] + facing[1] * e, at[1] - facing[0] * e];
			const [p, q] = [
				b.turn.back(along),
				b.turn.back([along[0] + facing[0], along[1] + facing[1]])
			];
			const heading = looking(q[0] - p[0], q[1] - p[1]);
			const arms = chance(s, 2) < 0.4 ? 'phone' : '';
			const doing = chance(s, 3) < 0.3 ? 'rest' : 'sit';
			put({ x: p[0], z: p[1], heading, seed: s, doing, arms, seated: true });
		}
	});
}

/** The longest piece of a mapped way that keeps to the floor, a sample every step. */
function clearRun(path: readonly Pt[], areas: readonly Area[]): Pt[] {
	const all: Pt[] = [];
	for (let i = 1; i < path.length; i++) {
		const [a, b] = [path[i - 1]!, path[i]!];
		const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / STEP));
		for (let k = i > 1 ? 1 : 0; k <= n; k++)
			all.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
	}
	let [best, run]: [Pt[], Pt[]] = [[], []];
	for (const p of [...all, null]) {
		if (p && free(areas, p, 1.15)) run.push(p);
		else {
			if (run.length > best.length) best = run;
			run = [];
		}
	}
	return best;
}

/** Out on one side of a way and back on the other, as a closed lane. */
function lane(run: readonly Pt[], y: number, lanes: Lanes, n: number): Loop {
	const round: Pt[] = [];
	const beside = (i: number, side: number): Pt => {
		const [a, b] = [run[Math.max(i - 1, 0)]!, run[Math.min(i + 1, run.length - 1)]!];
		const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
		const [ux, uz] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
		return [run[i]![0] - uz * side, run[i]![1] + ux * side];
	};
	for (let i = 0; i < run.length; i++) round.push(beside(i, 0.62));
	for (let i = run.length - 1; i >= 0; i--) round.push(beside(i, -0.62));
	const start = lanes.at.length / 4;
	round.forEach((p, i) => {
		const q = round[(i + 1) % round.length]!;
		lanes.at.push(p[0], y, p[1], looking(q[0] - p[0], q[1] - p[1]));
	});
	const [xs, zs] = [round.map((p) => p[0]), round.map((p) => p[1])];
	return {
		...{ start, count: round.length, step: STEP, pace: 1.15 + 0.4 * chance(n, 1) },
		...{ place: 'walk', name: `under${n}`, gates: [] },
		...{ minX: Math.min(...xs), minZ: Math.min(...zs) },
		...{ maxX: Math.max(...xs), maxZ: Math.max(...zs) }
	};
}

function walking(floor: Floor, areas: readonly Area[], lanes: Lanes, seed: number): Person[] {
	const out: Person[] = [];
	floor.paths.forEach((path, n) => {
		const run = clearRun(path, areas);
		if (run.length < 9) return;
		const loop = lane(run, floor.y, lanes, seed + n);
		lanes.loops.push(loop);
		const long = loop.count * STEP;
		for (let i = 0; i < Math.floor(long / WALKER); i++) {
			const s = seed + n * 509 + i * 7;
			out.push(
				someone(s, {
					...{ loop, start: (i + 0.8 * chance(s, 1)) * WALKER, side: (chance(s, 2) - 0.5) * 0.5 },
					...{ x: run[0]![0], z: run[0]![1], place: 'walk', rank: chance(s, 3) }
				})
			);
		}
	});
	return out;
}

/** Everybody in some of the stations' floors, and the lanes they walk in. */
export function whoIsBelow(ways: Ways, floors = ways.floors): { people: Person[]; lanes: Lanes } {
	const people: Person[] = [];
	const lanes: Lanes = { at: [], loops: [] };
	floors.forEach((floor, f) => {
		const seed = 70_000 + f * 9001;
		const areas = floor.cells.flatMap((c) => c.floor);
		const put: Put = (p) =>
			people.push(
				someone(p.seed!, { y: floor.y, place: 'square', rank: chance(p.seed!, 9), arms: '', ...p })
			);
		if (floor.halls.length) {
			atEdges(floor, ways, areas, put, seed);
			onBenches(floor, ways, put, seed + 4001);
		} else people.push(...walking(floor, areas, lanes, seed));
	});
	return { people, lanes };
}
