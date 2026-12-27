// What Gärtner's street is made of: round-arched windows with their stone rings, friezes of small
// arches, rows of consoles, and roofs laid in lozenges.
import { Matrix4, Vector3 } from 'three';
import type { Clay, Paint, V2, V3 } from '../kit/clay';
import { jamb, lamplit, sheet } from '../kit/openings';
import { box } from '../kit/shapes';
import { dim, PANES, type Skin, skin } from '../kit/skins';
import { chance, glowing, lampOf, pane } from './kit-panes';

/** A round-headed opening by the middle of its sill, its width and whole height. */
export type Bow = {
	x: number;
	y: number;
	w: number;
	h: number;
	/** How high the arch itself is: half the width unless it is a flat, basket-like one. */
	rise?: number;
};

export type Ring = {
	wide: number;
	proud: number;
	skin: Skin;
	/** Every second stone of the arch. */
	other?: Skin;
	/** Metres between this ring and the one inside it. */
	gap?: number;
	/** Only around the arch, not down the sides. */
	arch?: boolean;
};

export type Fill = {
	/** Pieces the arch is drawn with. */
	n?: number;
	deep?: number;
	glass?: Skin;
	frame?: Skin;
	bar?: number;
	posts?: number;
	/** Crossbars, as shares of the height below the arch. */
	bars?: readonly number[];
	rings?: readonly Ring[];
	/** The jamb, where it is another stone than the wall. */
	reveal?: Skin;
	/** How far a window sill stands out, 0 for none. */
	sill?: number;
	/** No glass and no back: a passage or an open arcade. */
	open?: boolean;
	/** Only the hole and its rings: somebody else fills it. */
	bare?: boolean;
	/** A flat head instead of an arch. */
	flat?: boolean;
	/** The panes picture from corner to corner, with its own bars: for walls seen in passing. */
	whole?: boolean;
	/** The innermost ring shows even in the skyline. */
	rimmed?: boolean;
	/** Storeys one opening stands for in the skyline: that many panes one above the other. */
	floors?: number;
};

/** Its outline, counter-clockwise from the left foot. */
export function bow({ x, y, w, h, rise = w / 2 }: Bow, n: number, by = 0, flat = false): V2[] {
	const r = w / 2 + by;
	if (flat)
		return [
			[x - r, y],
			[x + r, y],
			[x + r, y + h + by],
			[x - r, y + h + by]
		];
	const spring = y + h - rise;
	const arc = Array.from({ length: n + 1 }, (_, i): V2 => {
		const a = (i / n) * Math.PI;
		return [x + Math.cos(a) * r, spring + Math.sin(a) * (rise + by)];
	});
	return [[x - r, y], [x + r, y], ...arc];
}

const at = ([x, y]: V2, z: number): V3 => [x, y, z];

function ringed(c: Clay, o: Bow, n: number, rings: readonly Ring[], flat: boolean): void {
	let [by, before] = [0, 0];
	for (const { wide, proud, skin, other, gap = 0, arch } of rings) {
		by += gap;
		const inner = gap > 0 || proud > before;
		before = proud;
		const [a, b] = [bow(o, n, by, flat), bow(o, n, by + wide, flat)];
		const last = arch ? a.length - 1 : a.length;
		for (let i = arch ? 2 : 1; i < last; i++) {
			const j = (i + 1) % a.length;
			const s = other && i % 2 ? other : skin;
			c.flat([at(a[i]!, proud), at(b[i]!, proud), at(b[j]!, proud), at(a[j]!, proud)], s);
			if (!c.detail) continue;
			c.flat([at(b[i]!, proud), at(b[i]!, 0), at(b[j]!, 0), at(b[j]!, proud)], s);
			if (inner) c.flat([at(a[i]!, 0), at(a[i]!, proud), at(a[j]!, proud), at(a[j]!, 0)], s);
		}
		by += wide;
	}
}

