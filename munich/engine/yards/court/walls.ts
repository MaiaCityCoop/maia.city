// What has been hung on the back walls of the houses over the years: balconies of steel, a tower for
// the lift, ivy and wild wine, a back door with its lamp, cellar windows, cables, awnings.
import type { Grid } from '../../facades/layout';
import { balconiesOf } from '../../facades/balcony';
import { pick as roll } from '../../facades/houses';
import { columnAt, floorAt, holesOf } from '../../facades/rhythm';
import type { V3 } from '../../lake/seehaus/mould';
import { backDoorAt } from '../life/doors';
import { SKIN } from './heap';
import * as kit from './kit';
import { put } from './kit';
import { pick } from './mix';
import { onWay } from '../plan';
import type { Wall } from './region';
import type { Site } from './site';

/** Points of one wall: metres along its front, over the house's floor, out from it. */
type At = (u: number, y: number, out: number) => V3;
const onWall = ({ s, h, n, t, from }: Wall): At => {
	const base = h.base + h.bottom;
	return (u, y, out) => [
		s.ax + t[0] * (u - from) + n[0] * out,
		base + y,
		s.az + t[1] * (u - from) + n[1] * out
	];
};
const turnOf = (w: Wall) => Math.atan2(w.n[0], w.n[1]);
const HOMES = new Set(['rich', 'plain', 'rebuilt']);
/** Metres the ground at a place of the wall lies over the floor its windows count from. */
const sunk = (s: Site, w: Wall, u: number) => {
	const [x, , z] = onWall(w)(u, 0, 0.3);
	return s.height(x, z) - w.h.base - w.h.bottom;
};
const clear = (w: Wall, a: number, b: number) =>
	!w.open.some(([p, q]) => a - w.from < q && b - w.from > p);

/** The ground floor's windows: every column's, at the height of a sill. */
const columnsOf = (grid: Grid) =>
	Array.from({ length: grid.columns }, (_, c) => {
		const hy = grid.window[1];
		return { ...columnAt(grid, c), y: grid.sill + hy, hy };
	});

/** Whether something that stands out from a wall comes before a gateway round the corner. */
function bars(s: Site, w: Wall, a: number, b: number, out: number): boolean {
	const at = onWall(w);
	return s.r.mouths.some(({ way, inside }) =>
		[a, (a + b) / 2, b].some((u) =>
			[0, out / 2, out].some((v) => {
				const [x, , z] = at(u, 0, v);
				const [t, off] = onWay(way, x, z);
				const deep = inside ? t - way.length : -t;
				return deep > -0.2 && deep < 2.5 && Math.abs(off) < way.wide / 2 + 0.3;
			})
		)
	);
}

/** Uprights, plates of grating and thin bars, one over the other before the kitchens. */
function balconyTower(s: Site, w: Wall, column: number): void {
	const { grid } = w.f;
	const { u } = columnAt(grid, column);
	const [half, out] = [Math.min(grid.bay * 0.62, 1.55), 1.35 + 0.3 * s.next()];
	const [a, b] = [u - half, u + half];
	if (a < w.from + 0.2 || b > w.from + w.s.length - 0.2 || !clear(w, a, b)) return;
	if (bars(s, w, a, b, out)) return;
	const [at, h, turn] = [onWall(w), s.solid, turnOf(w)];
	const grey = pick(w.h.seed, 3) < 0.6 ? 0x8d9294 : 0x33373a;
	const top = floorAt(grid, grid.storeys);
	const foot = sunk(s, w, u);
	h.of(SKIN.steel, grey);
	for (const x of [a + 0.06, b - 0.06])
		h.box(at(x, (top + 1 + foot) / 2 - 0.2, out - 0.06), [0.1, top + 1.4 - foot, 0.1], turn);
	for (let k = 1; k <= grid.storeys; k++) {
		const y = floorAt(grid, k);
		h.of(SKIN.steel, grey);
		h.box(at(u, y - 0.07, out / 2), [half * 2, 0.12, out], turn);
		for (const rail of [0.06, 1.0]) {
			h.box(at(u, y + rail, out - 0.03), [half * 2, 0.04, 0.04], turn);
			for (const x of [a + 0.02, b - 0.02])
				h.box(at(x, y + rail, out / 2), [0.04, 0.04, out], turn);
		}
		const bars = Math.round((half * 2) / 0.115);
		for (let i = 1; i < bars; i++)
			h.tube(
				[
					at(a + (i / bars) * half * 2, y + 0.06, out - 0.03),
					at(a + (i / bars) * half * 2, y + 1, out - 0.03)
				],
				0.007,
				3
			);
		for (let i = 1; i < out / 0.115; i++)
			for (const x of [a + 0.02, b - 0.02])
				h.tube([at(x, y + 0.06, i * 0.115), at(x, y + 1, i * 0.115)], 0.007, 3);
		// The window has become a glass door.
		h.of(SKIN.paint, 0xd9d8d2).box(at(u, y + 1.13, 0.0), [1.12, 2.26, 0.07], turn);
		h.of(SKIN.glass, 0x1a1e21).box(at(u, y + 1.2, 0.012), [0.9, 1.94, 0.07], turn);
		lived(s, at, turn, [u, half], y, out);
	}
}

