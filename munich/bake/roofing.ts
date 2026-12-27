// The roof a house gets: flat, pitched or pointed, how steep, and what covers it in which tone. What
// the map says counts, else what an aerial photograph of central Munich shows.
import { COVERS, type Cover, type Style } from '../engine/facades/styles';
import type { Shell } from './buildings';
import { MM, type Path, type Paths } from './clip';
import { blend, hex, hsl, isModern, pick, type Rgb } from './colours';
import type { RoofPlan } from './roof';
import { hash } from './source';

const num = (v: unknown) => (typeof v === 'number' && v > 0 ? v : null);

/**
 * Tones read off an aerial photograph of the old town, brought back from the blue of the air in
 * between. Fired clay darkens and greys in the weather; only a new roof is really orange.
 */
const TILES: Rgb[] = [
	[134, 98, 85],
	[124, 92, 81],
	[144, 104, 89],
	[114, 89, 80],
	[137, 106, 94],
	[121, 96, 87],
	[151, 102, 83],
	[130, 90, 78],
	[162, 106, 83]
];
/** Dark brown engobe and anthracite: about a third of the large roofs seen from St Peter's tower. */
const BROWN: Rgb[] = [
	[92, 72, 63],
	[84, 68, 60],
	[88, 74, 68],
	[78, 62, 55],
	[70, 62, 58],
	[62, 59, 58]
];
const DARK_SHARE = 0.32;
/** Zinc, slate, and sheet painted brown or left to go dull. */
const SHEET: Rgb[] = [
	[112, 114, 116],
	[140, 142, 141],
	[90, 92, 95],
	[164, 165, 162],
	[116, 109, 103],
	[98, 93, 90]
];
const GLASS: Rgb = [104, 120, 130];
/** Mostly brown-grey gravel, then bitumen and concrete slabs; pale foil is rare. */
const DECK: Rgb[] = [
	[120, 112, 102],
	[128, 120, 109],
	[108, 102, 94],
	[136, 127, 114],
	[116, 110, 103],
	[96, 93, 89],
	[124, 114, 101],
	[84, 82, 80],
	[146, 139, 127],
	[112, 106, 98],
	[168, 163, 153]
];
/** Sedum and grass on a flat roof. */
const GREEN: Rgb[] = [
	[112, 114, 82],
	[98, 108, 76],
	[128, 116, 88]
];
/** Copper after a hundred years, after forty, and the rare one that is still brown. */
const COPPER: Rgb[] = [
	[154, 164, 146],
	[142, 153, 137],
	[165, 173, 154],
	[130, 139, 124],
	[116, 95, 82]
];

export type RoofKind = 'flat' | 'pitched' | 'pointed';

type Covered = { cover: number; rgb: Rgb };
const is = (cover: Cover, rgb: Rgb): Covered => ({ cover: COVERS.indexOf(cover), rgb });

/** What the map says a roof is made of, where it says it. */
function mappedCover(s: Shell, kind: RoofKind): Covered | null {
	const flat = kind === 'flat';
	const sheet = flat ? 'deck' : 'slate';
	switch (s.row.roof_material) {
		case 'copper':
			return is('copper', pick(COPPER, s.dice, 4));
		case 'grass':
			return is('deck', pick(GREEN, s.dice, 4));
		case 'glass':
			return is('slate', GLASS);
		case 'metal':
			return is(sheet, pick(flat ? DECK : SHEET, s.dice, 4));
	}
	const mapped = hex(s.row.roof_color);
	if (!mapped) return null;
	const [h, sat, l] = hsl(mapped);
	if (sat < 0.2) return is(sheet, blend(pick(SHEET, s.dice, 4), mapped, l > 0.7 ? 0.3 : 0.15));
	if (h > 75 && h < 200) return is('copper', pick(COPPER, s.dice, 4));
	if (!flat && (h < 50 || h > 330)) return is('tile', pick(l < 0.32 ? BROWN : TILES, s.dice, 6));
	return null;
}

