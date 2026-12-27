// What a gateway is built of: floor, walls and ceiling from one mouth to the other, and the frame
// of stone or plaster round both. It lies in the same pile as the walls of the houses, so all
// gateways of the city together cost no draw call.
import type { Pt } from '../../../city/geo';
import type { HeightAt } from '../../../city/height';
import type { House } from '../../facades/houses';
import { trimOf } from '../../facades/paint';
import type { Skin, Soup } from '../../facades/soup';
import { chance, type WayIn } from '../plan';
import { Axes, flat, type Rgb, skin } from './frame';
import { ceilingLine, jambOf, rimOf } from './opening';

type Find = (i: number) => House | undefined;
const GRANITE: Rgb[] = [
	[158, 152, 140],
	[142, 138, 130],
	[170, 160, 142]
];

/** The colours of a whitewash that nobody has renewed for a while. */
const WASH: Rgb[] = [
	[222, 217, 205],
	[228, 225, 217],
	[214, 205, 182],
	[208, 209, 203],
	[224, 212, 190]
];
export const washOf = (way: WayIn): Rgb => WASH[Math.floor(chance(way, 11) * WASH.length)]!;

/** The inner line of an opening, from its left foot over the ceiling to its right foot, over the
 * floor at that end; `by` metres nearer to the middle than the wall, or farther out if below 0. */
function outline(axes: Axes, end: 0 | 1, by: number): Pt[] {
	const { way } = axes;
	const floor = end ? way.far : way.low;
	const line = ceilingLine(way).map(([s, y]): Pt => [s, y - floor]);
	const half = way.wide / 2;
	const [k, spring] = [(half - by) / half, line[0]![1]];
	// An arch keeps its centre: it shrinks towards it, a flat ceiling comes down.
	const top = line.map(
		([s, y]): Pt =>
			way.kind === 'vault' ? [s * k, spring + (y - spring) * k - by * 0.3] : [s * k, y - by]
	);
	return [[-half + by, 0], ...top, [half - by, 0]];
}

/** Metres the floor lies over the ground, and what it climbs on the last two metres: the yard's own
 * floor reaches into the mouth in squares of half a metre and has to end under it. */
const [BED, CLIMB] = [0.02, 0.025] as const;
/** The stones across the mouths: how far they reach in and out of the wall's face, and their height
 * over the floor. The yard's covers all that its floor leaves open before the wall. */
const SILL = { street: [0.1, 0.16], yard: [0.12, 0.36], high: 0.012 } as const;

/** A plain picture on a piece so wide and so high. */
const sheet = (wide: number, high: number): Pt[] => [
	[0, 0],
	[wide, 0],
	[wide, high],
	[0, high]
];

/** How far the ground stands over the way's own even slope; the floor must not lie under it. */
function bedAt(axes: Axes, height: HeightAt | undefined, t: number, s: number): number {
	const [x, y, z] = axes.at(t, s, 0);
	const climb = Math.min(Math.max(1 - (axes.end(1, s) - t) / 2, 0), 1) * CLIMB;
	return Math.max(height ? height(x, z) - y : 0, 0) + BED + climb;
}

const landOf = (way: WayIn, h: House | undefined) => h?.land?.under?.(way) ?? h?.land?.height;

/** How high the floor lies over the way's even slope, so many metres in and to the right. */
export function floorOf(axes: Axes, houses: Find): (t: number, s: number) => number {
	const height = landOf(axes.way, houses(axes.way.outer.house));
	return (t, s) => bedAt(axes, height, t, s);
}

/** The floor, bent as the ground under it is, and a stone across each mouth, where it ends in one
 * straight line before the pavement and before the yard. */
