// What stands on the roofs: dormers over the windows below them, chimneys near the ridge, roof
// windows, and the machines on flat decks.
import { STYLES } from './styles';
import { Axes, box, face, type Spot } from './frame';
import { pick, type House } from './houses';
import { type Front, frontsOf } from './layout';
import type { Rooftop } from './rooftop';
import { bare, type Skin, type Soup, STUFF } from './soup';

const WIDE = 0.66;
const HIGH = 1.45;

type Slope = { axes: Axes; pitch: number; back: number };

/** The slope over a front, if it is one plane and the dormer's whole foot rests on it. */
function slopeAt(h: House, axes: Axes, roof: Rooftop, u: number, back: number): Slope | null {
	const near = axes.at(u, 0, -0.4);
	const far = axes.at(u, 0, -back);
	const [a, b] = [roof.at(near[0], near[2]), roof.at(far[0], far[2])];
	if (a === null || b === null) return null;
	const pitch = (b - a) / (back - 0.4);
	if (pitch < 0.55 || pitch > 1.35) return null;
	const foot = [
		[u - WIDE - 0.25, back],
		[u + WIDE + 0.25, back],
		[u - WIDE - 0.25, back + HIGH / pitch],
		[u + WIDE + 0.25, back + HIGH / pitch]
	].map(([x, d]): Spot => {
		const [px, , pz] = axes.at(x!, 0, -d!);
		return [px, a + (d! - 0.4) * pitch, pz];
	});
	return roof.even(foot) && a + (back + HIGH / pitch) * pitch < h.top - h.eaves + 0.2
		? { axes, pitch, back }
		: null;
}

function dormer(soup: Soup, h: House, { axes, pitch, back }: Slope, u: number, round: boolean) {
	const y0 = back * pitch;
	const deep = HIGH / pitch;
	const cover = h.cover === 'tile' ? STUFF.tile : STUFF[h.cover];
	const metal = bare(STUFF.metal, h.seed, pick(h.seed, 43) < 0.6 ? [104, 84, 70] : [112, 116, 118]);
	const front: Skin = {
		...bare(STYLES.indexOf('rebuilt'), h.seed, h.wall),
		size: [2 * WIDE, HIGH, 0, 2 * WIDE],
		rows: [1, 0, HIGH + 0.02, HIGH],
		pane: [0.42, 0.5, 0.25, 0.08],
		flags: 0
	};
	const [l, r] = [u - WIDE, u + WIDE];
	const at = (x: number, y: number, d: number) => axes.at(x, y0 + y, -back - d);
	face(soup, [at(l, 0, 0), at(r, 0, 0), at(r, HIGH, 0), at(l, HIGH, 0)], axes.n, front, [
		[0, 0],
		[2 * WIDE, 0],
		[2 * WIDE, HIGH],
		[0, HIGH]
	]);
	for (const [x, way] of [
		[l, -1],
		[r, 1]
	] as const)
		face(soup, [at(x, 0, 0), at(x, HIGH, 0), at(x, HIGH, deep)], axes.way(way, 0, 0), metal);
	const lip = 0.14;
	if (round) {
		// A flat metal lid that leans a little to the front.
		const lid = [
			at(l - lip, HIGH, -lip),
			at(r + lip, HIGH, -lip),
			at(r + lip, HIGH + 0.12, deep + 0.1),
			at(l - lip, HIGH + 0.12, deep + 0.1)
		];
		face(soup, lid, [0, 1, 0], metal);
		const rim = [
			at(l - lip, HIGH - 0.09, -lip),
			at(r + lip, HIGH - 0.09, -lip),
			at(r + lip, HIGH, -lip),
			at(l - lip, HIGH, -lip)
		];
		face(soup, rim, axes.n, metal);
		return;
	}
	const top = 0.62;
	const end = (HIGH + top) / pitch;
	const tiles = bare(cover, h.seed, h.roof);
	face(soup, [at(l, HIGH, 0), at(r, HIGH, 0), at(u, HIGH + top, 0)], axes.n, {
		...front,
		rows: [0, 0, 0, 0]
	});
	for (const [x, way] of [
		[l - lip, -1],
		[r + lip, 1]
	] as const) {
		const low = HIGH - lip * (top / WIDE);
		const side = [
			at(x, low, -lip),
			at(u, HIGH + top, -lip),
			at(u, HIGH + top, end),
			at(x, low, low / pitch)
		];
		face(soup, side, axes.way(way, 0.8, 0), tiles);
	}
}

function dormers(soup: Soup, h: House, f: Front, roof: Rooftop): void {
	const { grid } = f;
	if (f.stretches.length > 1 || grid.columns < 2 || f.cover > 5) return;
	const s = f.stretches[0]!;
	const axes = new Axes(s, h.base + h.eaves);
	const every = grid.bay < 2.3 || pick(h.seed, 31) < 0.55 ? 2 : 1;
	const round = pick(h.seed, 32) < 0.5;
	const back = 0.9 + pick(h.seed, 33) * 0.5;
	const odd = grid.columns % every ? 0 : Math.floor(pick(h.seed, 34) * every);
	for (let c = odd; c < grid.columns; c += every) {
		const u = grid.margin + grid.bay * (c + 0.5);
		const slope = slopeAt(h, axes, roof, u, back);
		if (slope) dormer(soup, h, slope, u, round);
	}
}