/** What stands on one balcony. */
function lived(
	s: Site,
	at: At,
	turn: number,
	[u, half]: readonly [number, number],
	y: number,
	out: number
): void {
	const h = s.solid;
	const luck = s.next();
	if (luck < 0.65)
		h.join(kit.chair(s.some(0, 2)), put(...at(u - half + 0.45, y, 0.6), turn + 1.2 + s.next()));
	if (luck < 0.45) h.join(kit.table(1, true), put(...at(u + 0.1, y, 0.75), turn, 0, 0.8));
	if (luck > 0.3 && luck < 0.85)
		for (let x = u - half + 0.3; x < u + half - 0.3; x += 0.62) {
			h.of(SKIN.matt, 0x6a4030).box(at(x, y + 0.98, out + 0.07), [0.56, 0.17, 0.17], turn);
			s.leaves.bush(
				at(x, y + 1.0, out + 0.08),
				0.6,
				0.42,
				0x55793c,
				[0xb4243a, 0xd9809a, 0xe6e0e2, 0x7a4aa0][s.some(0, 3)]
			);
		}
	if (s.next() < 0.35)
		s.warm.leaves.washing(
			at(u - half + 0.2, y + 1.5, out - 0.3),
			at(u + half - 0.1, y + 1.5, out - 0.3)
		);
	if (s.next() < 0.3) s.leaves.bush(at(u + half - 0.35, y + 0.05, 0.4), 0.6, 1.2, 0x4b703b);
}

