// Who is seen in a yard and stays there for a while: two neighbours at the back door, children on a
// round chase with somebody who minds them, a craftsman before his workshop, whoever stands on a
// balcony. Most yards hold two or three of them over a whole day, and at three at night nobody.
import type { Pt } from '../../../city/geo';
import type { HeightAt } from '../../../city/height';
import { balconiesOf } from '../../facades/balcony';
import { outward } from '../../facades/bodies';
import { type House, pick } from '../../facades/houses';
import { frontsOf } from '../../facades/layout';
import { type Person, someone } from '../../people/crowd';
import type { Ways } from '../../people/loops';
import { chance as chanceOf, type WayIn, type Yard } from '../plan';
import type { Clear } from './clear';
import { before, type Door } from './doors';

type Ground = { clear: Clear; height: HeightAt };
/** The share of yards that have each of them, and how much room children need. */
const SHARE = { talk: 0.24, work: 0.13, play: 0.3 } as const;
const PLAY = { room: 5.2, area: 260 } as const;
/** From 0 to 1: how early in the day's crowd each of the yard's people comes out. */
const rankOf = (door: Door, n: number) => 0.12 + 0.86 * chanceOf(door.way, n);
const facing = (a: Pt, b: Pt) => Math.atan2(b[0] - a[0], a[1] - b[1]);
const seedOf = (door: Door, n: number) => 70_000_000 + door.way.id * 64 + n;

/** The first of some places along the door's wall and out from it with room for a few people. */
function spotBy(door: Door, clear: Clear, n: number, room: number): Pt | null {
	const [ox, oz] = door.out;
	const turn = chanceOf(door.way, n) < 0.5 ? 1 : -1;
	for (const along of [2.4, -2.4, 3.6, -3.6, 5, -5])
		for (const far of [1.4, 2.2]) {
			const [x, z] = before(door, far);
			const p: Pt = [x - oz * along * turn, z + ox * along * turn];
			if (clear(...p, room)) return p;
		}
	return null;
}

/** Two who met at the bins, one of them with the rubbish still in hand. */
function neighbours(door: Door, { clear }: Ground): Person[] {
	const at = spotBy(door, clear, 61, 0.9);
	if (!at) return [];
	const a = chanceOf(door.way, 62) * Math.PI;
	const [dx, dz] = [Math.sin(a) * 0.52, -Math.cos(a) * 0.52];
	const two: Pt[] = [
		[at[0] - dx, at[1] - dz],
		[at[0] + dx, at[1] + dz]
	];
	const rank = rankOf(door, 63);
	return two.map((p, i) =>
		someone(seedOf(door, i), {
			...{ x: p[0], z: p[1], heading: facing(p, two[1 - i]!), place: 'home', rank },
			...(i ? { doing: 'talk' } : { doing: 'stand', arms: 'carry' })
		})
	);
}

/** Before his door in the sun for a moment, looking at what stands in the yard. */
function craftsman(door: Door, { clear }: Ground): Person[] {
	const at = spotBy(door, clear, 64, 0.6);
	if (!at) return [];
	const heading = facing(at, door.way.to);
	const arms = chanceOf(door.way, 65) < 0.5 ? 'hip' : 'folded';
	const rank = rankOf(door, 66) * 0.7;
	return [someone(seedOf(door, 8), { x: at[0], z: at[1], heading, arms, place: 'work', rank })];
}

const radiusOf = (yard: Yard) => Math.min(yard.room - 2.6, 3.2);
/** Whether children play in the yard behind this way. */
export function playsIn(yard: Yard, way: WayIn): boolean {
	const lot = chanceOf(way, 60) - SHARE.talk - SHARE.work;
	return lot >= 0 && lot < SHARE.play && yard.room >= PLAY.room && yard.area >= PLAY.area;
}
/** The round they run about the yard's middle, never quite a circle. */
export function roundOf(yard: Yard, way: WayIn): Pt[] {
	const r = radiusOf(yard);
	const n = Math.round((r * Math.PI * 2) / 0.6);
	return Array.from({ length: n }, (_, i): Pt => {
		const a = (i / n) * Math.PI * 2;
		const wide = r * (1 + 0.16 * Math.sin(a * 2 + way.seed * 9) + 0.08 * Math.sin(a * 3));
		return [yard.at[0] + Math.sin(a) * wide, yard.at[1] - Math.cos(a) * wide];
	});
}

