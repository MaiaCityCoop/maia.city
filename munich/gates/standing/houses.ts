// Does every house stand on the ground, alone in its place, with walls that close?
import { area, combine } from '../../bake/clip';
import type { Stretch } from '../../engine/facades/houses';
import type { Fault } from './faults';
import { type Drawn, drawn, holds, houseGrid, mappedGrid } from './plan';
import { baked, land } from './town';

/** Walls reach this far below a house's lowest corner (engine/facades/bodies.ts). */
const FOOT = 1.5;
/** A hand: closer than this two outlines of the map may cross. */
const HAND = 0.1;

const along = (s: Stretch, t: number, out = 0): [number, number] => [
	s.ax + (s.bx - s.ax) * t + ((s.bz - s.az) / s.length) * out,
	s.az + (s.bz - s.az) * t - ((s.bx - s.ax) / s.length) * out
];

/** Metres of air under a wall, and metres of a wall in the ground, for every house from the ground up. */
export function feet(): { floating: Fault[]; sunk: Fault[] } {
	const [floating, sunk]: [Fault[], Fault[]] = [[], []];
	const height = land();
	for (const h of drawn()) {
		if (h.bottom >= 0.5) continue;
		const [low, high] = [
			{ g: Infinity, x: 0, z: 0 },
			{ g: -Infinity, x: 0, z: 0 }
		];
		for (const s of h.rings.flat()) {
			const n = Math.ceil(s.length / 2);
			for (let k = 0; k <= n; k++) {
				const [x, z] = along(s, k / n);
				const g = height(x, z) - h.base;
				if (g < low.g) Object.assign(low, { g, x, z });
				if (g > high.g) Object.assign(high, { g, x, z });
			}
		}
		const what = `house ${h.i}, ${h.eaves.toFixed(1)} m to the eaves`;
		if (-low.g > FOOT) floating.push({ x: low.x, z: low.z, much: -low.g - FOOT, what });
		// More than a storey in the slope, and more than half of the whole wall.
		if (high.g > 3 && high.g > h.eaves / 2) sunk.push({ x: high.x, z: high.z, much: high.g, what });
	}
	return { floating, sunk };
}

/** Parts that begin above the ground and that nothing carries. */
export function hanging(): Fault[] {
	const out: Fault[] = [];
	for (const h of drawn()) {
		if (h.bottom < 0.5) continue;
		const foot = h.base + h.bottom;
		const carries = (o: Drawn) =>
			o !== h && o.base + o.top > foot - 0.7 && o.base + o.bottom < foot + 0.3;
		const [x0, z0, x1, z1] = h.box;
		const far = Math.max(24, Math.hypot(x1 - x0, z1 - z0) / 2);
		const near = [...houseGrid().near((x0 + x1) / 2, (z0 + z1) / 2, far)].filter(carries);
		const step = Math.max(Math.min(x1 - x0, z1 - z0) / 8, 0.25);
		// A post is thinner than the steps below: it carries if its middle is under the part.
		const middle = ({ box: [a, b, c, d] }: Drawn) => [(a + c) / 2, (b + d) / 2] as const;
		let held = near.some((o) => holds(h, ...middle(o)));
		held ||= h.rings[0]!.some((s) => near.some((o) => holds(o, ...along(s, 0.5, 0.35))));
		for (let x = x0 + step / 2; x < x1 && !held; x += step)
			for (let z = z0 + step / 2; z < z1 && !held; z += step)
				held = holds(h, x, z) && near.some((o) => holds(o, x, z));
		if (!held)
			out.push({
				x: h.box[0],
				z: h.box[1],
				much: h.bottom,
				what: `house ${h.i} to ${h.eaves.toFixed(1)}`
			});
	}
	return out;
}

/** Square metres and middle width of what two houses share on the plan. */
function shared(a: Drawn, b: Drawn): { size: number; wide: number; x: number; z: number } | null {
	const got = combine('and', a.paths, b.paths);
	if (!got.length) return null;
	let round = 0;
	for (const ring of got)
		ring.forEach((p, i) => {
			const q = ring[(i + 1) % ring.length]!;
			round += Math.hypot(p.X - q.X, p.Y - q.Y) / 1000;
		});
	const size = Math.abs(got.reduce((sum, ring) => sum + area(ring), 0));
	return { size, wide: (2 * size) / round, x: got[0]![0]!.X / 1000, z: got[0]![0]!.Y / 1000 };
}