/** Roof windows lie in the slope, a frame and a pane, higher up than the dormers. */
function skylights(soup: Soup, h: House, f: Front, roof: Rooftop): void {
	const { grid } = f;
	if (f.stretches.length > 1 || f.cover > 5) return;
	const axes = new Axes(f.stretches[0]!, h.base + h.eaves);
	const skin = bare(STUFF.skylight, h.seed, [70, 74, 78]);
	for (let c = 0; c < grid.columns; c++) {
		if (pick(h.seed, 60 + c) > 0.3) continue;
		const u = grid.margin + grid.bay * (c + 0.5);
		const back = 1.4 + pick(h.seed, 80 + (c % 3)) * 1.6;
		const slope = slopeAt(h, axes, roof, u, back);
		if (!slope) continue;
		const { pitch } = slope;
		const at = (x: number, d: number) =>
			axes.at(u + x, (back + d) * pitch + 0.07, -back - d + 0.05);
		face(
			soup,
			[at(-0.42, 0), at(0.42, 0), at(0.42, 0.95), at(-0.42, 0.95)],
			axes.way(0, 1, pitch),
			skin,
			[
				[0, 0],
				[0.84, 0],
				[0.84, 1.3],
				[0, 1.3]
			]
		);
	}
}

function chimneys(soup: Soup, h: House, roof: Rooftop, size: number): void {
	const ring = h.rings[0]!;
	const [xs, zs] = [ring.map((s) => s.ax), ring.map((s) => s.az)];
	const [x0, z0] = [Math.min(...xs), Math.min(...zs)];
	const [dx, dz] = [Math.max(...xs) - x0, Math.max(...zs) - z0];
	const long = ring.reduce((a, b) => (b.length > a.length ? b : a));
	const t: Spot = [(long.bx - long.ax) / long.length, 0, (long.bz - long.az) / long.length];
	const brick = pick(h.seed, 51) < 0.4;
	const skin = brick
		? bare(STUFF.bricks, h.seed, [150, 100, 82])
		: bare(STUFF.trim, h.seed, [184, 174, 156]);
	const cap = bare(STUFF.trim, h.seed, [88, 84, 80]);
	let left = Math.min(1 + Math.floor(size / 220), 4);
	for (let i = 0; i < 14 && left; i++) {
		const [x, z] = [x0 + dx * pick(h.seed, 100 + i * 2), z0 + dz * pick(h.seed, 101 + i * 2)];
		const y = roof.at(x, z);
		if (y === null || y < roof.rise * 0.55 || roof.at(x + 0.8, z) === null) continue;
		const high = roof.rise - y + 1.2 + pick(h.seed, 120 + i) * 0.6;
		const half = [0.26 + pick(h.seed, 130 + i) * 0.34, 0.24] as const;
		const foot: Spot = [x, h.base + h.eaves + y - 0.7, z];
		box(soup, foot, t, half, high, skin);
		box(soup, [x, foot[1] + high, z], t, [half[0] + 0.06, half[1] + 0.06], 0.1, cap);
		left--;
	}
}

/** Lift housings and air plants on the big flat roofs. */
function machines(soup: Soup, h: House, roof: Rooftop, size: number): void {
	const ring = h.rings[0]!;
	const [xs, zs] = [ring.map((s) => s.ax), ring.map((s) => s.az)];
	const [x0, z0] = [Math.min(...xs), Math.min(...zs)];
	const [dx, dz] = [Math.max(...xs) - x0, Math.max(...zs) - z0];
	const s = ring.reduce((a, b) => (b.length > a.length ? b : a));
	const t: Spot = [(s.bx - s.ax) / s.length, 0, (s.bz - s.az) / s.length];
	const metal = bare(STUFF.metal, h.seed, [156, 158, 158]);
	const plaster = bare(STUFF.trim, h.seed, [172, 168, 160]);
	let left = Math.min(Math.floor(size / 160), 7);
	for (let i = 0; i < 24 && left; i++) {
		const [x, z] = [x0 + dx * pick(h.seed, 200 + i * 2), z0 + dz * pick(h.seed, 201 + i * 2)];
		const big = left === 1 || i === 0;
		const half = big
			? ([1.6 + pick(h.seed, 250 + i) * 1.6, 1.5] as const)
			: ([0.6 + pick(h.seed, 250 + i) * 0.9, 0.55] as const);
		const reach = half[0] + 1;
		const free = [-1, 1].every((a) =>
			[-1, 1].every((b) => {
				const y = roof.at(
					x + t[0] * a * reach + t[2] * b * reach,
					z + t[2] * a * reach - t[0] * b * reach
				);
				return y !== null && y < -0.2;
			})
		);
		if (!free) continue;
		const foot: Spot = [x, h.base + h.eaves - 0.5, z];
		box(soup, foot, t, half, big ? 2.6 : 0.9 + pick(h.seed, 260 + i) * 0.6, big ? plaster : metal);
		left--;
	}
}

/** Everything on one roof. `near` houses get dormers, the rest of the city chimneys only. */
export function crown(soup: Soup, h: House, roof: Rooftop, near: boolean): void {
	const size = Math.abs(h.rings[0]!.reduce((n, s) => n + s.ax * s.bz - s.bx * s.az, 0) / 2);
	if (h.bottom > 0 || size < 60) return;
	if (h.cover === 'deck') {
		if (near && size > 300) machines(soup, h, roof, size);
		return;
	}
	if (h.style === 'solemn' || h.style === 'shed' || roof.rise < 2.5) return;
	if (near && roof.rise > 3.4) {
		const chance = pick(h.seed, 30);
		for (const f of frontsOf(h)) {
			if (f.facing === 'joined') continue;
			if (chance < 0.62) dormers(soup, h, f, roof);
			else if (chance < 0.85) skylights(soup, h, f, roof);
		}
	}
	chimneys(soup, h, roof, size);
}