/** The bars before the glass: flat strips, because a window is repeated a hundred times. */
function barred(c: Clay, o: Bow, n: number, z: number, fill: Fill): void {
	const { frame, bar = 0.1, posts = 1, bars = [], flat = false } = fill;
	if (!frame) return;
	const strip = (x0: number, y0: number, x1: number, y1: number) =>
		c.flat(
			[
				[x0, y0, z],
				[x1, y0, z],
				[x1, y1, z],
				[x0, y1, z]
			],
			frame
		);
	const [r, body] = [o.w / 2, flat ? o.h : o.h - o.w / 2];
	for (let i = 1; i <= posts; i++) {
		const d = (i / (posts + 1) - 0.5) * o.w;
		const top = flat ? o.h : body + Math.sqrt(r * r - d * d);
		strip(o.x + d - bar / 2, o.y, o.x + d + bar / 2, o.y + top - 0.02);
	}
	for (const t of bars) strip(o.x - r, o.y + body * t - bar / 2, o.x + r, o.y + body * t + bar / 2);
	const [a, b] = [bow(o, n, -bar, flat), bow(o, n, 0, flat)];
	for (let i = 1; i < a.length; i++) {
		const j = (i + 1) % a.length;
		c.flat([at(a[i]!, z), at(b[i]!, z), at(b[j]!, z), at(a[j]!, z)], frame);
	}
	strip(o.x - r, o.y, o.x + r, o.y + bar);
}

const BLINDS = [0xa79f8d, 0x958d7d, 0x8b8c88].map((hex) => skin('plain', hex));

/**
 * Glass with a room behind it: a mirror of the sky where nobody has a lamp on, and in every second
 * window a blind, each let down as far as somebody left it.
 */
export function lived(c: Clay, o: Bow, ring: readonly V2[], z: number, lit: Skin): void {
	const lamp = lampOf(c, { ...o, head: 'round' });
	if (lamp) {
		const uv = ring.map(([x, y]): V2 => [0.66 + (x - o.x) * 0.02, 0.52 + (y - o.y) * 0.012]);
		c.flat(
			ring.map((p) => at(p, z)),
			lit,
			{ uv }
		);
	} else pane(c, { ...o, head: 'round' }, ring, z);
	const [much, tone] = [chance(c, o.x, o.y, 7), chance(c, o.x, o.y, 8)];
	if (much > 0.45) return;
	const foot = o.y + o.h - o.w / 2 - (o.h - o.w / 2) * much * 1.5;
	const blind = [[ring[0]![0], foot] as V2, [ring[1]![0], foot] as V2, ...ring.slice(2)];
	glowing(c, lamp, () =>
		c.flat(
			blind.map((p) => at(p, z + 0.03)),
			BLINDS[Math.floor(tone * 3)]!
		)
	);
}

const GLOSS = [0x1a2027, 0x27313a, 0x3b4853, 0x5b6063].map((hex) => skin('plain', hex));

/** The same from far away, where one tone stands for sky, room and blind together. */
export function distant(
	c: Clay,
	o: Bow,
	ring: readonly V2[],
	room: Skin | null,
	lit: Skin,
	paint: Paint = {
		uv: ring.map(([x, y]): V2 => [0.66 + (x - o.x) * 0.02, 0.52 + (y - o.y) * 0.012])
	}
): void {
	const dark = room && !lampOf(c, { ...o, head: 'round' });
	const tone = GLOSS[Math.floor(chance(c, o.x, o.y, 7) ** 1.5 * 4)]!;
	c.flat(
		ring.map((p) => at(p, BEFORE)),
		dark ? tone : lit,
		dark ? {} : { ...paint, shade: ring.map(() => 0.8) }
	);
}

const piecesOf = (c: Clay, { n = 10 }: Fill) => (c.detail ? n : Math.min(n, 6));
/** How far a window of the skyline lies before its wall: enough that the two never flicker. */
export const BEFORE = 0.2;

/** Two leaves of oak with panels, and glass in the arch over them, `z` metres behind the wall. */
export function leaves(c: Clay, o: Bow, z: number, wood: Skin, glass: Skin): void {
	if (!c.detail) return;
	const [r, top] = [o.w / 2, o.h - o.w / 2 - 0.12];
	const arc = bow(o, 10).slice(2);
	c.flat(
		arc.map((p) => at(p, z + 0.02)),
		glass
	);
	const [rail, deep] = [dim(wood, 0.8), dim(wood, 1.25)];
	box(c, [o.x, o.y + top, z + 0.08], [o.w, 0.22, 0.16], rail, 'n');
	box(c, [o.x, o.y, z + 0.06], [0.12, top, 0.12], rail, 'n down up');
	for (const s of [-0.35, 0, 0.35])
		box(c, [o.x + s * o.w, o.y + top, z + 0.05], [0.07, r * 0.98, 0.07], rail, 'n down up');
	for (const s of [-1, 1])
		for (const [y0, y1] of [
			[0.06, 0.3],
			[0.36, 0.64],
			[0.7, 0.95]
		] as const)
			box(
				c,
				[o.x + (s * o.w) / 4, o.y + top * y0, z + 0.03],
				[o.w * 0.34, top * (y1 - y0), 0.06],
				deep,
				'n'
			);
}

