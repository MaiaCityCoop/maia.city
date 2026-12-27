// The larger things along the walls: the sheds the map already has, dressed for whoever stands
// before them, a shelter for bicycles, and a workshop with its door open.
import type { V3 } from '../../lake/seehaus/mould';
import { SKIN } from './heap';
import { put } from './kit';
import { gapsOf, sunk } from './onwall';
import type { Wall } from './region';
import type { Rect, Site } from './site';
import { drift } from './snow';
import { bicycle } from './wheels';

/** Points of a shed in its own measure; its front looks to +v, away from the wall. */
type At = (u: number, y: number, v: number) => V3;
const PAINTS = [0x4d4335, 0x3f5a48, 0x6b2f26, 0x54606a] as const;

/** The four walls: boards with their dark joints, or plaster that has seen some winters. */
function walls(s: Site, t: Rect, p: At, garage: boolean): void {
	const h = s.solid;
	const [l, d, high] = [t.hx + 0.03, t.hz + 0.03, t.tall];
	const boards = garage ? 0xb4ae9f : [0xa28b6e, 0x7e866c, 0xb49c78][s.some(0, 2)]!;
	const corners = [
		[-l, d],
		[l, d],
		[l, -d],
		[-l, -d]
	] as const;
	corners.forEach(([u0, v0], i) => {
		const [u1, v1] = corners[(i + 1) % 4]!;
		const n = garage ? 1 : Math.round(Math.hypot(u1 - u0, v1 - v0) / 0.14);
		const strip = (a: number, b: number, low: number, top: number, shades?: number[]) => {
			const at = (q: number, y: number) => p(u0 + (u1 - u0) * q, y, v0 + (v1 - v0) * q);
			h.quad(at(a / n, low), at(b / n, low), at(b / n, top), at(a / n, top), shades);
		};
		for (let k = 0; k < n; k++) {
			h.of(garage ? SKIN.plaster : SKIN.wood, boards, garage ? 1 : 0.78 + 0.4 * s.next());
			h.shift = [k * 0.31, k * 1.7];
			// Rain splashes the foot dark.
			strip(k, k + 1, -0.3, 0.35, [0.45, 0.45, 0.85, 0.85]);
			strip(k, k + 1, 0.35, high, [0.85, 0.85, 1, 1]);
			if (garage) continue;
			h.of(SKIN.matt, 0x15120e);
			strip(k + 0.95, k + 1, -0.3, high);
		}
	});
	h.shift = [0, 0];
}

/** One up-and-over door in its frame: ribbed sheet, a handle, a dark gap under it. */
function garageDoor(s: Site, t: Rect, p: At, u: number, half: number, paint: number): void {
	const h = s.solid;
	const [d, high] = [t.hz + 0.03, 2.08];
	h.of(SKIN.matt, 0x121212).box(p(u, high / 2, d + 0.005), [half * 2 + 0.06, high, 0.02], t.turn);
	h.of(SKIN.paint, paint).box(
		p(u, high / 2 + 0.02, d + 0.02),
		[half * 2, high - 0.06, 0.05],
		t.turn
	);
	const ribs = Math.round((half * 2) / 0.21);
	for (let k = 0; k < ribs; k++)
		h.box(
			p(u - half + ((k + 0.5) * half * 2) / ribs, high / 2 + 0.02, d + 0.05),
			[0.13, high - 0.16, 0.022],
			t.turn
		);
	h.of(SKIN.steel, 0x9b9d9c).box(p(u, 0.92, d + 0.075), [0.16, 0.04, 0.04], t.turn);
	h.of(SKIN.stone, 0x8b867c).box(p(u, 0.015, d + 0.14), [half * 2 + 0.2, 0.07, 0.3], t.turn);
}