/** A lift added behind the stairs: a frame of steel with glass, or one clad in upright boards. */
function liftTower(s: Site, w: Wall): boolean {
	const { grid } = w.f;
	const column = grid.rhythm.stairs >= 0 ? grid.rhythm.stairs : grid.columns >> 1;
	const { u } = columnAt(grid, column);
	const [half, deep] = [0.95, 1.9];
	if (
		u - half < w.from + 0.3 ||
		u + half > w.from + w.s.length - 0.3 ||
		!clear(w, u - half, u + half)
	)
		return false;
	const at = onWall(w);
	const [x, , z] = at(u, 0, deep / 2 + 0.3);
	const t = { x, z, turn: turnOf(w), hx: half, hz: deep / 2, tall: 12 };
	if (!s.free(t, 0.1)) return false;
	s.rects.push(t);
	const [h, turn, foot] = [s.solid, turnOf(w), sunk(s, w, u) - 0.3];
	const top = Math.min(floorAt(grid, grid.storeys) + 2.7, w.h.eaves - w.h.bottom + 0.6);
	const boarded = pick(w.h.seed, 9) < 0.5;
	// The front runs against the hands of the clock, so its panes are laid from the far end.
	const side = (a: V3, b: V3, c: V3, d: V3) => h.quad(b, a, d, c);
	const box: [number, number][] = [
		[-half, 0],
		[-half, deep],
		[half, deep],
		[half, 0]
	];
	for (let i = 0; i < 3; i++) {
		const [[u0, v0], [u1, v1]] = [box[i]!, box[i + 1]!];
		const p = (k: number, y: number, off = 0) =>
			at(
				u + u0 + (u1 - u0) * k + off * Math.sign(u0 + u1),
				y,
				v0 + (v1 - v0) * k + (i === 1 ? off : 0)
			);
		const n = boarded ? Math.round(Math.hypot(u1 - u0, v1 - v0) / 0.12) : 1;
		for (let k = 0; k < n; k++) {
			if (boarded) h.of(SKIN.wood, 0x9a8468, 0.8 + 0.35 * s.next());
			else h.of(SKIN.glass, 0x232c30);
			h.shift = [k * 0.23, k * 1.9];
			side(
				p(k / n, foot),
				p((k + (boarded ? 0.86 : 1)) / n, foot),
				p((k + (boarded ? 0.86 : 1)) / n, top),
				p(k / n, top)
			);
			if (!boarded) continue;
			h.of(SKIN.matt, 0x1c1814);
			side(
				p((k + 0.86) / n, foot),
				p((k + 1) / n, foot),
				p((k + 1) / n, top),
				p((k + 0.86) / n, top)
			);
		}
		h.shift = [0, 0];
	}
	h.of(SKIN.steel, 0x4c5153);
	for (const [x0, v] of box)
		h.box(at(u + x0, (top + foot) / 2, Math.max(v, 0.05)), [0.09, top - foot, 0.09], turn);
	if (!boarded)
		for (let y = foot + 0.1; y < top; y += 1.45) {
			h.box(at(u, y, deep), [half * 2, 0.07, 0.07], turn);
			for (const x0 of [-half, half]) h.box(at(u + x0, y, deep / 2), [0.07, 0.07, deep], turn);
		}
	h.of(SKIN.zinc, 0x7c8285).box(
		at(u, top + 0.05, deep / 2),
		[half * 2 + 0.2, 0.1, deep + 0.2],
		turn
	);
	h.of(SKIN.steel, 0xa7abac).box(at(u, foot + 1.42, deep + 0.03), [1, 2.15, 0.05], turn);
	return true;
}

/** Ivy keeps its leaves, wild wine turns red and drops them; its bare stems stay on the wall. */
function climbers(s: Site, w: Wall): void {
	const kind = s.next() < 0.45 ? 'ivy' : 'wine';
	const at = onWall(w);
	const [a, b] = [w.from, w.from + w.s.length];
	const wide = Math.min(w.s.length, 3 + s.next() * 8);
	const middle = a + wide / 2 + s.next() * (w.s.length - wide);
	const tall = Math.min((w.h.eaves - w.h.bottom) * (0.35 + 0.6 * s.next()), 15);
	const holes = [...holesOf(w.f.grid), ...(w.f.grid.first < 1 ? columnsOf(w.f.grid) : [])];
	const foot = sunk(s, w, middle);
	const wave = (u: number, k: number) =>
		Math.sin(u * 1.7 + k + s.mix.seed * 40) * 0.5 + Math.sin(u * 4.3 + k * 2) * 0.3;
	const grown = (u: number, y: number) => {
		if (
			!clear(w, u, u) ||
			holes.some((o) => Math.abs(u - o.u) < o.hx + 0.1 && Math.abs(y - o.y) < o.hy + 0.12)
		)
			return 0;
		const side = 1 - Math.abs(u - middle) / (wide / 2);
		const high =
			1 - (y - foot) / (tall * (0.62 + 0.38 * Math.sqrt(Math.max(side, 0))) + wave(u, 1));
		const edge = Math.min(high * 3, side * 4 + wave(y, 3) * 0.5);
		return Math.min(Math.max(edge, 0), 1) * (kind === 'ivy' ? 0.95 : 0.8);
	};
	const n: V3 = [w.n[0], 0, w.n[1]];
	s.leaves.climb(
		at,
		n,
		kind,
		[Math.max(a, middle - wide / 2), Math.min(b, middle + wide / 2), foot, foot + tall],
		grown
	);
	// Stems fan out from one or two feet.
	const h = s.solid.of(SKIN.bark, 0x4d4136);
	for (let k = 0; k < Math.round(wide * 1.6); k++) {
		let [u, y] = [middle + (s.next() - 0.5) * 0.7, foot - 0.1];
		const lean = (s.next() - 0.5) * 1.3;
		const line: V3[] = [at(u, y, 0.03)];
		while (line.length < 26) {
			[u, y] = [u + lean * 0.35 + (s.next() - 0.5) * 0.28, y + 0.42];
			if (grown(u, y) < 0.15) break;
			line.push(at(u, y, 0.03));
		}
		if (line.length > 2) h.tube(line, [0.022, 0.016, 0.011, 0.008, 0.005], 4);
	}
}

