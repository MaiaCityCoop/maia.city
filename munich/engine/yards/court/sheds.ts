// The larger things along the walls: the sheds the map already has, dressed for whoever stands
// before them, a shelter for bicycles, and a workshop with its door open.
import { SKIN } from './heap';
import { put } from './kit';
import { bicycle } from './wheels';
import type { Rect, Site } from './site';

/** A baked shed is a plain box; this lays boards, a door and a roof over it. */
export function dress(s: Site, t: Rect): void {
	const h = s.solid;
	const [l, d, high] = [t.hx + 0.03, t.hz + 0.03, t.tall];
	const p = (u: number, y: number, v: number) => s.over(t, u, y, v);
	const garage = high > 2.5;
	const boards = garage ? 0xb4ae9f : [0xa28b6e, 0x7e866c, 0xb49c78][s.some(0, 2)]!;
	const corners = [
		[-l, d],
		[l, d],
		[l, -d],
		[-l, -d]
	] as const;
	corners.forEach(([u0, v0], i) => {
		const [u1, v1] = corners[(i + 1) % 4]!;
		const long = Math.hypot(u1 - u0, v1 - v0);
		const n = garage ? 1 : Math.round(long / 0.14);
		for (let k = 0; k < n; k++) {
			const at = (q: number, y: number) => p(u0 + (u1 - u0) * q, y, v0 + (v1 - v0) * q);
			h.of(garage ? SKIN.plaster : SKIN.wood, boards, garage ? 1 : 0.78 + 0.4 * s.next());
			h.shift = [k * 0.31, k * 1.7];
			h.quad(
				at(k / n, -0.3),
				at((k + 1) / n, -0.3),
				at((k + 1) / n, high),
				at(k / n, high),
				[0.6, 0.6, 1, 1]
			);
			if (garage) continue;
			h.of(SKIN.matt, 0x15120e);
			h.quad(
				at((k + 0.95) / n, -0.3),
				at((k + 1) / n, -0.3),
				at((k + 1) / n, high),
				at((k + 0.95) / n, high)
			);
		}
	});
	h.shift = [0, 0];
	h.of(garage ? SKIN.zinc : SKIN.zinc, 0x71777a).box(
		p(0, high + 0.05, 0.08),
		[l * 2 + 0.3, 0.07, d * 2 + 0.36],
		t.turn
	);
	// The side farther from the wall is the front.
	const door = garage ? Math.min(l * 0.82, 1.25) : 0.45;
	h.of(SKIN.paint, garage ? 0x6f7d78 : 0x4d4335);
	h.box(p(0, high * 0.42, d + 0.02), [door * 2, high * 0.84, 0.05], t.turn);
	h.of(SKIN.matt, 0x2a2622);
	for (let k = 1; k < (garage ? 9 : 4); k++) {
		const n = garage ? 9 : 4;
		if (garage) h.box(p(0, (high * 0.84 * k) / n, d + 0.047), [door * 2, 0.012, 0.006], t.turn);
		else
			h.box(
				p(-door + (2 * door * k) / n, high * 0.42, d + 0.047),
				[0.01, high * 0.84, 0.006],
				t.turn
			);
	}
	h.of(SKIN.steel, 0x9b9d9c).box(
		p(garage ? 0 : door - 0.1, garage ? 0.9 : 1, d + 0.06),
		[0.12, 0.03, 0.05],
		t.turn
	);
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
	for (let i = 0; i < n; i++) {
		if (s.next() < 0.2) continue;
		const at = p((i - (n - 1) / 2) * 0.6, 0, -0.05 + (s.next() - 0.5) * 0.2);
		s.solid.join(
			bicycle(s.some(0, 7)),
			put(...at, t.turn + (s.next() < 0.3 ? Math.PI : 0), (s.next() - 0.4) * 0.1)
		);
	}
}

/** A joiner's or a bicycle maker's door on the ground floor: open, with light, bench and tools. */
export function workshop(s: Site): void {
	let t = s.atWall(3.1, 0.5, 2.5, 0);
	for (let k = 0; t && s.grown.has(t.w) && k < 6; k++) t = s.atWall(3.1, 0.5, 2.5, 0);
	if (!t || s.grown.has(t.w)) return;
	const h = s.solid;
	const spot = t;
	const p = (u: number, y: number, v: number) => s.over(spot, u, y, v - spot.hz);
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
	for (const u of [-1.26, 1.26]) h.box(p(u, 1.18, 0.05), [0.12, 2.42, 0.14], t.turn);
	h.box(p(0, 2.38, 0.05), [2.64, 0.14, 0.14], t.turn);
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
	s.rects.push({ ...t, hz: 0.75 });
	const front = { ...t, x: p(1.9, 0, 0.9)[0], z: p(1.9, 0, 0.9)[2] };
	if (s.free({ ...front, hx: 0.35, hz: 0.9, tall: 1 }))
		s.stand(bicycle(3), { ...front, hx: 0.35, hz: 0.9, tall: 1 });
}
