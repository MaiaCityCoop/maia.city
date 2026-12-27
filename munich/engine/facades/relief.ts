// What stands out of the walls by a hand's breadth: sills, hoods, bands and frames, pipes, railings
// and flower boxes. It lies exactly over what the shader draws there, and is only built for the
// houses around the eye, where one looks along a wall and sees its outline.
import { balconiesOf, HIGH, ironOf } from './balcony';
import { flowers } from './boxes';
import { buried } from './buried';
import { dice } from './dice';
import { downpipe, fittings, pipesOf } from './fittings';
import { taken } from './foot';
import { Axes, face } from './frame';
import { cases } from './hang';
import { pick, type House } from './houses';
import { type Front, frontsOf } from './layout';
import { type Profile, rail, slab } from './moulding';
import { byte, type Rgb, trimOf } from './paint';
import {
	columnAt,
	floorAt,
	grand,
	type Hole,
	holesOf,
	pillared,
	pillarsOf,
	shellOf,
	shutterOf
} from './rhythm';
import { bare, type Skin, type Soup, STUFF } from './soup';

/** Metres the eye may walk before this is built anew, and how far off it still shows. */
const MOVES = 15;
const SEEN = 74;
/** Beyond this the three centimetres of a window's frame are less than a pixel: the shader does it. */
const FLAT = 30;

// The front of each stands upright, so that a high sun lights it; only what hangs below is dark.
const SILL: Profile = [
	[0, 0],
	[0.02, 0.14],
	[0.09, 0.14],
	[0.12, 0]
];
/** A sheet of zinc, as on every sill since the war. */
const SHEET: Profile = [
	[0.02, 0],
	[0.0, 0.08],
	[0.035, 0.08],
	[0.07, 0]
];
const HOOD: Profile = [
	[-0.06, 0],
	[-0.04, 0.09],
	[0.03, 0.09],
	[0.045, 0.21],
	[0.11, 0.21],
	[0.16, 0]
];
const BAND: Profile = [
	[-0.03, 0],
	[-0.01, 0.06],
	[0.06, 0.06],
	[0.08, 0.14],
	[0.16, 0.14],
	[0.22, 0]
];
/** The deep band between two storeys of a rich house, stepped forward twice. */
const DEEP: Profile = [
	[-0.1, 0],
	[-0.08, 0.05],
	[0.02, 0.06],
	[0.04, 0.12],
	[0.1, 0.13],
	[0.12, 0.18],
	[0.17, 0.18],
	[0.19, 0]
];
const FINE: Profile = [
	[0, 0],
	[0.012, 0.065],
	[0.085, 0.065],
	[0.11, 0]
];

type Wall = { soup: Soup; axes: Axes; h: House; f: Front; house: number[]; stone: Skin };

/** How wide the frame around a window is, as in glsl/wall.ts. */
const framing = (h: House, chance: number) =>
	h.style === 'rich' ? 0.17 : h.style === 'plain' ? 0.12 : chance < 0.3 ? 0.15 : 0.07;

/** The flat frame of plaster around a window, three centimetres proud of the wall. */
function framed({ soup, axes, stone }: Wall, { u, y, hx, hy }: Hole, wide: number): void {
	const OUT = 0.035;
	const [x0, x1, y0, y1] = [u - hx, u + hx, y - hy, y + hy];
	for (const [a, b] of [
		[x0 - wide, x0],
		[x1, x1 + wide]
	] as const)
		slab(soup, axes, [a, b], [y0, y1], [0, OUT], stone);
	slab(soup, axes, [x0 - wide, x1 + wide], [y1, y1 + wide], [0, OUT], stone);
}