function paved(soup: Soup, axes: Axes, height: HeightAt | undefined, floor: Skin): void {
	const { way } = axes;
	const half = way.wide / 2;
	const n = Math.max(Math.ceil(way.length * 2), 1);
	const spot = (i: number, s: number) => {
		const [a, b] = [axes.end(0, s), axes.end(1, s)];
		const t = a + ((b - a) * i) / n;
		return [t, s, bedAt(axes, height, t, s)] as const;
	};
	/** What the ground between two edges stands over the board that lies on them. */
	const hump = Array.from({ length: n + 1 }, (_, i) => {
		const [l, r] = [spot(i, -half)[2], spot(i, half)[2]];
		const over = [-0.5, 0, 0.5].map((k) => spot(i, half * k)[2] - l - ((r - l) * (k + 1)) / 2);
		return Math.max(...over, 0);
	});
	const rims = [-half, half].map((s) =>
		hump.map((more, i) => {
			const [t, , y] = spot(i, s);
			return [t, s, y + more] as const;
		})
	);
	/** Whether one board from i to j lies as the ground wants it all the way. */
	const straight = (i: number, j: number) =>
		rims.every((rim) => {
			const [a, b] = [rim[i]![2], rim[j]![2]];
			for (let k = i + 1; k < j; k++)
				if (Math.abs(a + ((b - a) * (k - i)) / (j - i) - rim[k]![2]) > 0.004) return false;
			return true;
		});
	for (let i = 0, j = 1; i < n; i = j) {
		for (j = i + 1; j < n && straight(i, j + 1); ) j++;
		const board = [rims[0]![i]!, rims[0]![j]!, rims[1]![j]!, rims[1]![i]!];
		const uv = board.map(([t, s]): Pt => [Math.max(t, 0), s + 10]);
		flat(soup, axes, board, [0, 0, 1], floor, uv);
	}
	for (const end of [0, 1] as const) {
		const [inside, before] = end ? SILL.yard : SILL.street;
		const out = end ? 1 : -1;
		const made = skin(way, 'passStone', GRANITE[Math.floor(chance(way, 14) * 3)]!);
		const at = (s: number, by: number, y?: number) => {
			const t = axes.end(end, s) + out * by;
			return [t, s, y ?? bedAt(axes, height, t, s) + SILL.high] as const;
		};
		// In the yard it runs on under the feet of the frame.
		const w = half + (end ? 0.2 : 0);
		const top = [at(-w, -inside), at(w, -inside), at(w, before), at(-w, before)];
		flat(soup, axes, top, [0, 0, 1], made, sheet(w * 2, inside + before));
		const face = [at(-w, before), at(w, before), at(w, before, -0.2), at(-w, before, -0.2)];
		flat(soup, axes, face, [out, 0, 0], made, sheet(w * 2, 0.2));
	}
}

function tunnel(soup: Soup, axes: Axes, height?: HeightAt): void {
	const { way } = axes;
	const half = way.wide / 2;
	const wash = washOf(way);
	const old = way.kind === 'vault' || (way.kind === 'flat' && chance(way, 12) < 0.6);
	const ends = (s: number): Pt => [axes.end(0, s), axes.end(1, s)];
	const floor = skin(way, 'passFloor', [120, 116, 108], {
		first: way.kind === 'drive' ? 2 : old || way.kind === 'grille' ? 0 : 1
	});
	const [l, r] = [ends(-half), ends(half)];
	paved(soup, axes, height, floor);
	const line = ceilingLine(way);
	const wall = skin(way, 'passSide', wash, { first: chance(way, 13) < 0.42 ? 1 : 0 });
	for (const [s, [t0, t1], y] of [
		[-half, l, line[0]![1]],
		[half, r, line.at(-1)![1]]
	] as const) {
		const spots = [
			[t0, s, -0.1],
			[t1, s, -0.1],
			[t1, s, y - way.far],
			[t0, s, y - way.low]
		] as const;
		const at = spots.map(([t, , v]): Pt => [Math.max(t, 0), v]);
		flat(soup, axes, spots, [0, -Math.sign(s), 0], wall, at);
	}
	const above = skin(way, 'passOver', wash, { first: way.kind === 'vault' ? 0 : 1 });
	for (let i = 1; i < line.length; i++) {
		const [[s0, y0], [s1, y1]] = [line[i - 1]!, line[i]!];
		const [a, b] = [ends(s0), ends(s1)];
		// Corners share a bent normal, so the vault looks round.
		const bend = (s: number) => (way.kind === 'vault' ? -(s / half) * 1.1 : 0);
		const spots = [
			[a[0], s0, y0 - way.low],
			[a[1], s0, y0 - way.far],
			[b[1], s1, y1 - way.far],
			[b[0], s1, y1 - way.low]
		] as const;
		const ids = spots.map(([t, s, y]) => {
			const n = axes.to(0, bend(s), -1);
			const long = Math.hypot(...n);
			const up = n.map((v) => v / long) as [number, number, number];
			return soup.corner(axes.at(t, s, y), up, Math.max(t, 0), s + 10, above);
		}) as [number, number, number, number];
		soup.triangle(ids[0], ids[1], ids[2]);
		soup.triangle(ids[0], ids[2], ids[3]);
	}
}

