// What the builder of each house would have chosen: its style, its colours and the shape of its roof.
// What the map says counts, else what is usual in central Munich.
import { COVERS, type Cover, type Style } from '../engine/facades/styles';
import type { Shell } from './buildings';
import { MM, type Path, type Paths } from './clip';
import type { RoofPlan } from './roof';
import { hash } from './source';

const num = (v: unknown) => (typeof v === 'number' && v > 0 ? v : null);

type Rgb = [number, number, number];

/**
 * Read off 22 photographs of streets inside the ring, brought back from what a camera makes of
 * them: cream, sand and warm grey lead, ochre follows, one house in ten is a strong brick red or
 * yellow. Green and blue plaster is something only the map may ask for.
 */
const PLASTER: Rgb[] = [
	[226, 216, 196],
	[232, 225, 209],
	[218, 206, 182],
	[236, 231, 220],
	[214, 202, 180],
	[222, 211, 187],
	[202, 195, 184],
	[190, 183, 172],
	[208, 203, 196],
	[182, 177, 169],
	[238, 235, 229],
	[226, 223, 216],
	[212, 193, 158],
	[204, 184, 150],
	[218, 201, 172],
	[219, 203, 191],
	[207, 189, 176],
	[190, 193, 182],
	[216, 194, 144],
	[180, 128, 107]
];
const STONE: Rgb[] = [
	[204, 192, 168],
	[190, 180, 160],
	[210, 202, 184],
	[178, 170, 156]
];
const CONCRETE: Rgb[] = [
	[190, 184, 172],
	[174, 170, 162],
	[206, 200, 188]
];
// The market's huts are painted dark green or left as wood.
const STALLS: Rgb[] = [
	[66, 88, 70],
	[78, 98, 78],
	[116, 92, 70],
	[214, 204, 178],
	[196, 186, 160]
];
const METAL: Rgb[] = [
	[96, 102, 108],
	[70, 74, 80],
	[150, 154, 156]
];
const BRICK: Rgb[] = [
	[156, 92, 70],
	[142, 80, 62],
	[166, 104, 80]
];
// Fired clay darkens and greys in the weather; only a new roof is really orange.
const TILES: Rgb[] = [
	[152, 108, 88],
	[138, 98, 82],
	[162, 114, 90],
	[126, 94, 82],
	[146, 110, 94],
	[132, 102, 90],
	[160, 104, 80]
];
const SLATE: Rgb[] = [
	[92, 94, 98],
	[108, 106, 104],
	[82, 84, 86]
];
const DECK: Rgb[] = [
	[142, 140, 134],
	[124, 122, 118],
	[158, 154, 146]
];
const COPPER: Rgb = [112, 152, 134];