type Line = [u: number, y: number][];
/** A bent moulding: from its upper line over its front to the lower one, and back to the wall. */
function bent({ soup, axes, stone }: Wall, upper: Line, lower: Line, out: number): void {
	const spot = ([x, y]: Line[number], o: number) => axes.at(x, y, o);
	for (let i = 1; i < upper.length; i++) {
		const [p, q, r, s] = [upper[i - 1]!, upper[i]!, lower[i]!, lower[i - 1]!];
		const [dx, dy] = [q[0] - p[0], q[1] - p[1]];
		const uv = [
			[p[0], 0],
			[q[0], 0],
			[q[0], out],
			[p[0], out]
		] as const;
		const up = [spot(p, 0), spot(q, 0), spot(q, out), spot(p, out)];
		face(soup, up, axes.way(-dy, dx, 0), stone, uv);
		const front = [spot(s, out - 0.03), spot(r, out - 0.03), spot(q, out), spot(p, out)];
		face(soup, front, axes.way(0, -0.3, 1), stone, uv);
		const under = [spot(s, 0), spot(r, 0), spot(r, out - 0.03), spot(s, out - 0.03)];
		face(soup, under, axes.way(dy, -dx, 0), stone, uv);
	}
}

/** The best floor's little roofs, pointed and round in turn: a bent rail over the straight hood. */
function gable(w: Wall, { u, y, hx, hy, c }: Hole): void {
	const half = hx + 0.3;
	const pointed = c % 2 < 0.5 || w.house[2]! < 0.35;
	const steps = pointed ? 2 : 8;
	const upper = Array.from({ length: steps + 1 }, (_, i): Line[number] => {
		const x = -half + (2 * half * i) / steps;
		const line = pointed
			? 0.42 * (1 - Math.abs(x) / half)
			: Math.sqrt(Math.max(1 - (x / (hx + 0.36)) ** 2, 0)) * 0.62 - 0.27;
		return [u + x, y + hy + 0.44 + Math.max(line, 0.02)];
	});
	bent(
		w,
		upper,
		upper.map(([x, high]) => [x, high - 0.09]),
		0.2
	);
}

/** The arch around the shell that the shader carves over a window (`shell` in glsl/wall.ts). */
function arch(w: Wall, { u, y, hx, hy }: Hole, tall: number): void {
	const STEPS = 10;
	const line = (by: number) =>
		Array.from({ length: STEPS + 1 }, (_, i): Line[number] => {
			const a = Math.PI * (1 - i / STEPS);
			return [u + Math.cos(a) * (hx + 0.1) * by, y + hy + 0.2 + Math.sin(a) * tall * by];
		});
	bent(w, line(1), line(0.83), 0.11);
}

/** Bars before a tall window or around a balcony, between two rails. */
export function railing(
	soup: Soup,
	axes: Axes,
	u: readonly [number, number],
	y: readonly [number, number],
	out: number,
	skin: Skin
): void {
	for (const at of [y[0], y[1] - 0.04])
		slab(soup, axes, u, [at, at + 0.04], [out - 0.02, out + 0.02], skin);
	const n = Math.max(Math.round((u[1] - u[0]) / 0.115), 2);
	for (let i = 0; i <= n; i++) {
		const x = u[0] + ((u[1] - u[0]) * i) / n;
		// A bar is two faces that meet in front: round enough for a thumb's width.
		for (const way of [-1, 1])
			face(
				soup,
				[
					axes.at(x + way * 0.011, y[0], out - 0.011),
					axes.at(x, y[0], out + 0.011),
					axes.at(x, y[1], out + 0.011),
					axes.at(x + way * 0.011, y[1], out - 0.011)
				],
				axes.way(way, 0, 1),
				skin
			);
	}
}

/** The paint of a house's shutters, as `shutterPaint` in glsl/wall.ts, and the mark for slats. */
function shutterSkin(h: House): Skin {
	const d = dice(Math.floor(h.seed * 255), 6, 21)[0];
	const paint =
		d < 0.5
			? [0.045, 0.085, 0.06]
			: d < 0.7
				? [0.11, 0.06, 0.035]
				: d < 0.86
					? [0.13, 0.16, 0.18]
					: [0.36, 0.34, 0.29];
	return { ...bare(STUFF.metal, h.seed, paint.map(byte) as Rgb), flags: 8 };
}