type Frame = { out: number; inset: number; rgb: Rgb; cut: boolean };
/** The frame that fits the house: dressed stone, painted plaster, or an edge of steel. */
function frameOf(h: House | undefined, way: WayIn, end: 0 | 1): Frame {
	const trim = h ? trimOf(h) : GRANITE[0]!;
	const stone = GRANITE[Math.floor(chance(way, 14) * 3)]!;
	const rich = h?.style === 'rich' || h?.style === 'plain' || h?.style === 'brick';
	if (rich && !end)
		return chance(way, 15) < 0.55
			? { out: 0.075, inset: 0.06, rgb: stone, cut: true }
			: { out: 0.06, inset: 0.05, rgb: trim, cut: false };
	if (rich) return { out: 0.03, inset: 0.04, rgb: trim, cut: false };
	if (h?.style === 'stone' || h?.style === 'glass')
		return { out: 0.03, inset: 0.04, rgb: [74, 76, 78], cut: false };
	return { out: 0.035, inset: 0.05, rgb: end ? trim : stone, cut: false };
}

/** The frame round one mouth: its face, both its edges and the jambs that go half a metre in. */
function portal(soup: Soup, axes: Axes, h: House | undefined, end: 0 | 1): void {
	const { way } = axes;
	const f = { ...frameOf(h, way, end), wide: rimOf(h?.style, way, end) };
	const deep = jambOf(way);
	const [inner, outer] = [outline(axes, end, f.inset), outline(axes, end, -f.wide)];
	const out = end ? 1 : -1;
	const wall = skin(way, 'passStone', f.rgb, { first: f.cut ? 1 : 0 });
	const jamb = skin(way, 'passStone', f.rgb, {
		at: [end ? way.length - 0.12 : 0.12, 0, 1.6],
		first: f.cut ? 1 : 0
	});
	const spot = ([s, y]: Pt, o: number) => {
		const t = axes.end(end, s);
		// The floor slopes on inside; the frame counts from the mouth.
		return [t + out * o, s, y - (o < 0 ? 0.02 : 0)] as const;
	};
	let along = 0;
	for (let i = 1; i < inner.length; i++) {
		const [a, b, c, d] = [inner[i - 1]!, inner[i]!, outer[i]!, outer[i - 1]!];
		const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
		// Joints run straight across each stone: at a square corner the outer edge is the longer one.
		const square = way.kind !== 'vault' && long > 1e-3;
		const past = (p: Pt, from: Pt) =>
			square ? ((p[0] - from[0]) * (b[0] - a[0]) + (p[1] - from[1]) * (b[1] - a[1])) / long : 0;
		// Down into the ground at both feet, for no pavement is quite flat.
		const low = (p: Pt): Pt => (p[1] === 0 ? [p[0], -0.25] : p);
		const [p, q, r, u] = [low(a), low(b), low(c), low(d)];
		const turn: readonly [number, number] = [b[1] - a[1], -(b[0] - a[0])];
		const strip = (
			spots: (readonly [number, number, number])[],
			n: readonly [number, number, number],
			from: number,
			to: number,
			made = wall,
			[before, after]: Pt = [0, 0]
		) =>
			flat(soup, axes, spots, n, made, [
				[along, from],
				[along + long, from],
				[along + long + after, to],
				[along + before, to]
			]);
		const ends: Pt = [past(d, a), past(c, b)];
		const front = [p, q, r, u].map((it) => spot(it, f.out));
		strip(front, [out, 0, 0], 0, f.wide, wall, ends);
		// The edge towards the house, and the one that looks into the opening.
		const away: readonly [number, number, number] = [0, -turn[0], -turn[1]];
		strip([spot(u, 0), spot(r, 0), spot(r, f.out), spot(u, f.out)], away, 0, f.out);
		const inward: readonly [number, number, number] = [0, turn[0], turn[1]];
		strip([spot(p, -deep), spot(q, -deep), spot(q, f.out), spot(p, f.out)], inward, 0, deep, jamb);
		// Its back, a step in the wall that the wings of the gate fold behind.
		const back = [a, b].map(([s, y]): Pt => {
			const k = 1 + (f.inset + 0.02) / (way.wide / 2);
			return i === 1 || i === inner.length - 1 ? [s * k, y] : [s * k, y + f.inset + 0.02];
		});
		strip(
			[spot(a, -deep), spot(b, -deep), spot(back[1]!, -deep), spot(back[0]!, -deep)],
			[-out, 0, 0],
			0,
			f.inset,
			jamb
		);
		along += long;
	}
}

/** One whole gateway, without what one could carry away. */
export function shell(soup: Soup, way: WayIn, houses: Find): void {
	const axes = new Axes(way, houses);
	const h = houses(way.outer.house);
	tunnel(soup, axes, landOf(way, h));
	portal(soup, axes, h, 0);
	portal(soup, axes, houses(way.inner.house), 1);
}