/** What stands in a hole in the wall: the jamb, the glass with its bars, rings and sill. */
export function filled(c: Clay, o: Bow, wall: Skin, fill: Fill): void {
	const { deep = 0.4, glass = PANES, rings = [], reveal = wall, sill = 0, flat = false } = fill;
	const n = piecesOf(c, fill);
	if (c.detail) ringed(c, o, n, rings, flat);
	if (fill.bare) return;
	const edge = bow(o, n, 0, flat);
	if (fill.open) {
		jamb(c, edge, 0, -deep, reveal, true);
		return;
	}
	const lit = glass.layer === PANES.layer ? lamplit(c, glass, { ...o, head: 'round' }) : glass;
	// The panes picture has bars of its own; before real bars only its clear glass is used.
	const { floors = 1 } = fill;
	const [u0, v0, u1, v1] = fill.whole ? [0, 0, 1, floors] : [0.6, 0.42, 0.72, 0.62];
	const uv = edge.map(
		([x, y]): V2 => [u0 + ((x - o.x) / o.w + 0.5) * (u1 - u0), v0 + ((y - o.y) / o.h) * (v1 - v0)]
	);
	const laid = glass.layer === PANES.layer ? { uv } : {};
	if (!c.detail) {
		const by = fill.rimmed ? rings[0] : undefined;
		if (by)
			c.flat(
				bow(o, n, by.wide, flat).map((p) => at(p, BEFORE / 2)),
				by.skin
			);
		const plain = glass.layer === PANES.layer && !fill.whole;
		distant(c, o, edge, plain ? lit : null, lit, laid);
		return;
	}
	jamb(c, edge, 0, -deep, reveal);
	if (glass.layer === PANES.layer && !fill.whole) lived(c, o, edge, -deep, lit);
	else
		c.flat(
			edge.map((p) => at(p, -deep)),
			lit,
			laid
		);
	barred(c, o, n, -deep + 0.08, fill);
	if (sill) box(c, [o.x, o.y - 0.2, sill / 2], [o.w + 0.3, 0.2, sill], rings[0]?.skin ?? wall, 'n');
}

/** A piece of wall with round-arched holes. Openings that reach its foot are notches in it. */
export function pierced(
	c: Clay,
	[x0, y0, x1, y1]: readonly [number, number, number, number],
	holes: readonly (Bow & { fill?: Fill })[],
	wall: Skin,
	fill: Fill = {}
): void {
	const own = holes.map((o) => ({ ...fill, ...o.fill }));
	const line = (i: number) => bow(holes[i]!, piecesOf(c, own[i]!), 0, own[i]!.flat);
	const feet = holes.map((_, i) => i).filter((i) => own[i]!.open);
	const notches = feet.flatMap((i): V2[] => {
		const [left, right, ...over] = line(i);
		return [[left![0], y0], ...over.reverse(), [right![0], y0]];
	});
	const edge: V2[] = [[x0, y0], ...notches, [x1, y0], [x1, y1], [x0, y1]];
	// From far away a window is laid on the wall: a hole costs twice as much and shows no more.
	const cut = holes.map((_, i) => i).filter((i) => !own[i]!.open && c.detail);
	sheet(c, edge, cut.map(line), wall);
	holes.forEach((o, i) => filled(c, o, wall, own[i]!));
}

/** A flat strip of stone up a wall between two bays. */
export function lisene(
	c: Clay,
	x: number,
	[y0, y1]: readonly [number, number],
	[w, proud]: readonly [number, number],
	skin: Skin
): void {
	if (c.detail) {
		box(c, [x, y0, proud / 2], [w, y1 - y0, proud], skin, 'n down up');
		return;
	}
	c.flat(
		[
			[x - w / 2, y0, proud],
			[x + w / 2, y0, proud],
			[x + w / 2, y1, proud],
			[x - w / 2, y1, proud]
		],
		skin
	);
}