/** Everything around one window, by the style of its house. */
function around(w: Wall, o: Hole, near: boolean): void {
	const { soup, axes, h, house, stone } = w;
	const rich = h.style === 'rich';
	const { u, y, hx, hy, c, k } = o;
	const over = rich || h.style === 'plain' ? 0.2 : 0.08;
	const zinc = h.style === 'rebuilt' || h.style === 'stone';
	const sill = zinc ? bare(STUFF.metal, h.seed, [176, 178, 176]) : stone;
	rail(
		soup,
		axes,
		[u - hx - over, u + hx + over],
		y - hy - (zinc ? 0.05 : 0.11),
		zinc ? SHEET : SILL,
		sill
	);
	if (near && h.style !== 'stone' && h.style !== 'brick') framed(w, o, framing(h, house[0]!));
	const tall = rich && k < 1.5 ? shellOf(h, w.f.grid, hy) : 0;
	if (tall) arch(w, o, tall);
	else if (rich) {
		const noble = k < 1.5 || (house[1]! > 0.6 && k < 2.5);
		if (noble || house[1]! > 0.4) {
			// The left one of a pair wears the hood for both.
			const { bay, columns, margin } = w.f.grid;
			const aside = columnAt(w.f.grid, c).u - margin - (c + 0.5) * bay;
			const from = u - hx - 0.3;
			const to =
				aside > 1e-3 && c < columns - 1 ? from + bay - 2 * aside + 2 * hx + 0.6 : u + hx + 0.3;
			if (aside > -1e-3) rail(soup, axes, [from, to], y + hy + (noble ? 0.32 : 0.19), HOOD, stone);
		}
		if (noble && house[0]! > 0.3 && grand(w.f.grid, c)) gable(w, o);
	}
	const leaf = shutterOf(w.f.grid, hx);
	if (leaf && near && c !== w.f.grid.rhythm.stairs)
		for (const way of [-1, 1]) {
			const middle = u + way * (hx + leaf + 0.03);
			slab(
				soup,
				axes,
				[middle - leaf, middle + leaf],
				[y - hy, y + hy],
				[0.02, 0.05],
				shutterSkin(h)
			);
		}
	const [boxes, rails] = [pick(h.seed, 91), pick(h.seed, 92)];
	if (h.style !== 'stone' && boxes < 0.13 && k <= 3 && pick(h.seed, 400 + c * 5 + k * 29) < 0.72)
		flowers(soup, axes, h, o, near);
	else if (h.style === 'rebuilt' && rails < 0.22)
		railing(
			soup,
			axes,
			[u - hx - 0.06, u + hx + 0.06],
			[y - hy + 0.12, y - hy + 0.92],
			0.1,
			bare(STUFF.metal, h.seed, [44, 46, 48])
		);
}

/** The runs a band over the ground floor is made of: a gateway higher than that breaks it. */
function runsOf({ grid, foot }: Front, from: number, length: number): [number, number][] {
	const high = foot.flatMap((p) => (p.over && p.top > grid.ground + 0.14 ? p.over : []));
	const cuts = high.flatMap((p) => [p.from - from, p.to - from]);
	const ends = [0, ...cuts.map((u) => Math.min(Math.max(u, 0), length)), length];
	return ends.flatMap((u, i): [number, number][] =>
		i % 2 || ends[i + 1]! - u < 0.02 ? [] : [[u, ends[i + 1]!]]
	);
}