/** A door of upright boards with its two hinges, latch and padlock, and a pane beside it. */
function shedDoor(s: Site, t: Rect, p: At, paint: number): void {
	const h = s.solid;
	const [d, high] = [t.hz + 0.03, Math.min(t.tall - 0.14, 1.96)];
	const side = s.next() < 0.5 ? -1 : 1;
	const u = side * Math.max(t.hx * 0.42, 0.05);
	h.of(SKIN.wood, 0x6d5a45);
	for (const x of [-0.49, 0.49])
		h.box(p(u + x, high / 2, d + 0.02), [0.08, high + 0.06, 0.06], t.turn);
	h.box(p(u, high + 0.02, d + 0.02), [1.06, 0.09, 0.06], t.turn);
	for (let k = 0; k < 6; k++)
		h.of(SKIN.paint, paint, 0.85 + 0.3 * s.next()).box(
			p(u - 0.375 + k * 0.15, high / 2, d + 0.015),
			[0.142, high - 0.06, 0.04],
			t.turn
		);
	h.of(SKIN.steel, 0x5b5852);
	for (const y of [0.34, high - 0.36])
		h.box(p(u + side * 0.13, y, d + 0.045), [0.6, 0.05, 0.012], t.turn);
	h.box(p(u - side * 0.36, 1.02, d + 0.05), [0.16, 0.05, 0.025], t.turn);
	h.of(SKIN.steel, 0xb99a4a).box(p(u - side * 0.33, 0.95, d + 0.06), [0.055, 0.07, 0.03], t.turn);
	if (t.hx < 1.4) return;
	const w = -side * t.hx * 0.45;
	h.of(SKIN.paint, 0xd4d1c6).box(p(w, 1.42, d + 0.012), [0.78, 0.6, 0.05], t.turn);
	h.of(SKIN.glass, 0x1a1e20);
	for (const x of [-0.18, 0.18]) h.box(p(w + x, 1.42, d + 0.02), [0.31, 0.48, 0.05], t.turn);
}

/** The bins' own hut: a row of low doors under two lids. */
function binDoors(s: Site, t: Rect, p: At, paint: number): void {
	const h = s.solid;
	const n = Math.max(Math.round((t.hx * 2) / 0.72), 2);
	const wide = (t.hx * 2) / n;
	for (let k = 0; k < n; k++) {
		const u = -t.hx + (k + 0.5) * wide;
		h.of(SKIN.paint, paint, 0.9 + 0.2 * s.next()).box(
			p(u, t.tall * 0.47, t.hz + 0.045),
			[wide - 0.05, t.tall * 0.84, 0.035],
			t.turn
		);
		h.of(SKIN.steel, 0x9b9d9c).box(
			p(u + wide * 0.3, t.tall * 0.72, t.hz + 0.07),
			[0.03, 0.14, 0.03],
			t.turn
		);
	}
}

/** A baked shed is a plain box at a wall; this lays boards, doors and a roof over it. */
export function dress(s: Site, t: Rect): void {
	const h = s.solid;
	const [l, d, high] = [t.hx + 0.03, t.hz + 0.03, t.tall];
	const p: At = (u, y, v) => s.over(t, u, y, v);
	const garage = high > 2.5;
	const paint = garage
		? [0x8d918c, 0x6f7d78, 0xb9b4a4, 0x5f4a3c][s.some(0, 3)]!
		: PAINTS[s.some(0, 3)]!;
	walls(s, t, p, garage);
	if (garage) {
		const n = Math.max(Math.floor((l * 2 - 0.3) / 2.6), 1);
		const each = (l * 2 - 0.3) / n;
		for (let k = 0; k < n; k++)
			garageDoor(s, t, p, -l + 0.15 + (k + 0.5) * each, Math.min(each / 2 - 0.13, 1.25), paint);
	} else if (high < 1.6) binDoors(s, t, p, paint);
	else shedDoor(s, t, p, paint);
	// A board along the eaves, sheet metal over it, and a gutter at the front.
	h.of(SKIN.wood, 0x6a5c4a).box(p(0, high - 0.02, d + 0.14), [l * 2 + 0.26, 0.15, 0.03], t.turn);
	h.of(SKIN.zinc, 0x71777a).box(p(0, high + 0.05, 0.08), [l * 2 + 0.3, 0.07, d * 2 + 0.36], t.turn);
	if (high > 1.6)
		h.of(SKIN.zinc, 0x8a9092).tube([p(-l - 0.1, high, d + 0.3), p(l + 0.1, high, d + 0.3)], 0.045);
	drift(s.cold.solid, p, [0, high + 0.085, 0.08], [l + 0.15, d + 0.18]);
}