/** The way to the stairs from the yard: boards or a pane, a step, a lamp, bells of no name. */
function backDoor(s: Site, w: Wall): void {
	const [at, h, turn] = [onWall(w), s.solid, turnOf(w)];
	// The same place for whoever comes out of it (yards/life).
	const u = backDoorAt(w.h, w.f, w.s, w.from, w.open);
	if (u !== null) {
		const y = Math.max(sunk(s, w, u), 0);
		if (y > 0.7) return;
		const paint = [0x4a5d50, 0x5b3a28, 0x6e7476, 0x33424f][s.some(0, 3)]!;
		h.of(SKIN.stone, 0xa29d92).box(at(u, y + 0.03, 0.18), [1.3, 0.2, 0.44], turn);
		h.of(SKIN.plaster, 0x9c9689).box(at(u, y + 1.2, 0.02), [1.24, 2.36, 0.09], turn);
		h.of(SKIN.paint, paint).box(at(u, y + 1.17, 0.045), [0.98, 2.1, 0.09], turn);
		h.of(SKIN.glass, 0x20262a).box(at(u, y + 1.72, 0.062), [0.6, 0.72, 0.07], turn);
		h.of(SKIN.steel, 0xb0b1ad).box(at(u + 0.38, y + 1.1, 0.12), [0.03, 0.16, 0.05], turn);
		h.box(at(u + 0.84, y + 1.45, 0.02), [0.13, 0.26, 0.04], turn);
		h.of(SKIN.lit, 0xfff0d0).box(at(u, y + 2.62, 0.1), [0.2, 0.14, 0.14], turn);
		const [x, ly, z] = at(u, y + 2.5, 0.35);
		if (s.lamps.length < 22) s.lamps.push({ x, y: ly, z, over: 2.5, power: 0.55 });
	}
}

function cellars(s: Site, w: Wall): void {
	const { grid } = w.f;
	const [at, h, turn] = [onWall(w), s.solid, turnOf(w)];
	for (let c = 0; c < grid.columns; c += 1) {
		const { u } = columnAt(grid, c);
		const y = sunk(s, w, u);
		if (u - 0.5 < w.from || u + 0.5 > w.from + w.s.length || !clear(w, u - 0.5, u + 0.5)) continue;
		if (y > 0.25 || roll(w.h.seed, 200 + c) < 0.25) continue;
		h.of(SKIN.plaster, 0x8f897d).box(at(u, y + 0.3, 0.012), [0.86, 0.46, 0.05], turn);
		h.of(SKIN.matt, 0x0d0d0e).box(at(u, y + 0.3, 0.02), [0.7, 0.32, 0.05], turn);
		h.of(SKIN.paint, 0x3a3b39);
		for (let k = 0; k < 6; k++)
			h.tube(
				[at(u - 0.29 + k * 0.116, y + 0.14, 0.055), at(u - 0.29 + k * 0.116, y + 0.46, 0.055)],
				0.008,
				4
			);
	}
}