const sizeOf = (h: Drawn) => Math.abs(h.paths.reduce((sum, ring) => sum + area(ring), 0));
/** A tower that rises out of the middle of its podium stands as it should. */
function rises(a: Drawn, b: Drawn, both: number): boolean {
	const [low, high] = a.base + a.eaves < b.base + b.eaves ? [a, b] : [b, a];
	return both > sizeOf(high) * 0.93 && high.base + high.eaves > low.base + low.eaves + 0.5;
}

/** Houses that stand in each other: strangers, and parts of one building in the same air. */
export function crossing(): { strangers: Fault[]; parts: Fault[] } {
	const [strangers, parts]: [Fault[], Fault[]] = [[], []];
	const asked = new Set<number>();
	const apart = (a: Drawn['box'], b: Drawn['box']) =>
		a[0] > b[2] - HAND || b[0] > a[2] - HAND || a[1] > b[3] - HAND || b[1] > a[3] - HAND;
	for (const cell of houseGrid().lists())
		for (const [n, a] of cell.entries())
			for (const b of cell.slice(n + 1)) {
				if (apart(a.box, b.box)) continue;
				const key = Math.min(a.i, b.i) * 65536 + Math.max(a.i, b.i);
				if (asked.has(key)) continue;
				asked.add(key);
				const low = Math.max(a.base + a.bottom, b.base + b.bottom);
				if (Math.min(a.base + a.eaves, b.base + b.eaves) - low < 0.5) continue;
				const both = shared(a, b);
				if (!both || both.wide < HAND || both.size < 0.5 || rises(a, b, both.size)) continue;
				const what = `m2 of houses ${a.i} and ${b.i}, ${both.wide.toFixed(1)} m wide`;
				const fault = { x: both.x, z: both.z, much: both.size, what };
				// All parts of one building draw the same dice.
				(a.seed === b.seed ? parts : strangers).push(fault);
			}
	return { strangers, parts };
}

/** Metres of a wall that is left out because a neighbour hides it, and that no neighbour hides. */
function bare(h: Drawn, x: number, z: number, upTo: number): number {
	// A model stands where the map's own body stood, so it hides the same wall.
	const spans = [...mappedGrid().at(x, z)]
		.filter((o) => o !== h && holds(o, x, z))
		.map((o) => [o.base + o.bottom - (o.bottom ? 0 : FOOT) - h.base, o.base + o.eaves - h.base])
		.sort((a, b) => a[0]! - b[0]!) as [number, number][];
	let y = Math.max(land()(x, z) - h.base, h.bottom);
	let open = 0;
	for (const [from, to] of spans) {
		if (from > y) open += Math.max(Math.min(from, upTo) - y, 0);
		y = Math.max(y, to);
	}
	return open + Math.max(upTo - y, 0);
}

/** Holes in walls: places where one looks into a house from outside. */
export function openWalls(): Fault[] {
	const out: Fault[] = [];
	for (const h of drawn())
		for (const s of h.rings.flat()) {
			if (s.cover <= 1) continue;
			const upTo = s.cover > h.eaves - 0.05 ? h.eaves : s.cover - 0.6;
			const n = Math.max(Math.round(s.length / 0.5), 1);
			let [size, high] = [0, 0];
			for (let k = 0; k < n; k++) {
				const open = bare(h, ...along(s, (k + 0.5) / n, 0.35), upTo);
				if (open < 0.5) continue;
				size += (open * s.length) / n;
				high = Math.max(high, open);
			}
			const [x, z] = along(s, 0.5);
			if (size > 0.5)
				out.push({ x, z, much: size, what: `m2 of house ${h.i}, ${high.toFixed(1)} m high` });
		}
	return out;
}

/** Named buildings of the map with next to no house where they should stand. */
export function missing(): Fault[] {
	const { places } = baked().buildings.meta as { places: { name: string; x: number; z: number }[] };
	return places.flatMap(({ name, x, z }) => {
		let [built, all] = [0, 0];
		for (let r = 2; r < 26; r += 4)
			for (let k = 0; k < r * 2; k++) {
				const [px, pz] = [x + r * Math.cos((k * Math.PI) / r), z + r * Math.sin((k * Math.PI) / r)];
				all += 1;
				if ([...mappedGrid().at(px, pz)].some((h) => holds(h, px, pz))) built += 1;
			}
		return built < all * 0.12
			? [{ x, z, much: (1 - built / all) * 100, what: `% empty at ${name}` }]
			: [];
	});
}
