// Puts the things into a yard, each sort of yard its own: what a caretaker, forty households and a
// workshop have left there in a hundred years.
import type { Matrix4 } from 'three';
import type { Seat } from '../life/guests';
import { SKIN } from './heap';
import * as kit from './kit';
import { once, put } from './kit';
import { bicycle, cargo, scooter } from './wheels';
import { cellAt } from './region';
import { bikeShed, dress, workshop } from './sheds';
import { outOf, type Rect, type Site } from './site';
import { drift, spotOf } from './snow';

/** Metres a carpet frame keeps from a tree. */
const TRUNK = 1.5;
const LEAF = { box: 0x496b3a, dark: 0x3b5b30, silver: 0x74875f, oleander: 0x557a3e } as const;

function bins(s: Site): void {
	const count = s.some(3, 6);
	const row = s.atWall(count * 0.68, 0.85, 1.1);
	if (!row) return;
	const housed = s.next() < 0.4;
	const on = (u: number, y: number, v: number) => s.over(row, u, y, v);
	for (let i = 0; i < count; i++) {
		const kind = i < count / 2 ? 0 : i < count - 1 ? 1 : 2;
		const at = s.over(row, (i - (count - 1) / 2) * 0.68, 0, (s.next() - 0.5) * 0.12);
		s.solid.join(kit.bin(kind), put(...at, row.turn + (s.next() - 0.5) * 0.16));
		const [high, wide, deep] = kind === 1 ? [1.05, 0.3, 0.37] : [0.94, 0.25, 0.28];
		const lid = [(i - (count - 1) / 2) * 0.68, high, 0] as const;
		if (!housed) drift(s.cold.solid, on, lid, [wide, deep], 0.11);
	}
	s.rects.push(row);
	if (!housed) return;
	// Two sides of upright laths and a light roof over them.
	const h = s.solid;
	h.of(SKIN.wood, 0x8f7c62);
	const long = count * 0.34 + 0.12;
	for (const side of [-1, 1])
		for (let k = 0; k < 7; k++)
			h.box(s.over(row, side * long, 0.72, -0.4 + k * 0.135), [0.03, 1.36, 0.1], row.turn);
	h.of(SKIN.zinc, 0x7f8688).box(on(0, 1.46, 0), [long * 2 + 0.2, 0.05, 1.05], row.turn);
	drift(s.cold.solid, on, [0, 1.485, 0], [long + 0.1, 0.52]);
}

/** A bicycle out in the open: in winter with a cap of snow on its saddle and its carrier. */
function parked(s: Site, m: Matrix4): void {
	const n = s.some(0, 7);
	s.solid.join(bicycle(n), m);
	const [seat, carrier] = n === 5 ? [0.72, 0.38] : [0.92, 0.5];
	drift(s.cold.solid, spotOf(m), [0, seat, 0.28], [0.085, 0.14], 0.075);
	// The basket is full of it.
	if (n % 3 === 0) drift(s.cold.solid, spotOf(m), [0, 0.93, carrier], [0.18, 0.2], 0.1);
	else drift(s.cold.solid, spotOf(m), [0, 0.725, carrier], [0.07, 0.17], 0.06);
}

function bikes(s: Site, groups: number): void {
	for (let g = 0; g < groups; g++) {
		if (s.next() < 0.4) {
			// Leaning on the wall one behind the other.
			const n = s.some(1, 3);
			const row = s.atWall(1.9, 0.55 + n * 0.16, 1.1, 0.05);
			if (!row) continue;
			for (let i = 0; i < n; i++) {
				const at = s.over(row, (s.next() - 0.5) * 0.4, 0, -row.hz + 0.28 + i * 0.27);
				const way = s.next() < 0.5 ? 1 : -1;
				parked(s, put(...at, row.turn + (way * Math.PI) / 2, way * 0.19));
			}
			s.rects.push(row);
			continue;
		}
		const n = s.some(3, Math.min(9, 3 + Math.round(s.r.yard.room)));
		const row = s.atWall(n * 0.62, 1.85, 1.1, 0.15) ?? s.atWall(1.9, 1.85, 1.1, 0.15);
		if (!row) continue;
		const places = Math.floor((row.hx * 2) / 0.62);
		for (let i = 0; i < places; i++) {
			const u = (i - (places - 1) / 2) * 0.62;
			if (i % 2 === 0) s.solid.join(kit.hoop(), put(...s.over(row, u + 0.12, 0, 0), row.turn));
			if (s.next() < 0.24) continue;
			const turn = row.turn + (s.next() < 0.3 ? Math.PI : 0) + (s.next() - 0.5) * 0.12;
			const at = s.over(row, u, 0, (s.next() - 0.5) * 0.2);
			parked(s, put(...at, turn, (s.next() - 0.4) * 0.12));
		}
		s.rects.push(row);
	}
}