/** Bands from end to end: over the ground floor, at every sill of a rich house, under its top. */
function bands(w: Wall, from: number, length: number): void {
	const { soup, axes, h, f, house, stone } = w;
	const { ground, storeys, sill } = f.grid;
	if (storeys < 1) return;
	const u = [0, length] as const;
	const old = h.style === 'rich' || h.style === 'plain';
	for (const run of runsOf(f, from, length)) {
		if (old) rail(soup, axes, run, ground - 0.16, BAND, stone);
		else if (h.style === 'rebuilt' && house[1]! > 0.55)
			rail(soup, axes, run, ground - 0.1, FINE, stone);
	}
	if (h.style !== 'rich') return;
	for (let k = 1; k <= storeys; k++) {
		const floor = floorAt(f.grid, k);
		if (taken(f.foot, from, from + length, floor + sill - 0.2)) continue;
		if (house[0]! > 0.45) rail(soup, axes, u, floor + sill - 0.13, FINE, stone);
		if (k > 1 && house[1]! > 0.25) rail(soup, axes, u, floor, DEEP, stone);
	}
}

/** Flat pillars between the windows of a rich house, each with a head and a foot. */
function pilasters({ soup, axes, f, stone }: Wall, shift: number, length: number): void {
	for (const { u: at, from, to } of pillarsOf(f.grid, f.length)) {
		const u = at - shift;
		if (u < 0.3 || u > length - 0.3) continue;
		slab(soup, axes, [u - 0.2, u + 0.2], [from, to], [0, 0.07], stone);
		slab(soup, axes, [u - 0.25, u + 0.25], [to - 0.2, to], [0, 0.11], stone);
		slab(soup, axes, [u - 0.25, u + 0.25], [from, from + 0.18], [0, 0.11], stone);
	}
}

/** One house's sides that can be seen from around `eye`; `all` are the houses that may hide some. */
export function relief(
	soup: Soup,
	h: House,
	eye: { x: number; z: number },
	all: readonly House[] = []
): void {
	if (h.style === 'glass' || h.style === 'solemn' || h.style === 'shed' || h.bottom > 0) return;
	const seed = Math.floor(h.seed * 255);
	const house = dice(seed, 1, 5);
	const stone = bare(STUFF.trim, h.seed, trimOf(h));
	for (const f of frontsOf(h)) {
		if (f.facing === 'joined' || f.cover > 1) continue;
		const { grid } = f;
		let from = 0;
		for (const s of f.stretches) {
			const axes = new Axes(s, h.base + h.bottom);
			const w: Wall = { soup, axes, h, f, house, stone };
			from += s.length;
			// From behind the wall, or farther off than a sill is worth: nothing.
			const [dx, dz] = [eye.x - s.ax, eye.z - s.az];
			const [out, along] = [dx * axes.n[0] + dz * axes.n[2], dx * axes.t[0] + dz * axes.t[2]];
			if (out < -MOVES || Math.hypot(out, Math.max(-along, along - s.length, 0)) > SEEN) continue;
			if (buried(h, s, all)) continue;
			if (h.style !== 'stone' && h.style !== 'brick')
				for (const [i, at] of pipesOf(f).entries()) {
					const u = at - from + s.length;
					// Behind the glass of a shop the pipe runs inside.
					const foot = i && grid.shops ? grid.ground - 0.1 : 0;
					const free = !taken(f.foot, at - 0.15, at + 0.15, foot);
					if (free && u > 0.1 && u < s.length - 0.1) downpipe(soup, axes, h, house, u, foot);
				}
			if (f.facing !== 'yard') bands(w, from - s.length, s.length);
			if (h.style === 'rich' && pillared(h, grid)) pilasters(w, from - s.length, s.length);
			for (const b of balconiesOf(h, f).filter((b) => b.bars)) {
				railing(soup, axes, b.u, [b.y + 0.06, b.y + HIGH - 0.03], b.out, ironOf(h));
			}
			if (grid.shops) cases(soup, axes, h, f, from - s.length, s.length);
			if (f.facing !== 'yard') fittings(soup, axes, h, f, from - s.length, s.length);
			for (const o of holesOf(grid)) {
				const u = o.u - from + s.length;
				if (u - o.hx < 0 || u + o.hx > s.length) continue;
				if (taken(f.foot, o.u - o.hx, o.u + o.hx, o.y - o.hy)) continue;
				around(w, { ...o, u }, Math.hypot(out, along - u, o.y) < FLAT);
			}
		}
	}
}
