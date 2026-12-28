// Walls and roofs of all houses, merged by part of the city. The plain bodies and the houses with
// faces share this geometry, so showing one instead of the other costs no memory.
import { ShapeUtils, Vector2 } from 'three';
import { CORE, type Pt } from '../../city/geo';
import { closed } from './crest';
import { edgeOf, openingsOf, type Piece } from './foot';
import { type Front, frontsOf } from './layout';
import type { Baked, House, Stretch } from './houses';
import { bare, type Skin, Soup, STUFF } from './soup';
import { STYLES } from './styles';

type Three = [number, number, number];

/** Squares of the city that are drawn, or left out, as one. */
const NEAR = 480;
const FAR = 1408;

export function cellOf(h: House): string {
	const { ax, az } = h.rings[0]![0]!;
	const inner = ax > CORE.minX && ax < CORE.maxX && az > CORE.minZ && az < CORE.maxZ;
	const size = inner ? NEAR : FAR;
	return `${inner ? 'n' : 'f'}${Math.floor(ax / size)}:${Math.floor(az / size)}`;
}

export const outward = (s: Stretch) =>
	[(s.bz - s.az) / s.length, 0, -(s.bx - s.ax) / s.length] as const;

export function skinOf(h: House, f: Front): Skin {
	const { grid } = f;
	return {
		kind: STYLES.indexOf(h.style),
		seed: h.seed,
		rgb: h.wall,
		size: [f.length, h.eaves - h.bottom, grid.margin, grid.bay],
		rows: [grid.columns, grid.storeys, grid.ground, grid.storey],
		pane: [...grid.window, grid.sill, grid.depth],
		first: grid.first,
		flags: (grid.shops ? 1 : 0) | (f.facing === 'yard' ? 0 : 2) | (h.modern ? 4 : 0)
	};
}

/** The same for a piece of its ground floor, which counts from a floor of its own. */
export function footSkin(h: House, f: Front, p: Piece): Skin {
	const skin = skinOf(h, f);
	const ground = Math.max(f.grid.ground - p.lift, 0.5);
	const [, high, margin, bay] = skin.size;
	const shops = p.role === 'shops';
	const doorless = shops ? !p.door : p.to < f.length - 0.1;
	return {
		...skin,
		size: [shops ? p.to - p.from : f.length, high - p.lift, margin, bay],
		rows: [p.role === 'bare' ? 0 : f.grid.columns, f.grid.storeys, ground, f.grid.storey],
		// 16: no door of the house's own among these shops; the row's number stands above that.
		flags:
			p.role === 'bare'
				? (skin.flags & 6) | 16
				: (shops ? skin.flags : skin.flags & 6) | (doorless ? 16 : 0) | (shops ? (p.n % 8) * 32 : 0)
	};
}

type Patch = { u: [number, number]; y: [number, number]; skin: Skin; from: number; lift: number };

/** Lays a stretch of wall down in upright patches; `line` is a sloping or bent lower edge. */
function patch(soup: Soup, h: House, s: Stretch, start: number, p: Patch, line?: Pt[]): void {
	const floor = h.base + h.bottom;
	const n = outward(s);
	const lower = line ?? p.u.map((u): Pt => [u, p.y[0]]);
	const last = p.y[1] > h.eaves - h.bottom - 1e-3;
	const [da, db] = (last && h.crest?.(s).map((end) => end.low)) || [0, 0];
	/** The top over a spot of the lower edge: the eaves, or the roof where that runs lower. */
	const over = ([u, y]: Pt): Pt => [
		u,
		Math.max(p.y[1] - da! - ((db! - da!) * (u - start)) / s.length, Math.min(y, p.y[1]))
	];
	const corner = ([u, y]: Pt) => {
		const k = (u - start) / s.length;
		return [s.ax + (s.bx - s.ax) * k, floor + y, s.az + (s.bz - s.az) * k] as const;
	};
	const lay = (spots: [Pt, Pt, Pt, Pt]) => {
		const at = spots.flatMap(([u, y]) => [u - p.from, y - p.lift]);
		soup.quad(spots.map(corner) as unknown as Parameters<Soup['quad']>[0], n, p.skin, at);
	};
	// Over an arch the wall spreads out from the two upper corners: its upper edge stays in one
	// piece, as the edge of the wall above it is.
	const [left, right] = [over(lower[0]!), over(lower.at(-1)!)];
	const fan = line && !last;
	const middle = (left[0] + right[0]) / 2;
	let turned = false;
	for (let i = 1; i < lower.length; i++) {
		const [a, b] = [lower[i - 1]!, lower[i]!];
		if (b[0] - a[0] < 1e-4) continue;
		if (!fan) lay([b, a, over(a), over(b)]);
		else {
			const past = (a[0] + b[0]) / 2 > middle - 1e-4;
			if (past && !turned) lay([b, a, left, right]);
			else lay(past ? [b, a, right, right] : [b, a, left, left]);
			turned ||= past;
		}
	}
}