/** A pot with something green in it; the large ones are oleanders that flower in summer. */
export function potted(s: Site, t: Rect, large = false): void {
	const n = large ? 2 : s.some(0, 2);
	// Oleanders stand in the cellar from October to April.
	if (large) {
		s.warm.solid.join(kit.pot(n), put(...s.over(t, 0, 0, 0), t.turn, 0, 1.35));
		s.rects.push({ ...t, warm: true });
	} else s.stand(kit.pot(n), t);
	const [x, y, z] = s.over(t, 0, (large ? 0.72 : 0.36) + n * 0.02, 0);
	const pink = [0xd86a8e, 0xe9d9dc, 0xc9455e][s.some(0, 2)]!;
	if (large) s.warm.leaves.bush([x, y, z], 1.15, 1.55, LEAF.oleander, pink);
	else if (s.next() < 0.6) {
		// What flowers has gone into the cellar by winter, a small box tree stays.
		const blooms = s.next() < 0.5;
		const hex = s.next() < 0.5 ? LEAF.box : LEAF.silver;
		const { leaves } = blooms ? s.warm : s;
		leaves.bush([x, y - 0.03, z], 0.55, 0.55, hex, blooms ? pink : undefined);
	} else s.leaves.fern([x, y, z], 0.6);
	const soil = (large ? 0.72 : 0.34) + n * 0.03;
	const own = (u: number, up: number, v: number) => s.over(t, u, up, v);
	if (!large) drift(s.cold.solid, own, [0, soil, 0], [0.2, 0.2], 0.08);
}

function pots(s: Site, count: number, large = false): void {
	for (let i = 0; i < count; i++) {
		const r = large ? 0.42 : 0.3;
		const t = s.atWall(r * 2, r * 2, 0.8, 0.1);
		if (t) potted(s, t, large);
	}
}

/** A bed along a wall behind a row of stones: soil, ferns, shrubs, what the shade allows. */
function beds(s: Site, count: number): void {
	for (let i = 0; i < count; i++) {
		const [long, deep] = [2.2 + s.next() * 4.5, 0.9 + s.next() * 0.7];
		const t = s.atWall(long, deep, 0.5, 0, 18) ?? s.atWall(2, 0.8, 0.5, 0, 18);
		if (!t) continue;
		s.rects.push(t);
		const h = s.solid;
		const p = (u: number, y: number, v: number) => s.over(t, u, y, v);
		h.of(SKIN.sand, 0x5a4633);
		h.quad(p(-t.hx, 0.09, t.hz), p(t.hx, 0.09, t.hz), p(t.hx, 0.17, -t.hz), p(-t.hx, 0.17, -t.hz));
		h.of(SKIN.stone, 0x8f8b82);
		for (let u = -t.hx + 0.2; u < t.hx; u += 0.42)
			h.box(p(u, 0.06, t.hz), [0.4, 0.2, 0.1], t.turn + (s.next() - 0.5) * 0.05);
		for (const side of [-1, 1]) h.box(p(side * t.hx, 0.06, 0), [0.1, 0.2, t.hz * 2], t.turn);
		const plants = Math.round(t.hx * t.hz * 9);
		for (let k = 0; k < plants; k++) {
			const at = p((s.next() - 0.5) * 1.8 * t.hx, 0.1, (s.next() - 0.5) * 1.6 * t.hz);
			const luck = s.next();
			if (luck < 0.55) s.leaves.fern(at, 0.5 + 0.45 * s.next());
			else
				s.leaves.bush(
					at,
					0.5 + 0.5 * s.next(),
					0.4 + 0.7 * s.next(),
					luck < 0.8 ? LEAF.dark : LEAF.box,
					luck > 0.93 ? 0xd9d4dc : undefined
				);
		}
	}
}

function seats(s: Site, count: number): void {
	for (let i = 0; i < count; i++) {
		const t = s.atWall(1.8, 0.65, 0.9, 0.15);
		if (!t) continue;
		s.stand(kit.bench(), t);
		drift(s.cold.solid, (u, y, v) => s.over(t, u, y, v), [0, 0.47, 0.03], [0.85, 0.19], 0.12);
	}
}