/** Two or three children after each other round the middle, and somebody who minds them. */
function children(door: Door, { clear, height }: Ground, ways: Ways): Person[] {
	const { yard, way } = door;
	if (!playsIn(yard, way)) return [];
	const [round, r] = [roundOf(yard, way), radiusOf(yard)];
	const n = round.length;
	if (round.some((p) => !clear(...p, 0.35))) return [];
	const step = round.reduce((sum, p, i) => {
		const q = round[(i + 1) % n]!;
		return sum + Math.hypot(q[0] - p[0], q[1] - p[1]) / n;
	}, 0);
	const loop = {
		...{ start: ways.at.length / 4, count: n, step, pace: 1.62, place: 'yard' as const },
		...{ name: 'yard', gates: [] },
		...{ minX: yard.at[0] - r * 1.3, maxX: yard.at[0] + r * 1.3 },
		...{ minZ: yard.at[1] - r * 1.3, maxZ: yard.at[1] + r * 1.3 }
	};
	round.forEach((p, i) => {
		const [a, b] = [round[(i + n - 1) % n]!, round[(i + 1) % n]!];
		ways.at.push(p[0], height(...p), p[1], facing(a, b));
	});
	ways.loops.push(loop);
	const rank = rankOf(door, 67);
	const many = chanceOf(way, 68) < 0.4 ? 3 : 2;
	const kids = Array.from({ length: many }, (_, i) =>
		someone(seedOf(door, 16 + i), {
			...{ kind: 'child', loop, start: i * (1.7 + chanceOf(way, 69)), place: 'play', rank },
			side: (chanceOf(way, 70 + i) - 0.5) * 0.4
		})
	);
	const by = spotBy(door, clear, 74, 0.5);
	if (!by || Math.hypot(by[0] - yard.at[0], by[1] - yard.at[1]) < r * 1.3 + 0.5) return kids;
	const heading = facing(by, yard.at);
	const minds = { x: by[0], z: by[1], heading, place: 'play', rank } as const;
	return [...kids, someone(seedOf(door, 24), { ...minds, arms: rank < 0.5 ? 'phone' : 'folded' })];
}

/** The share of houses with balconies, as facades/balcony.ts has it. */
const OPEN: Partial<Record<House['style'], number>> = { rebuilt: 0.16, plain: 0.05 };
/** Somebody on every eighth balcony over the day: with a phone, or with nothing to do. */
export function onBalconies(houses: readonly House[], height: HeightAt): Person[] {
	return houses.flatMap((h) => {
		// The share of houses that have any is asked first: fronts take their time.
		if (pick(h.seed, 95) > (OPEN[h.style] ?? 0) || pick(h.seed, 206) > 0.5) return [];
		if (!h.rings.some((r) => r.some((s) => s.facing === 'yard'))) return [];
		return frontsOf(h).flatMap((f, n) => {
			if (f.facing !== 'yard') return [];
			const s = f.stretches[0]!;
			const [ox, , oz] = outward(s);
			return balconiesOf(h, f).flatMap((b, i): Person[] => {
				const seed = 90_000_000 + h.i * 64 + n * 16 + i;
				const lot = pick(h.seed, 200 + n * 16 + i);
				if (lot > 0.26) return [];
				const k = (b.u[0] + (b.u[1] - b.u[0]) * (0.3 + (lot / 0.26) * 0.4)) / s.length;
				const x = s.ax + (s.bx - s.ax) * k + ox * b.out * 0.52;
				const z = s.az + (s.bz - s.az) * k + oz * b.out * 0.52;
				const y = h.base + h.bottom + b.y - height(x, z);
				const heading = Math.atan2(ox, -oz) + (pick(h.seed, 201 + i) - 0.5) * 1.1;
				const arms = ['phone', 'folded', ''][i % 3]!;
				const rank = 0.08 + 0.9 * pick(h.seed, 230 + n * 16 + i);
				return [someone(seed, { x, z, y, heading, arms, place: 'home', rank })];
			});
		});
	});
}

/** Everybody who stays for a while in the yard behind this door. */
export function staying(door: Door, ground: Ground, ways: Ways): Person[] {
	const lot = chanceOf(door.way, 60);
	if (door.yard.area < 60) return [];
	if (lot < SHARE.talk) return neighbours(door, ground);
	if (lot < SHARE.talk + SHARE.work) return craftsman(door, ground);
	return children(door, ground, ways);
}
