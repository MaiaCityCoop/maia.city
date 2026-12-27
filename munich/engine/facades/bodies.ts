// Walls and roofs of all houses, merged by part of the city. The plain bodies and the houses with
// faces share this geometry, so showing one instead of the other costs no memory.
import { CORE } from '../../city/geo';
import { type Front, frontsOf } from './layout';
import type { Baked, House, Stretch } from './houses';
import { bare, type Skin, Soup, STUFF } from './soup';
import { STYLES } from './styles';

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

function walls(soup: Soup, h: House): void {
	const floor = h.base + h.bottom;
	for (const f of frontsOf(h)) {
		const skin = skinOf(h, f);
		let u = 0;
		for (const s of f.stretches) {
			const from = u;
			u += s.length;
			// Hidden behind the neighbour from the ground to the eaves: nobody can ever see it.
			if (s.cover > h.eaves - 0.05) continue;
			const low = h.bottom ? 0 : s.cover > 1 ? s.cover - 0.6 : -1.5;
			const high = h.eaves - h.bottom;
			const [y0, y1] = [floor + low, floor + high];
			const n = outward(s);
			soup.quad(
				[
					[s.bx, y0, s.bz],
					[s.ax, y0, s.az],
					[s.ax, y1, s.az],
					[s.bx, y1, s.bz]
				],
				n,
				skin,
				[u, low, from, low, from, high, u, high]
			);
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

/** One pile per part of the city. */
export function bodies(houses: Iterable<House>, c: Baked): Map<string, Soup> {
	const out = new Map<string, Soup>();
	for (const h of houses) {
		const key = cellOf(h);
		let soup = out.get(key);
		if (!soup) out.set(key, (soup = new Soup()));
		walls(soup, h);
		roof(soup, h, c);
	}
	return out;
}
