// What has been hung on the back walls of the houses over the years: balconies of steel, a tower for
// the lift, ivy and wild wine, a back door with its lamp, cellar windows, cables, awnings.
import { balconiesOf } from '../../facades/balcony';
import { pick as roll } from '../../facades/houses';
import { columnAt, floorAt } from '../../facades/rhythm';
import { backDoorAt } from '../life/doors';
import { onWay } from '../plan';
import { climbers } from './climb';
import { SKIN } from './heap';
import * as kit from './kit';
import { put } from './kit';
import { liftTower } from './lift';
import { pick } from './mix';
import { type At, clear, covers, gapsOf, onWall, sunk, turnOf } from './onwall';
import { isOpen, type Wall } from './region';
import { type Rect, type Site, within } from './site';
import { drift } from './snow';

const HOMES = new Set(['rich', 'plain', 'rebuilt']);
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
	const posts = [a + 0.06, b - 0.06].map((x): Rect => {
		const [px, , pz] = at(x, 0, out - 0.06);
		return { x: px, z: pz, turn, hx: 0.08, hz: 0.08, tall: 12, what: 'post' };
	});
	// They stand on the ground like everything else: beside sheds and doors, never in them.
	const taken = ({ x, z }: Rect) =>
		!isOpen(s.r, x, z) || s.stands(x, z, 0.12) || s.kept.some((o) => within(o, x, z, 0.1));
	if (posts.some(taken)) return;
	s.rects.push(...posts);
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
		const snowy = (u0: number, up: number, v: number) => at(u - u0, up, v);
		const winter = s.cold.solid;
		drift(winter, snowy, [0, y - 0.01, out / 2], [half - 0.05, out / 2 - 0.05], 0.1);
		drift(winter, snowy, [0, y + 1.02, out - 0.03], [half, 0.045], 0.05);
		// The window has become a glass door.
		h.of(SKIN.paint, 0xd9d8d2).box(at(u, y + 1.13, 0.0), [1.12, 2.26, 0.07], turn);
		h.of([-4, 0.06, y - foot, 0], 0x1a1e21).box(at(u, y + 1.2, 0.012), [0.9, 1.94, 0.07], turn);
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
			s.warm.leaves.bush(
				at(x, y + 1.0, out + 0.08),
				0.6,
				0.42,
				0x55793c,
				[0xb4243a, 0xd9809a, 0xe6e0e2, 0x7a4aa0][s.some(0, 3)]
			);
			const box = (k: number, up: number, v: number) => at(x - k, up, v);
			drift(s.cold.solid, box, [0, y + 1.05, out + 0.07], [0.29, 0.1], 0.1);
		}
	if (s.next() < 0.35)
		s.warm.leaves.washing(
			at(u - half + 0.2, y + 1.5, out - 0.3),
			at(u + half - 0.1, y + 1.5, out - 0.3)
		);
	if (s.next() < 0.3) s.leaves.bush(at(u + half - 0.35, y + 0.05, 0.4), 0.6, 1.2, 0x4b703b);
}

/** The way to the stairs from the yard: boards or a pane, a step, a lamp, bells of no name. */
function backDoor(s: Site, w: Wall): void {
	const [at, h, turn] = [onWall(w), s.solid, turnOf(w)];
	// The same place for whoever comes out of it (yards/life).
	const u = backDoorAt(w.h, w.f, w.s, w.from, w.open);
	if (u !== null) {
		const y = Math.max(sunk(s, w, u), 0);
		if (y > 0.7) return;
		const [dx, , dz] = at(u, 0, 0.75);
		s.kept.push({ x: dx, z: dz, turn, hx: 0.75, hz: 0.75, tall: 2.3 });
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
	const gaps = gapsOf(s, w);
	if (gaps.some((o) => Math.abs(o.u - u) < o.hx + 0.05 && o.y - o.hy < high)) return;
	const h = s.solid.of(SKIN.rubber, s.next() < 0.5 ? 0x222222 : 0xb9b5a8);
	h.tube([at(u, 0.3, 0.02), at(u, y, 0.02), at(u + 0.03, high, 0.02)], 0.009, 4);
	const end = Math.min(u + 2 + 6 * s.next(), w.from + w.s.length - 0.2);
	const crosses = Array.from({ length: 24 }, (_, k) => u + ((end - u) * k) / 23).some((x) =>
		covers(gaps, x, y, 0.05)
	);
	if (!crosses)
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
	const homely = (w: Wall) =>
		HOMES.has(w.h.style) && w.f.facing !== 'joined' && w.f.grid.columns > 1 && w.f.cover < 1;
	// Doors first: what comes after keeps out of their way.
	for (const w of long) if (homely(w) && w.s.length > 4) backDoor(s, w);
	for (const [i, w] of long.entries()) {
		if (i % 6 === 5) yield;
		const { grid } = w.f;
		const home = homely(w);
		const { length } = w.s;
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