const hex = (v: unknown): Rgb | null => {
	const m = typeof v === 'string' ? /^#([0-9a-f]{6})$/i.exec(v) : null;
	if (!m) return null;
	const n = Number.parseInt(m[1]!, 16);
	return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

const pick = (list: Rgb[], id: string, salt: number) =>
	list[Math.floor(hash(id, salt) * list.length)]!;

/** Hue in degrees, saturation and lightness in 0..1. */
export function hsl([r, g, b]: Rgb): [number, number, number] {
	const [x, y, z] = [r / 255, g / 255, b / 255];
	const max = Math.max(x, y, z);
	const min = Math.min(x, y, z);
	const l = (max + min) / 2;
	const d = max - min;
	if (!d) return [0, 0, l];
	const s = d / (1 - Math.abs(2 * l - 1));
	const h = max === x ? ((y - z) / d) % 6 : max === y ? (z - x) / d + 2 : (x - y) / d + 4;
	return [(h * 60 + 360) % 360, s, l];
}

/** Mapped colours name a hue ("yellow"), not a paint. The plaster of that hue, as Munich mixes it. */
function plasterOf(c: Rgb): Rgb {
	const [h, s, l] = hsl(c);
	if (s < 0.12 || l > 0.93) return blend(c, [226, 220, 208], 0.5);
	if (h < 20 || h > 330) return blend([178, 122, 102], c, 0.1);
	if (h < 45) return blend([210, 180, 142], c, 0.1);
	if (h < 75) return blend([216, 192, 140], c, 0.1);
	if (h < 170) return blend([180, 186, 168], c, 0.08);
	return blend([176, 177, 174], c, 0.08);
}

const blend = (a: Rgb, b: Rgb, t: number): Rgb =>
	a.map((v, i) => Math.round(v * (1 - t) + b[i]! * t)) as Rgb;

const MODERN = new Set(['commercial', 'office', 'retail', 'parking', 'industrial']);
const SHEDS = new Set([
	'garage',
	'garages',
	'shed',
	'kiosk',
	'roof',
	'service',
	'shelter',
	'carport'
]);
const HOLY = new Set(['church', 'chapel', 'cathedral', 'monastery', 'synagogue']);
export const isModern = (s: Shell) => MODERN.has(String(s.row.class));

export function styleOf(s: Shell): Style {
	const material = s.row.facade_material;
	const chance = hash(s.id, 21);
	const holy = HOLY.has(String(s.row.class)) || s.row.subtype === 'religious';
	if (material === 'brick') return 'brick';
	if (s.size < 45 || s.top - s.bottom < 4.5 || SHEDS.has(String(s.row.class))) return 'shed';
	if (holy) return 'solemn';
	if (material === 'glass') return 'glass';
	const high = s.top - s.bottom > 29;
	if (material === 'concrete' || material === 'metal' || material === 'stone') return 'stone';
	if (isModern(s) && (s.size > 700 || high))
		return chance < 0.5 ? 'stone' : chance < (s.core ? 0.68 : 0.8) ? 'glass' : 'rebuilt';
	if (high) return chance < 0.6 ? 'rebuilt' : 'stone';
	// Inside the ring the war took more, outside it whole streets of 1890 still stand.
	if (chance < (s.core ? 0.34 : 0.46)) return 'rich';
	return chance < (s.core ? 0.6 : 0.6) ? 'plain' : 'rebuilt';
}

export function wallColour(s: Shell, style: Style): Rgb {
	const mapped = hex(s.row.facade_color);
	if (style === 'brick') return pick(BRICK, s.id, 2);
	if (style === 'glass') return pick(METAL, s.id, 2);
	if (mapped) return plasterOf(mapped);
	if (style === 'shed' && s.core) return pick(STALLS, s.id, 2);
	if (style === 'solemn') return pick(STONE, s.id, 2);
	if (style === 'stone') return pick(hash(s.id, 11) < 0.6 ? STONE : CONCRETE, s.id, 2);
	return pick(PLASTER, s.id, 1);
}

export type RoofKind = 'flat' | 'pitched' | 'pointed';

/** What the roof is covered with, and in which tone. */
export function roofColour(s: Shell, kind: RoofKind): { cover: number; rgb: Rgb } {
	const is = (cover: Cover, rgb: Rgb) => ({ cover: COVERS.indexOf(cover), rgb });
	const mapped = hex(s.row.roof_color);
	if (s.row.roof_material === 'copper') return is('copper', COPPER);
	if (mapped) {
		const [h, sat, l] = hsl(mapped);
		const slate = blend(pick(SLATE, s.id, 4), mapped, l > 0.7 ? 0.3 : 0.15);
		if (sat < 0.2) return is(kind === 'flat' ? 'deck' : 'slate', slate);
		if (h > 75 && h < 200) return is('copper', COPPER);
		if (kind !== 'flat' && (h < 50 || h > 330)) return is('tile', pick(TILES, s.id, 6));
	}
	if (kind === 'flat') return is('deck', pick(DECK, s.id, 4));
	// Stalls and sheds wear sheet metal more often than tiles.
	if (s.top - s.bottom < 4.5 && hash(s.id, 5) < 0.6) return is('slate', pick(SLATE, s.id, 6));
	return hash(s.id, 5) < 0.88
		? is('tile', pick(TILES, s.id, 6))
		: is('slate', pick(SLATE, s.id, 6));
}

const SHAPES: Record<string, RoofKind> = {
	gabled: 'pitched',
	hipped: 'pitched',
	half_hipped: 'pitched',
	gambrel: 'pitched',
	mansard: 'pitched',
	saltbox: 'pitched',
	skillion: 'pitched',
	pyramidal: 'pointed',
	dome: 'pointed',
	onion: 'pointed',
	cone: 'pointed'
};

/** The mapped shape, else what stands on a house of this size and use. */
export function kindOf(s: Shell): RoofKind {
	const shape = s.row.roof_shape as string | null;
	if (shape) return SHAPES[shape] ?? 'flat';
	if (s.part || s.size < 40 || s.size > 5000) return 'flat';
	const low = s.top - s.bottom < 6;
	const share = isModern(s) ? (s.size > 700 ? 0.7 : 0.25) : low ? 0.5 : s.core ? 0.05 : 0.18;
	return hash(s.id, 7) < share ? 'flat' : 'pitched';
}

/** 0 for an edge that stands still: against a neighbour, or the short gable end of a free house. */
export function speedsOf(s: Shell, joined: boolean[][], kind: RoofKind): number[][] {
	const all = joined.map((ring) => ring.map((): number => 1));
	if (kind === 'pointed') return all;
	const shape = s.row.roof_shape;
	if (shape === 'skillion') return oneSided(s.rings, all);
	const speeds = joined.map((ring) => ring.map((is): number => (is ? 0 : 1)));
	const free = speeds.flat().every((v) => v === 1);
	// A free house nobody described: half of them end in gables, half are hipped.
	if (free && (shape === 'gabled' || (!shape && s.size < 900 && hash(s.id, 9) < 0.5)))
		speeds[0] = gableEnds(s.rings[0]!);
	return speeds.flat().every((v) => v === 0) ? all : speeds;
}

const lengthOf = (ring: Path, i: number) => {
	const [a, b] = [ring[i]!, ring[(i + 1) % ring.length]!];
	return Math.hypot(b.X - a.X, b.Y - a.Y);
};

/** The two ends of a long house stand up as gables: the edges across its longest wall. */
function gableEnds(ring: Path): number[] {
	const longest = ring.reduce((k, _, i) => (lengthOf(ring, i) > lengthOf(ring, k) ? i : k), 0);
	const dir = (i: number) => {
		const [a, b] = [ring[i]!, ring[(i + 1) % ring.length]!];
		return [(b.X - a.X) / lengthOf(ring, i), (b.Y - a.Y) / lengthOf(ring, i)] as const;
	};
	const [ux, uy] = dir(longest);
	const reach = ring.map((p) => (p.X * ux + p.Y * uy) / 1000);
	const [lo, hi] = [Math.min(...reach), Math.max(...reach)];
	return ring.map((_, i): number => {
		const [x, y] = dir(i);
		const middle = (reach[i]! + reach[(i + 1) % ring.length]!) / 2;
		return Math.abs(x * ux + y * uy) < 0.2 && Math.min(middle - lo, hi - middle) < 0.6 ? 0 : 1;
	});
}

function oneSided(rings: Paths, all: number[][]): number[][] {
	const outer = rings[0]!;
	const longest = outer.reduce((k, _, i) => (lengthOf(outer, i) > lengthOf(outer, k) ? i : k), 0);
	return all.map((ring, r) => ring.map((_, i) => (r === 0 && i === longest ? 1 : 0)));
}

const DOME = [0.12, 0.3, 0.5, 0.72];

/** The pitch a roofer of its time would have built. */
export function planOf(
	s: Shell,
	kind: RoofKind,
	style: Style,
	deep: number,
	twoSided: boolean
): RoofPlan {
	const body = s.top - s.bottom;
	const mapped = num(s.row.roof_height);
	const shape = String(s.row.roof_shape);
	if (kind === 'pointed') {
		// A tower ends in a steep point, a pavilion in a low tent.
		const steep = body > 3 * deep ? 1.4 : 0.5;
		const high = mapped ?? deep * (shape === 'dome' ? 1 : steep);
		const round = shape === 'dome' || shape === 'onion';
		const rise = (t: number) => Math.sqrt(1 - (1 - t) ** 2) * high;
		const steps = [0, ...DOME, 1];
		const slopeAt = (i: number) =>
			(rise(steps[i + 1]!) - rise(steps[i]!)) / ((steps[i + 1]! - steps[i]!) * deep);
		return round
			? {
					slope: slopeAt(0),
					maxHeight: high,
					bends: DOME.map((t, i) => ({ at: t * deep, slope: slopeAt(i + 1) }))
				}
			: { slope: Math.min(high / Math.max(deep, 0.5), 9), maxHeight: high };
	}
	const eaves = s.part || style === 'glass' ? 0 : style === 'shed' ? 0.25 : 0.5;
	if (mapped && mapped > 1.5 && !twoSided)
		return { slope: mapped / deep, maxHeight: mapped, eaves };
	if (!twoSided || shape === 'skillion')
		return { slope: Math.min(0.5, 3.6 / deep), maxHeight: 4, eaves };
	if (style === 'shed') return { slope: 0.42, maxHeight: 2.4, eaves: 0.45 };
	const mansard = shape === 'mansard' || shape === 'gambrel' || (!shape && style === 'rich');
	if (mansard && deep > 4 && body > 11 && hash(s.id, 13) < 0.4)
		return { slope: 1.9, maxHeight: 6.8, eaves, bends: [{ at: 1.7, slope: 0.55 }] };
	const steep = style === 'plain' || style === 'rich' ? 1 : 0.85;
	const slope = steep + hash(s.id, 14) * 0.16;
	const high = Math.min(8.6, body * 0.6);
	// A deep house gets a lower pitch before it gets a flat top.
	const eased = deep * slope > high ? Math.max(high / deep, slope * 0.72) : slope;
	return { slope: eased, maxHeight: high, eaves };
}

/** Corners that a roofer would not follow: jogs of a hand's width and bends one cannot see. */
export function plain(rings: Paths, speeds: number[][]): { rings: Paths; speeds: number[][] } {
	const out: { rings: Paths; speeds: number[][] } = { rings: [], speeds: [] };
	rings.forEach((ring, r) => {
		const p = ring.map((q, i) => ({ X: q.X, Y: q.Y, speed: speeds[r]![i]! }));
		const long = (i: number) => {
			const [a, b] = [p[i % p.length]!, p[(i + 1) % p.length]!];
			return Math.hypot(b.X - a.X, b.Y - a.Y);
		};
		for (let i = 0; i < p.length && p.length > 4; i++) {
			if (long(i) > 0.6 * MM) continue;
			const b = p[(i + 1) % p.length]!;
			Object.assign(b, { X: (p[i]!.X + b.X) / 2, Y: (p[i]!.Y + b.Y) / 2 });
			p.splice(i--, 1);
		}
		for (let i = 0; i < p.length && p.length > 3; i++) {
			const before = (i + p.length - 1) % p.length;
			const [a, b, c] = [p[before]!, p[i]!, p[(i + 1) % p.length]!];
			const chord = Math.hypot(c.X - a.X, c.Y - a.Y) || 1;
			const off = Math.abs((b.X - a.X) * (c.Y - a.Y) - (b.Y - a.Y) * (c.X - a.X)) / chord;
			if (off > 0.22 * MM) continue;
			if (long(i) > long(before)) a.speed = b.speed;
			p.splice(i, 1);
			i = Math.max(i - 2, -1);
		}
		agree(p);
		out.rings.push(p.map(({ X, Y }) => ({ X: Math.round(X), Y: Math.round(Y) })));
		out.speeds.push(p.map((q) => q.speed));
	});
	return out;
}

/** Edges that run on almost straight share a speed, the one of the longer edge. */
function agree(p: { X: number; Y: number; speed: number }[]): void {
	const dir = (i: number) => {
		const [a, b] = [p[i % p.length]!, p[(i + 1) % p.length]!];
		const len = Math.hypot(b.X - a.X, b.Y - a.Y) || 1;
		return { x: (b.X - a.X) / len, y: (b.Y - a.Y) / len, len };
	};
	for (let i = 0; i < p.length; i++) {
		const [a, b] = [dir(i), dir(i + 1)];
		if (a.x * b.x + a.y * b.y < 0.93) continue;
		const [q, r] = [p[i]!, p[(i + 1) % p.length]!];
		if (a.len > b.len) r.speed = q.speed;
		else q.speed = r.speed;
	}
}