/** Wires from floor to floor and along the wall, as every trade has left its own. */
function cables(s: Site, w: Wall): void {
	const at = onWall(w);
	const u = w.from + 0.5 + s.next() * (w.s.length - 1);
	const high = (w.h.eaves - w.h.bottom) * (0.5 + 0.4 * s.next());
	const y = floorAt(w.f.grid, 1) - 0.25;
	const holes = [...holesOf(w.f.grid)];
	if (holes.some((o) => Math.abs(o.u - u) < o.hx + 0.1)) return;
	const h = s.solid.of(SKIN.rubber, s.next() < 0.5 ? 0x222222 : 0xb9b5a8);
	h.tube([at(u, 0.3, 0.02), at(u, y, 0.02), at(u + 0.03, high, 0.02)], 0.009, 4);
	const end = Math.min(u + 2 + 6 * s.next(), w.from + w.s.length - 0.2);
	if (clear(w, u, end))
		h.tube([at(u, y, 0.02), at((u + end) / 2, y - 0.03, 0.02), at(end, y, 0.02)], 0.008, 4);
}

/** The awning of the café, let down over its first tables. */
function awning(s: Site, w: Wall): void {
	const long = Math.min(w.s.length - 1, 6);
	const u = w.from + w.s.length / 2;
	if (!clear(w, u - long / 2, u + long / 2)) return;
	const [at, turn] = [onWall(w), turnOf(w)];
	const y = sunk(s, w, u) + 2.95;
	const hue = [0x8a2f28, 0x2f5140, 0xd8cdb2][s.some(0, 2)]!;
	s.solid.of(SKIN.steel, 0xc9c8c2).box(at(u, y + 0.05, 0.1), [long, 0.16, 0.18], turn);
	s.solid.of(SKIN.matt, hue);
	// From right to left, as the front runs.
	const [a, b] = [u + long / 2, u - long / 2];
	const p = (k: number, v: number, dy = 0) => at(k, y - v * 0.26 + dy, 0.15 + v * 2.1);
	s.solid
		.quad(p(a, 1), p(b, 1), p(b, 0), p(a, 0))
		.quad(p(b, 1, -0.01), p(a, 1, -0.01), p(a, 0, -0.01), p(b, 0, -0.01), [0.7, 0.7, 0.5, 0.5]);
	s.solid.quad(p(a, 1, -0.2), p(b, 1, -0.2), p(b, 1), p(a, 1));
	s.solid.of(SKIN.steel, 0xb5b5b0);
	for (const k of [a - 0.2, b + 0.2]) s.solid.tube([p(k, 0, -0.35), p(k, 1, -0.04)], 0.018, 5);
}

/** Hangs everything on the walls that look into the yard. */
export function* dressWalls(s: Site): Generator<void, void> {
	const { sort, young } = s.mix;
	let [lifts, towers, green, shade] = [0, 0, 0, 0];
	const long = [...s.r.walls].sort((a, b) => b.s.length - a.s.length);
	for (const [i, w] of long.entries()) {
		if (i % 6 === 5) yield;
		const { grid } = w.f;
		const home =
			HOMES.has(w.h.style) && w.f.facing !== 'joined' && grid.columns > 1 && w.f.cover < 1;
		const { length } = w.s;
		if (home && length > 4) backDoor(s, w);
		if (home && length > 5 && roll(w.h.seed, 205) < 0.7) cellars(s, w);
		const free = !balconiesOf(w.h, w.f).length;
		if (
			home &&
			free &&
			grid.storeys > 1 &&
			length > 6 &&
			lifts < 1 &&
			s.r.yard.room > 5 &&
			s.next() < 0.3 &&
			liftTower(s, w)
		)
			lifts++;
		else if (
			home &&
			free &&
			grid.storeys > 1 &&
			length > 6 &&
			towers < 5 &&
			s.r.yard.room > 3.4 &&
			s.next() < 0.5
		) {
			balconyTower(s, w, 0);
			if (grid.columns > 5) balconyTower(s, w, grid.columns - 1);
			towers++;
		} else if (length > 2.4 && green < 3 && young < 0.6 && s.next() < (home ? 0.35 : 0.6)) {
			climbers(s, w);
			s.grown.add(w);
			green++;
		}
		if (home && s.next() < 0.45) cables(s, w);
		if (sort === 'cafe' && shade < 1 && length > 5 && w.f.cover < 1) {
			awning(s, w);
			shade++;
		}
	}
}