/** One table and the chairs round it, pushed back as people left them. */
function tableSet(s: Site, t: Rect, kind: number, chairs: number): void {
	const { solid } = s.warm;
	solid.join(kit.table(kind), put(...s.over(t, 0, 0, 0), t.turn));
	const cafe = s.mix.sort === 'cafe';
	if (cafe) solid.join(kit.candle(), put(...s.over(t, 0, 0, 0), t.turn));
	// In winter a café leaves four tables out for those who smoke, a house its bare one.
	const stays = s.cold.rects.length < (cafe ? 4 : 1);
	if (stays) {
		s.cold.solid.join(kit.table(kind, true), put(...s.over(t, 0, 0, 0), t.turn));
		if (cafe) s.cold.solid.join(kit.candle(), put(...s.over(t, 0, 0, 0), t.turn));
		s.cold.rects.push(t);
	}
	for (let k = 0; k < chairs; k++) {
		const a = (k / chairs) * Math.PI * 2 + (s.next() - 0.5) * 0.3;
		const far = 0.62 + 0.16 * s.next();
		const at = s.over(t, Math.sin(a) * far, 0, Math.cos(a) * far);
		const turn = t.turn + a + Math.PI + (s.next() - 0.5) * 0.35;
		solid.join(kit.chair(kind), put(...at, turn));
		const few = s.mix.sort !== 'cafe';
		const seat: Seat = { x: at[0], z: at[2], heading: Math.PI - turn, table: [t.x, t.z], few };
		s.seats.push(seat);
		if (!stays || k > 1 || !cafe) continue;
		s.cold.solid.join(kit.chair(kind), put(...at, turn));
		s.cold.seats.push(seat);
	}
	s.rects.push({ ...t, warm: true });
}

/** Children's things, carpets and washing: the green yard behind a house of flats. */
function family(s: Site): void {
	const pit = s.inOpen(2.6, 2.6, 0.3, 2);
	if (pit) {
		s.stand(kit.sandpit(), pit);
		drift(s.cold.solid, (u, y, v) => s.over(pit, u, y, v), [0, 0.14, 0], [1.22, 1.22], 0.24);
	}
	const slide = s.r.yard.room > 5 ? s.inOpen(0.9, 3, 1.9, 2) : null;
	if (slide) s.stand(kit.slide(), slide);
	const lines = s.inOpen(4.6, 1.3, 2, 1.6);
	if (lines) washingPoles(s, lines);
	const eat = s.inOpen(1.9, 1.9, 0.8, 1.6);
	if (eat) tableSet(s, eat, 1, 4);
}

function washingPoles(s: Site, t: Rect): void {
	const h = s.solid.of(SKIN.steel, 0x7d8380);
	for (const side of [-1, 1]) {
		const u = side * (t.hx - 0.1);
		h.tube([s.over(t, u, -0.1, 0), s.over(t, u, 1.95, 0)], 0.028, 7);
		h.tube([s.over(t, u, 1.93, -0.55), s.over(t, u, 1.93, 0.55)], 0.02, 6);
	}
	h.of(SKIN.matt, 0x9a9c98);
	for (const v of [-0.5, 0, 0.5]) {
		const [a, b] = [s.over(t, -t.hx + 0.1, 1.95, v), s.over(t, t.hx - 0.1, 1.95, v)];
		h.tube([a, [(a[0] + b[0]) / 2, a[1] - 0.06, (a[2] + b[2]) / 2], b], 0.004, 3);
		if (s.next() < 0.75) s.warm.leaves.washing(a, b);
	}
	s.rects.push(t);
}

/** One yard in five still has the frame for beating carpets: beside a wall, where it is in nobody's
 * way, and clear of the trees. */
function carpetBar(s: Site): void {
	if (s.next() > 0.2) return;
	const t = s.atWall(2.1, 0.4, 1.7, 0.85);
	if (!t) return;
	const near = (x: number, z: number) =>
		s.known.trees.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + TRUNK) ||
		s.r.path[cellAt(s.r, x, z)] === 1;
	const spots = [-1, 0, 1].flatMap((u) => [0, 0.7, 1.4].map((v) => outOf(t, u * t.hx, v)));
	if (spots.some(([x, z]) => near(x, z))) return;
	s.stand(kit.carpetBar(), { ...t, what: 'carpet' });
	// Whoever beats a carpet needs both sides of it.
	s.kept.push({ ...t, hz: 1.05 });
}

/** Tables under strings of bulbs, tubs of oleander between them. */
function cafe(s: Site): void {
	const { room, area } = s.r.yard;
	const at = s.r.heart;
	const kind = s.some(0, 2);
	const most = Math.min(Math.round(area / 16), 22);
	for (let i = 0; i < most; i++) {
		const t = s.inOpen(1.75, 1.75, 0.8, 1.3, 30);
		if (t) tableSet(s, t, kind, s.some(2, 4));
	}
	pots(s, 7, true);
	strings(s, at, Math.min(room * 1.25, 11));
}