/** `n` openings in a row from x0 to x1. */
export const rank = (n: number, x0: number, x1: number, o: Omit<Bow, 'x'>): Bow[] =>
	Array.from({ length: n }, (_, i) => ({ ...o, x: x0 + ((i + 0.5) * (x1 - x0)) / n }));

/** A frieze of small round arches on brackets, hanging `h` metres down from y + h. */
export function roundels(
	c: Clay,
	[x0, x1]: readonly [number, number],
	y: number,
	h: number,
	proud: number,
	each: number,
	skin: Skin
): void {
	if (!c.detail) return;
	const n = Math.max(Math.round((x1 - x0) / each), 1);
	const w = (x1 - x0) / n;
	const [leg, k] = [w * 0.14, 5];
	const [r, spring] = [w / 2 - leg, y + h * 0.3];
	for (let i = 0; i < n; i++) {
		const m = x0 + (i + 0.5) * w;
		const arc = Array.from({ length: k + 1 }, (_, j): V2 => {
			const a = Math.PI - (j / k) * Math.PI;
			return [m + Math.cos(a) * r, spring + Math.sin(a) * r];
		});
		const under: V2[] = [[m - w / 2, y], [m - r, y], ...arc, [m + r, y], [m + w / 2, y]];
		const top = y + h;
		under.slice(1).forEach((b, j) => {
			const a = under[j]!;
			if (b[0] - a[0] > 1e-6)
				c.flat([at(a, proud), at(b, proud), [b[0], top, proud], [a[0], top, proud]], skin);
			c.flat([at(a, 0), at(b, 0), at(b, proud), at(a, proud)], skin, {
				shade: [0.5, 0.5, 0.9, 0.9]
			});
		});
	}
}

/** A row of small blocks under a cornice. */
export function consoles(
	c: Clay,
	[x0, x1]: readonly [number, number],
	y: number,
	[w, h, out]: V3,
	each: number,
	skin: Skin
): void {
	if (!c.detail) return;
	const n = Math.max(Math.round((x1 - x0) / each), 1);
	for (let i = 0; i < n; i++)
		box(c, [x0 + ((i + 0.5) * (x1 - x0)) / n, y, out / 2], [w, h, out], skin, 'up n');
}

/** A plane of its own: x from a to b, y from there towards `up`, z out of it. */
export function plane(c: Clay, a: V3, b: V3, up: V3, make: (w: number, h: number) => void): void {
	const o = new Vector3(...a);
	const x = new Vector3(...b).sub(o);
	const y = new Vector3(...up).sub(o);
	const w = x.length();
	x.normalize();
	y.addScaledVector(x, -y.dot(x));
	const h = y.length();
	y.normalize();
	const z = new Vector3().crossVectors(x, y);
	c.within(new Matrix4().makeBasis(x, y, z).setPosition(o), () => make(w, h));
}

/** A flat field laid in lozenges: `pick` gives the colour of the ground, the rim and the middle. */
export function lozenges(
	c: Clay,
	[x0, y0, x1, y1]: readonly [number, number, number, number],
	[nx, ny]: readonly [number, number],
	pick: (i: number, j: number) => readonly [Skin, Skin, Skin]
): void {
	const [w, h] = [(x1 - x0) / nx, (y1 - y0) / ny];
	for (let i = 0; i < nx; i++)
		for (let j = 0; j < ny; j++) {
			const [x, y] = [x0 + (i + 0.5) * w, y0 + (j + 0.5) * h];
			const [ground, rim, heart] = pick(i, j);
			const on = (k: number, q: number): V3 => {
				const a = (k * Math.PI) / 2;
				return [x + (Math.cos(a) * w * q) / 2, y + (Math.sin(a) * h * q) / 2, 0];
			};
			for (let k = 0; k < 4; k++) {
				const [sx, sy] = [
					[1, 1],
					[-1, 1],
					[-1, -1],
					[1, -1]
				][k]! as V2;
				c.flat([on(k, 1), [x + (sx * w) / 2, y + (sy * h) / 2, 0], on(k + 1, 1)], ground);
				c.flat([on(k, 0.55), on(k, 1), on(k + 1, 1), on(k + 1, 0.55)], rim);
			}
			c.flat([on(0, 0.55), on(1, 0.55), on(2, 0.55), on(3, 0.55)], heart);
		}
}