/** Posts, a roof of corrugated sheet, bicycles under it. */
export function bikeShed(s: Site): void {
	const n = s.some(5, 8);
	const t = s.atWall(n * 0.6 + 0.3, 2.1, 2.2, 0.05, 20);
	if (!t) return;
	s.rects.push(t);
	const h = s.solid;
	const [l, d] = [t.hx, t.hz];
	const p = (u: number, y: number, v: number) => s.over(t, u, y, v);
	h.of(SKIN.wood, 0x8a7459);
	for (const u of [-l, 0, l]) {
		h.box(p(u, 1.05, d - 0.08), [0.1, 2.3, 0.1], t.turn);
		h.tube([p(u, 2.1, -d), p(u, 2.18, d)], 0.045, 4);
	}
	h.box(p(0, 2.14, d - 0.08), [l * 2 + 0.2, 0.14, 0.08], t.turn);
	h.of(SKIN.zinc, 0x858b8b);
	const waves = Math.round((l * 2) / 0.076);
	const crest = (k: number) => (k % 2 ? 0.018 : 0);
	for (let k = 0; k < waves; k++) {
		const [a, b] = [
			-l - 0.1 + ((2 * l + 0.2) * k) / waves,
			-l - 0.1 + ((2 * l + 0.2) * (k + 1)) / waves
		];
		const [ya, yb] = [crest(k), crest(k + 1)];
		h.quad(
			p(a, 2.28 + ya, d + 0.15),
			p(b, 2.28 + yb, d + 0.15),
			p(b, 2.16 + yb, -d),
			p(a, 2.16 + ya, -d)
		);
		h.quad(
			p(b, 2.27 + yb, d + 0.15),
			p(a, 2.27 + ya, d + 0.15),
			p(a, 2.15 + ya, -d),
			p(b, 2.15 + yb, -d)
		);
	}
	drift(s.cold.solid, p, [0, 2.24, 0.05], [l + 0.1, d + 0.1], 0.15, -0.055);
	for (let i = 0; i < n; i++) {
		if (s.next() < 0.2) continue;
		const at = p((i - (n - 1) / 2) * 0.6, 0, -0.05 + (s.next() - 0.5) * 0.2);
		s.solid.join(
			bicycle(s.some(0, 7)),
			put(...at, t.turn + (s.next() < 0.3 ? Math.PI : 0), (s.next() - 0.4) * 0.1)
		);
	}
}

/** How high a wide door has to be to take the place of the window behind it, or null where it would
 * cut one in two. */
function instead(s: Site, { x, z, w }: Rect & { w: Wall }): number | null {
	const u = w.from + (x - w.s.ax) * w.t[0] + (z - w.s.az) * w.t[1];
	const floor = sunk(s, w, u);
	let high = 2.45;
	for (const gap of gapsOf(s, w)) {
		const [aside, top] = [Math.abs(gap.u - u), gap.y + gap.hy - floor];
		if (gap.y - gap.hy - floor > 3.4 || aside > gap.hx + 1.55) continue;
		if (aside + gap.hx > 1.32 || top > 3.4) return null;
		high = Math.max(high, top);
	}
	return high;
}

/** A place for a workshop at a wall without ivy. */
function shopAt(s: Site): Rect | null {
	for (let k = 0; k < 16; k++) {
		const t = s.atWall(3.1, 0.5, 2.5, 0);
		if (!t) return null;
		const high = s.grown.has(t.w) ? null : instead(s, t);
		if (high) return { ...t, tall: high };
	}
	return null;
}

/** The painted frame of the wide door, with a pane over it where it is high. */
function frame(s: Site, t: Rect, p: At): void {
	const h = s.solid;
	for (const u of [-1.26, 1.26]) h.box(p(u, t.tall / 2 - 0.02, 0), [0.12, t.tall, 0.24], t.turn);
	h.box(p(0, (2.31 + t.tall) / 2, 0), [2.64, t.tall - 2.31, 0.24], t.turn);
	const pane = t.tall - 2.31 - 0.24;
	if (pane < 0.15) return;
	h.of(SKIN.glaze, 0x6d7a80);
	for (const u of [-0.79, 0, 0.79]) h.box(p(u, 2.43 + pane / 2, 0.118), [0.7, pane, 0.01], t.turn);
}

