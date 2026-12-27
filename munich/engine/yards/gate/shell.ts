// What a gateway is built of: floor, walls and ceiling from one mouth to the other, and the frame
// of stone or plaster round both. It lies in the same pile as the walls of the houses, so all
// gateways of the city together cost no draw call.
import type { Pt } from '../../../city/geo';
import type { House } from '../../facades/houses';
import { trimOf } from '../../facades/paint';
import type { Soup } from '../../facades/soup';
import { chance, type WayIn } from '../plan';
import { Axes, flat, type Rgb, skin } from './frame';
import { ceilingLine } from './opening';

type Find = (i: number) => House | undefined;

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

function tunnel(soup: Soup, axes: Axes): void {
	const { way } = axes;
	const half = way.wide / 2;
	const wash = washOf(way);
	const old = way.kind === 'vault' || (way.kind === 'flat' && chance(way, 12) < 0.6);
	const ends = (s: number): Pt => [axes.end(0, s), axes.end(1, s)];
	const floor = skin(way, 'passFloor', [120, 116, 108], {
		first: way.kind === 'drive' ? 2 : old || way.kind === 'grille' ? 0 : 1
	});
	const [l, r] = [ends(-half), ends(half)];
	// The floor reaches a hand's breadth out, over the edge of the pavement and of the yard.
	const over = 0.14;
	const board: [number, number, number][] = [
		[l[0] - over, -half, 0.012],
		[l[1] + over, -half, 0.012],
		[r[1] + over, half, 0.012],
		[r[0] - over, half, 0.012]
	];
	const uv = board.map(([t, s]): Pt => [Math.max(t, 0), s + 10]);
	flat(soup, axes, board, [0, 0, 1], floor, uv);
	const line = ceilingLine(way);
	const wall = skin(way, 'passSide', wash, { first: chance(way, 13) < 0.42 ? 1 : 0 });
	for (const [s, [t0, t1], y] of [
		[-half, l, line[0]![1]],
		[half, r, line.at(-1)![1]]
	] as const) {
		const spots = [
			[t0, s, 0],
			[t1, s, 0],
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

type Frame = { wide: number; out: number; inset: number; rgb: Rgb; cut: boolean };
const GRANITE: Rgb[] = [
	[158, 152, 140],
	[142, 138, 130],
	[170, 160, 142]
];
/** The frame that fits the house: dressed stone, painted plaster, or an edge of steel. */
function frameOf(h: House | undefined, way: WayIn, end: 0 | 1): Frame {
	const trim = h ? trimOf(h) : GRANITE[0]!;
	const stone = GRANITE[Math.floor(chance(way, 14) * 3)]!;
	const rich = h?.style === 'rich' || h?.style === 'plain' || h?.style === 'brick';
	if (rich && !end)
		return chance(way, 15) < 0.55
			? { wide: 0.3, out: 0.075, inset: 0.06, rgb: stone, cut: true }
			: { wide: 0.24, out: 0.06, inset: 0.05, rgb: trim, cut: false };
	if (rich) return { wide: 0.15, out: 0.03, inset: 0.04, rgb: trim, cut: false };
	if (h?.style === 'stone' || h?.style === 'glass')
		return { wide: 0.09, out: 0.03, inset: 0.04, rgb: [74, 76, 78], cut: false };
	return { wide: end ? 0.12 : 0.17, out: 0.035, inset: 0.05, rgb: end ? trim : stone, cut: false };
}

/** The frame round one mouth: its face, both its edges and the jambs that go half a metre in. */
function portal(soup: Soup, axes: Axes, h: House | undefined, end: 0 | 1): void {
	const { way } = axes;
	const f = frameOf(h, way, end);
	const deep = Math.min(0.46, way.length * 0.2);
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

		// Down into the ground at both feet, for no pavement is quite flat.
		const low = (p: Pt): Pt => (p[1] === 0 ? [p[0], -0.25] : p);
		const [p, q, r, u] = [low(a), low(b), low(c), low(d)];
		const turn: readonly [number, number] = [b[1] - a[1], -(b[0] - a[0])];
		const strip = (
			spots: (readonly [number, number, number])[],
			n: readonly [number, number, number],
			from: number,
			to: number,
			made = wall
		) =>
			flat(soup, axes, spots, n, made, [
				[along, from],
				[along + long, from],
				[along + long, to],
				[along, to]
			]);
		strip([spot(p, f.out), spot(q, f.out), spot(r, f.out), spot(u, f.out)], [out, 0, 0], 0, f.wide);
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
	tunnel(soup, axes);
	portal(soup, axes, houses(way.outer.house), 0);
	portal(soup, axes, houses(way.inner.house), 1);
}