/** Bulbs on wires from wall to wall over the middle, and a lamp's light for every third metre. */
function strings(s: Site, [x, z]: readonly [number, number], reach: number): void {
	const floor = s.height(x, z);
	const count = Math.min(Math.round(reach / 1.8), 5);
	for (let i = 0; i < count; i++) {
		const a = s.mix.turn + 0.5 + (i % 2 ? 0.25 : 0);
		const off = (i - (count - 1) / 2) * 2.7;
		const [cx, cz] = [x - Math.sin(a) * off, z + Math.cos(a) * off];
		const end = (way: number): [number, number, number] => {
			let d = 0;
			while (
				d < 22 &&
				s.r.far[cell(s, cx + Math.cos(a) * d * way, cz + Math.sin(a) * d * way)]! > 0
			)
				d += 0.25;
			return [cx + Math.cos(a) * d * way, floor + 4.1 + 0.5 * s.next(), cz + Math.sin(a) * d * way];
		};
		const [p, q] = [end(-1), end(1)];
		const long = Math.hypot(q[0] - p[0], q[2] - p[2]);
		if (long < 4) continue;
		const at = (t: number): [number, number, number] => [
			p[0] + (q[0] - p[0]) * t,
			p[1] + (q[1] - p[1]) * t - long * 0.05 * 4 * t * (1 - t),
			p[2] + (q[2] - p[2]) * t
		];
		s.solid.of(SKIN.rubber, 0x141414).tube(
			Array.from({ length: 13 }, (_, k) => at(k / 12)),
			0.008,
			3
		);
		const bulbs = Math.floor(long / 0.55);
		for (let k = 1; k < bulbs; k++) {
			const b = at(k / bulbs);
			s.solid.join(bulb(), put(b[0], b[1] - 0.09, b[2]));
			if (k % 5 === 2)
				s.lamps.push({ x: b[0], y: b[1] - 0.1, z: b[2], over: b[1] - floor, power: 1 });
		}
	}
}
const bulb = () =>
	once('bulb', (h) => {
		h.of(SKIN.rubber, 0x161616).turned(
			[0, 0.04, 0],
			[
				[0.016, 0],
				[0.016, 0.05]
			],
			6
		);
		h.of(SKIN.bulb, 0xffb45e).turned(
			[0, -0.05, 0],
			[
				[0.001, 0],
				[0.03, 0.02],
				[0.034, 0.05],
				[0.014, 0.09]
			],
			8
		);
	});
const cell = (s: Site, x: number, z: number) => {
	const { x0, z0, wide } = s.r;
	return Math.floor((z - z0) / 0.5) * wide + Math.floor((x - x0) / 0.5);
};

function engines(s: Site): void {
	for (let i = s.some(0, 2); i > 0; i--) {
		const t = s.atWall(0.85, 1.95, 1.2, 0.25);
		if (!t) continue;
		s.stand(scooter(s.some(0, 2)), t);
		drift(s.cold.solid, (u, y, v) => s.over(t, u, y, v), [0, 0.84, 0.4], [0.14, 0.33], 0.11);
	}
	const t = s.next() < 0.5 ? s.atWall(0.8, 2.7, 1.1, 0.2) : null;
	if (!t) return;
	s.stand(cargo(), t);
	drift(s.cold.solid, (u, y, v) => s.over(t, u, y, v), [0, 0.7, -0.75], [0.31, 0.45], 0.14);
}

function corners(s: Site): void {
	const { r } = s;
	for (const w of r.walls) {
		if (s.next() > 0.6) continue;
		const [x, z] = [w.s.ax + (w.t[0] + w.n[0]) * 0.45, w.s.az + (w.t[1] + w.n[1]) * 0.45];
		if (r.far[cell(s, x, z)]! > 0) s.leaves.fallen([x, s.height(x, z) + 0.02, z], 0.75, 26);
	}
}

export function* furnish(s: Site): Generator<void, void> {
	const { area, room } = s.r.yard;
	const { sort } = s.mix;
	const size = Math.min(Math.sqrt(area / 300), 2.4);
	for (const shed of s.known.sheds) {
		dress(s, shed);
		s.rects.push(shed);
	}
	if (sort === 'cafe') cafe(s);
	if (sort === 'work') workshop(s);
	if (sort === 'work' || (sort === 'green' && room > 7)) bikeShed(s);
	if (sort === 'green') beds(s, Math.round(3 * size));
	if (sort === 'green') family(s);
	yield;
	bins(s);
	if (area > 900 && sort !== 'cafe') bins(s);
	bikes(s, Math.max(Math.round((sort === 'office' ? 4 : 2.4) * size), 1));
	yield;
	if (sort !== 'office' && sort !== 'cafe') carpetBar(s);
	if (sort !== 'cafe' && sort !== 'office') engines(s);
	if (sort !== 'green') beds(s, Math.round(1.2 * size * (0.5 + s.next())));
	seats(s, Math.round(size * (sort === 'office' ? 2 : 1)));
	pots(s, Math.round((sort === 'lane' ? 3 : 4) * size), false);
	if (sort === 'office') pots(s, Math.round(3 * size), true);
	corners(s);
}