/** A joiner's or a bicycle maker's door on the ground floor: open, with light, bench and tools. */
export function workshop(s: Site): void {
	const t = shopAt(s);
	if (!t) return;
	const h = s.solid;
	const spot = t;
	// A hand before the wall, so that nothing of a cellar window behind it comes through.
	const p = (u: number, y: number, v: number) => s.over(spot, u, y, v - spot.hz + 0.09);
	// A shallow room painted on boards before the wall: dark at the back, a lit bench, shelves.
	h.of(SKIN.matt, 0x4a3b2b, 0.5).quad(
		p(-1.2, 0.02, 0.02),
		p(1.2, 0.02, 0.02),
		p(1.2, 2.3, 0.02),
		p(-1.2, 2.3, 0.02),
		[0.7, 0.7, 1.3, 1.3]
	);
	h.of([-1, 0.8, 0.35, 0], 0xd99a55, 0.5).quad(
		p(-1.1, 1.0, 0.028),
		p(1.1, 1.0, 0.028),
		p(1.1, 2.1, 0.028),
		p(-1.1, 2.1, 0.028),
		[0.2, 0.2, 1, 1]
	);
	h.of(SKIN.wood, 0x8a6b45).box(p(0, 0.86, 0.18), [2.1, 0.06, 0.32], t.turn);
	for (const u of [-0.95, 0.95]) h.box(p(u, 0.42, 0.2), [0.07, 0.84, 0.07], t.turn);
	for (const y of [1.45, 1.8]) h.box(p(0.35, y, 0.1), [1.3, 0.03, 0.14], t.turn);
	for (let k = 0; k < 15; k++) {
		const [u, y] = k < 8 ? [-0.22 + k * 0.16, k % 2 ? 1.47 : 1.82] : [-1 + (k - 8) * 0.12, 1.75];
		const hue = [0xa8322a, 0x2c5c8a, 0xc79a2e, 0x5a5d5c, 0x8a5a32][k % 5]!;
		if (k < 8)
			h.of(SKIN.paint, hue).box(p(u, y + 0.06, 0.1), [0.09, 0.09 + 0.05 * s.next(), 0.09], t.turn);
		else
			h.of(SKIN.steel, 0x9b9d9f).box(
				p(u, y - 0.12 * s.next(), 0.05),
				[0.025, 0.22 + 0.12 * s.next(), 0.015],
				t.turn
			);
	}
	h.of(SKIN.paint, 0x27557c).box(p(-0.6, 0.96, 0.2), [0.22, 0.16, 0.16], t.turn);
	// The frame, and both wings folded back against the wall.
	const green = [0x3f5a48, 0x6b2f26, 0x54606a][s.some(0, 2)]!;
	h.of(SKIN.paint, green);
	frame(s, t, p);
	h.of(SKIN.paint, green);
	for (const side of [-1, 1])
		for (let k = 0; k < 4; k++)
			h.box(
				p(side * (1.38 + k * 0.05), 1.12, 0.12 + k * 0.29),
				[0.045, 2.2, 0.28],
				t.turn + side * 0.17
			);
	h.of(SKIN.lit, 0xffd9a0).box(p(0, 2.2, 0.2), [0.9, 0.05, 0.08], t.turn);
	const [x, y, z] = p(0, 2.1, 0.5);
	s.lamps.push({ x, y, z, over: 2.1, power: 0.7 });
	s.rects.push({ ...t, hz: 0.75, what: 'workshop' });
	const front = { ...t, x: p(1.9, 0, 0.9)[0], z: p(1.9, 0, 0.9)[2] };
	if (s.free({ ...front, hx: 0.35, hz: 0.9, tall: 1 }))
		s.stand(bicycle(3), { ...front, hx: 0.35, hz: 0.9, tall: 1 });
}