/** The ground floor of one stretch: its pieces, each open where a way leads through. */
function footWall(soup: Soup, h: House, f: Front, s: Stretch, start: number, low: number): void {
	const end = start + s.length;
	const holes = f.foot.some((p) => p.role === 'bare') ? openingsOf(h, f.stretches) : [];
	const [floor, high] = [h.base + h.bottom, h.eaves - h.bottom];
	const levels = [...new Set(f.foot.flatMap((p) => [p.top, p.over?.above ?? p.top]))];
	levels.sort((a, b) => a - b);
	/** A patch, parted at every height where one beside it ends: walls share the corners at which
	 * they meet, or light shines through the seam. */
	const lay = (p: Omit<Patch, 'y'>, from: number, to: number, line?: Pt[]) => {
		if (p.u[1] - p.u[0] < 1e-4) return;
		const least = line ? Math.max(...line.map(([, y]) => y)) : from;
		const cuts = [from, ...levels.filter((y) => y > least + 1e-3 && y < to - 1e-3), to];
		for (let i = 1; i < cuts.length; i++)
			patch(soup, h, s, start, { ...p, y: [cuts[i - 1]!, cuts[i]!] }, i > 1 ? undefined : line);
	};
	const above = { skin: skinOf(h, f), from: 0, lift: 0 };
	for (const p of f.foot) {
		const [a, b] = [Math.max(p.from, start), Math.min(p.to, end)];
		if (b - a < 1e-4) continue;
		const own = { skin: footSkin(h, f, p), from: p.role === 'shops' ? p.from : 0, lift: p.lift };
		const marks = [a, b];
		/** Wall from u to v: bare only where a window of the floor above had to go. */
		const wall = (u: number, v: number) => {
			const { from, to, above: over } = p.over ?? { from: u, to: v, above: p.top };
			const [k, l] = [from, to].map((x) => Math.min(Math.max(x, u), v)) as Pt;
			marks.push(u, k, l, v);
			for (const [c, d] of [
				[u, k],
				[k, l],
				[l, v]
			] as Pt[]) {
				lay({ ...own, u: [c, d] }, low, over);
				if (over < p.top) lay({ ...(c === k && d === l ? own : above), u: [c, d] }, over, p.top);
			}
		};
		let u = a;
		for (const o of p.role === 'bare' ? holes : []) {
			if (o.to <= a + 1e-4 || o.from >= b - 1e-4 || o.to <= u) continue;
			if (o.from > u) wall(u, o.from);
			const line = edgeOf(o).map(([x, y]): Pt => [x, Math.max(Math.min(y - floor, p.top), low)]);
			lay({ ...own, u: [o.from, o.to] }, low, p.top, line);
			marks.push(o.from, o.to);
			u = o.to;
		}
		if (u < b - 1e-4) wall(u, b);
		if (p.top >= high) continue;
		// The wall above is parted where the wall below it is.
		const parts = marks.filter((x) => x >= a && x <= b).sort((x, y) => x - y);
		for (let i = 1; i < parts.length; i++)
			lay({ ...above, u: [parts[i - 1]!, parts[i]!] }, p.top, high);
	}
}

/** A wall between two houses that a way leads through is bare, and open where the way is. */
function opened(h: House, f: Front): Front {
	if (f.facing !== 'joined' || !openingsOf(h, f.stretches).length) return f;
	const top = h.eaves - h.bottom;
	return { ...f, foot: f.foot.map((p) => ({ ...p, role: 'bare', top })) };
}

