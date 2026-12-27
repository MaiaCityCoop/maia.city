// Twin windows as Gärtner drew them: one wide arch, in it two narrow ones on a slim column, and in
// the field above them a round medallion with a head, or a rosette cut through the stone.
import type { Clay, V2, V3 } from '../kit/clay';
import { jamb, lamplit, sheet } from '../kit/openings';
import { lump } from '../kit/ornament';
import { lathe } from '../kit/shapes';
import type { Skin } from '../kit/skins';
import { type Bow, bow, distant, lived } from './kit-ludwig';

export type Twin = {
	glass: Skin;
	frame: Skin;
	/** The field between the arches, and the column. */
	field: Skin;
	stone: Skin;
	crown?: 'head' | 'rosette';
	/** How deep the field lies in the wall, and the glass behind it. */
	deep?: readonly [number, number];
	n?: number;
};

const circle = (x: number, y: number, r: number, n: number): V2[] =>
	Array.from({ length: n }, (_, i): V2 => {
		const a = (i / n) * Math.PI * 2;
		return [x + Math.cos(a) * r, y + Math.sin(a) * r];
	});
const at = ([x, y]: V2, z: number): V3 => [x, y, z];

/** Fills an arch that `pierced` has cut: the same outline, so leave it `bare` there. */
export function twin(c: Clay, o: Bow, how: Twin): void {
	const { glass, frame, field, stone, crown, deep = [0.3, 0.34], n = 10 } = how;
	const edge = bow(o, n);
	const lit = lamplit(c, glass, { ...o, head: 'round' });
	const flat = (ring: readonly V2[], z: number, s: Skin) => {
		const uv = ring.map(([x, y]): V2 => [0.66 + (x - o.x) * 0.02, 0.52 + (y - o.y) * 0.012]);
		c.flat(
			ring.map((p) => at(p, z)),
			s,
			s === lit ? { uv } : {}
		);
	};
	const w = o.w * 0.415;
	const light = (s: number): Bow => ({
		x: o.x + s * (o.w / 2 - o.w * 0.035 - w / 2),
		y: o.y + 0.02,
		w,
		h: (o.h - o.w / 2) * 1.02 + w * 0.12
	});
	const holes = [-1, 1].map((s) => bow(light(s), 6));
	if (!c.detail) {
		// Two slim lights even from far away: that is what one knows the street by.
		holes.forEach((hole, i) => distant(c, light(i ? 1 : -1), hole, lit, lit));
		return;
	}
	const [z, back] = [-deep[0], -deep[0] - deep[1]];
	jamb(c, edge, 0, z, stone);
	const [cy, r] = [o.y + o.h - o.w * 0.3, o.w * 0.17];
	const eye = circle(o.x, cy, r, 10);
	const cut = crown === 'rosette' ? [...holes, eye] : holes;
	sheet(c, edge, cut, field, z);
	for (const hole of cut) {
		jamb(c, hole, z, back, stone);
		if (hole === eye) flat(hole, back, lit);
		else lived(c, light(hole === holes[0] ? -1 : 1), hole, back, lit);
	}
	const bar = (x: number, y: number, bw: number, bh: number) =>
		c.flat(
			[
				[x, y, back + 0.05],
				[x + bw, y, back + 0.05],
				[x + bw, y + bh, back + 0.05],
				[x, y + bh, back + 0.05]
			],
			frame
		);
	for (const s of [-1, 1]) {
		const l = light(s);
		bar(l.x - 0.035, l.y, 0.07, l.h - 0.02);
		for (const t of [0.34, 0.68]) bar(l.x - w / 2, l.y + l.h * t, w, 0.07);
	}
	column(c, o, light(1).y + light(1).h - w / 2, z, stone);
	if (crown === 'head') head(c, [o.x, cy, z], r, stone);
	else if (crown === 'rosette')
		for (let i = 0; i < 4; i++) {
			const a = (i * Math.PI) / 2 + Math.PI / 4;
			lump(c, [o.x + Math.cos(a) * r, cy + Math.sin(a) * r, z - 0.06], [0.1, 0.1, 0.06], stone, 5);
		}
}

function column(c: Clay, o: Bow, top: number, z: number, stone: Skin): void {
	const r = o.w * 0.032;
	c.at(o.x, o.y, z + r * 0.6, 0, () =>
		lathe(
			c,
			[
				[r * 1.7, 0],
				[r * 1.7, r * 1.5],
				[r, r * 2.5],
				[r * 0.9, top - o.y - r * 4],
				[r * 2, top - o.y - r]
			],
			stone,
			{ sides: 7 }
		)
	);
}

/** A medallion: a ring, and a head in half relief that is nobody's in particular. */
function head(c: Clay, [x, y, z]: V3, r: number, stone: Skin): void {
	c.at(0, 0, z + 0.05, 0, () => sheet(c, circle(x, y, r * 1.2, 14), [circle(x, y, r, 14)], stone));
	const out = circle(x, y, r * 1.2, 14);
	out.forEach((a, i) => {
		const b = out[(i + 1) % 14]!;
		c.flat([at(a, z), at(b, z), at(b, z + 0.05), at(a, z + 0.05)].reverse(), stone);
	});
	const turn = Math.round(x) % 2 ? 0.12 : -0.12;
	lump(c, [x, y + r * 0.12, z], [r * 0.38, r * 0.5, r * 0.4], stone, 8);
	lump(c, [x + turn * r, y + r * 0.02, z + r * 0.34], [r * 0.1, r * 0.14, r * 0.14], stone, 5);
	lump(c, [x, y - r * 0.68, z], [r * 0.62, r * 0.32, r * 0.26], stone, 7);
}