/** What the roof is covered with, and in which tone. */
export function roofColour(s: Shell, kind: RoofKind): Covered {
	const mapped = mappedCover(s, kind);
	if (mapped) return mapped;
	const chance = hash(s.dice, 5);
	if (kind === 'flat')
		return is('deck', pick(chance < 0.08 && s.size > 150 ? GREEN : DECK, s.dice, 4));
	// Stalls and sheds wear sheet metal more often than tiles.
	if (s.top - s.bottom < 4.5 && chance < 0.6) return is('slate', pick(SHEET, s.dice, 6));
	const [tile, copper] = s.core ? (s.size > 900 ? [0.58, 0.14] : [0.72, 0.06]) : [0.84, 0.02];
	if (chance < tile)
		return is('tile', pick(hash(s.dice, 17) < DARK_SHARE ? BROWN : TILES, s.dice, 6));
	if (chance < tile + copper) return is('copper', pick(COPPER, s.dice, 6));
	return is('slate', pick(SHEET, s.dice, 6));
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
	const share = isModern(s) ? (s.size > 700 ? 0.7 : 0.25) : low ? 0.5 : s.core ? 0.1 : 0.18;
	return hash(s.dice, 7) < share ? 'flat' : 'pitched';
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

/** Metres of a jog in the wall that disappears under the eaves of one straight roof. */
export const JOG = 1.05;
/** Metres by which a wall may leave the straight line before the roof above it does so too. */
const BOW = 0.22;
/** Metres a corner of the wall may end up beside the roof's line, after all that was left out. */
const [AT_JOG, AT_BOW] = [0.6, 0.3];

type Spot = { X: number; Y: number };
/** A corner of the roof's outline with the corners of the wall it stands for, and those that were
 * left out along the edge that begins here. */
type Corner = Spot & { speed: number; own: Spot[]; gone: Spot[] };

/** Millimetres from the farthest of these corners to a line. */
function astray(spots: readonly Spot[], line: readonly Spot[]): number {
	return spots.reduce((far, p) => {
		let near = Infinity;
		for (let k = 1; k < line.length; k++) {
			const [a, b] = [line[k - 1]!, line[k]!];
			const [dx, dy] = [b.X - a.X, b.Y - a.Y];
			const t = ((p.X - a.X) * dx + (p.Y - a.Y) * dy) / (dx * dx + dy * dy || 1);
			const u = Math.min(Math.max(t, 0), 1);
			near = Math.min(near, Math.hypot(a.X + dx * u - p.X, a.Y + dy * u - p.Y));
		}
		return Math.max(far, near);
	}, 0);
}

/** Corners that a roofer would not follow: small jogs of the wall and bends one cannot see. Each is
 * a hand's width, but many in a row turn a corner: so the wall itself is asked, not what is left. */
export function plain(
	rings: Paths,
	speeds: number[][],
	jog = JOG
): { rings: Paths; speeds: number[][] } {
	const out: { rings: Paths; speeds: number[][] } = { rings: [], speeds: [] };
	rings.forEach((ring, r) => {
		const p = ring.map(
			({ X, Y }, i): Corner => ({ X, Y, speed: speeds[r]![i]!, own: [{ X, Y }], gone: [] })
		);
		unjogged(p, jog);
		unbowed(p);
		agree(p);
		out.rings.push(p.map(({ X, Y }) => ({ X: Math.round(X), Y: Math.round(Y) })));
		out.speeds.push(p.map((q) => q.speed));
	});
	return out;
}

function unjogged(p: Corner[], jog: number): void {
	for (let i = 0; i < p.length && p.length > 4; i++) {
		if (lengthOf(p, i) > jog * MM) continue;
		const [z, a] = [p.at(i - 1)!, p[i]!];
		const [b, c] = [p[(i + 1) % p.length]!, p[(i + 2) % p.length]!];
		const middle = { X: (a.X + b.X) / 2, Y: (a.Y + b.Y) / 2 };
		const own = [...a.own, ...a.gone, ...b.own];
		if (astray([...z.gone, ...own, ...b.gone], [z, middle, c]) > AT_JOG * MM) continue;
		Object.assign(b, middle, { own });
		p.splice(i--, 1);
	}
}

function unbowed(p: Corner[]): void {
	for (let i = 0; i < p.length && p.length > 3; i++) {
		const [a, b, c] = [p.at(i - 1)!, p[i]!, p[(i + 1) % p.length]!];
		const chord = Math.hypot(c.X - a.X, c.Y - a.Y) || 1;
		const off = Math.abs((b.X - a.X) * (c.Y - a.Y) - (b.Y - a.Y) * (c.X - a.X)) / chord;
		const gone = [...a.gone, ...b.own, ...b.gone];
		if (off > BOW * MM || astray(gone, [a, c]) > AT_BOW * MM) continue;
		if (lengthOf(p, i) > Math.hypot(b.X - a.X, b.Y - a.Y)) a.speed = b.speed;
		a.gone = gone;
		p.splice(i, 1);
		i = Math.max(i - 2, -1);
	}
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