function walls(soup: Soup, h: House): void {
	for (const front of frontsOf(h)) {
		const f = opened(h, front);
		const level = f.foot.length < 2 && !f.foot[0]!.lift && f.foot[0]!.role !== 'bare';
		let u = 0;
		for (const s of f.stretches) {
			const from = u;
			u += s.length;
			closed(soup, h, s, bare(STUFF[h.cover], h.seed, h.roof));
			// Hidden behind the neighbour from the ground to the eaves: nobody can ever see it.
			if (s.cover > h.eaves - 0.05) continue;
			const low = h.bottom ? 0 : s.cover > 1 ? s.cover - 0.6 : -1.5;
			const high = h.eaves - h.bottom;
			if (level || (low > 0 && f.facing !== 'joined'))
				patch(soup, h, s, from, {
					u: [from, u],
					y: [low, high],
					skin: skinOf(h, f),
					from: 0,
					lift: 0
				});
			else footWall(soup, h, f, s, from, low);
		}
	}
}

/** The baked planes; a gable is wall, not roof. */
function roof(soup: Soup, h: House, c: Baked): void {
	const y0 = h.base + h.eaves;
	const tiles = bare(STUFF[h.cover], h.seed, h.roof);
	const gable: Skin = {
		...bare(h.style === 'brick' ? STUFF.bricks : STUFF.blind, h.seed, h.wall),
		size: [0, h.eaves - h.bottom, 0, 0]
	};
	const at = (t: number) => {
		const v = h.at.point + c.roofIndex[t]!;
		return [c.roofXZ[v * 2]! / 100, y0 + c.roofY[v]! / 100, c.roofXZ[v * 2 + 1]! / 100] as const;
	};
	const made = new Map<string, number>();
	for (let t = h.at.from; t < h.at.to; t += 3) {
		const [p, q, r] = [at(t), at(t + 1), at(t + 2)];
		const [ux, uy, uz] = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
		const [wx, wy, wz] = [r[0] - p[0], r[1] - p[1], r[2] - p[2]];
		const n = [uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx];
		const len = Math.hypot(...n);
		if (len < 1e-4) continue;
		const up = [n[0]! / len, n[1]! / len, n[2]! / len] as const;
		const upright = Math.abs(up[1]) < 0.1 && h.cover !== 'deck';
		const corners = [0, 1, 2].map((k) => {
			const spot = [p, q, r][k]!;
			// Corners of one plane are shared; planes meet in a hard edge.
			const key = `${c.roofIndex[t + k]}:${up.map((v) => Math.round(v * 20)).join()}`;
			let i = made.get(key);
			if (i === undefined) {
				const along = upright ? spot[0] * -up[2] + spot[2] * up[0] + 4000 : 0;
				i = soup.corner(
					spot,
					up,
					along % 400,
					spot[1] - h.base - h.bottom,
					upright ? gable : tiles
				);
				made.set(key, i);
			}
			return i;
		}) as [number, number, number];
		soup.triangle(...corners);
	}
}

/** What hangs over a way is seen from below as well. */
function underside(soup: Soup, h: House): void {
	const plan = h.rings.map((ring) => ring.map(({ ax, az }) => new Vector2(ax, az)));
	const spots = plan.flat();
	const y = h.base + h.bottom;
	const skin = bare(STUFF.blind, h.seed, h.wall);
	// The foot of a wall is dirty and gets little sky (glsl/wall.ts); this hangs high above any foot.
	const [west, north] = [
		Math.min(...spots.map((p) => p.x)),
		Math.min(...spots.map((p) => p.y)) - 4
	];
	const at = spots.map(({ x, y: z }) =>
		soup.corner([x, y, z], [0, -1, 0], x - west, z - north, skin)
	);
	for (const [a, b, c] of ShapeUtils.triangulateShape(plan[0]!, plan.slice(1)) as number[][]) {
		const [p, q, r] = [spots[a!]!, spots[b!]!, spots[c!]!];
		const turn = (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
		soup.triangle(...((turn > 0 ? [at[a!], at[b!], at[c!]] : [at[a!], at[c!], at[b!]]) as Three));
	}
}

/** One pile per part of the city. */
export function bodies(houses: Iterable<House>, c: Baked): Map<string, Soup> {
	const out = new Map<string, Soup>();
	for (const h of houses) {
		const key = cellOf(h);
		let soup = out.get(key);
		if (!soup) out.set(key, (soup = new Soup()));
		walls(soup, h);
		roof(soup, h, c);
		if (h.bottom > 2) underside(soup, h);
	}
	return out;
}
