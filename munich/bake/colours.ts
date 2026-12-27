// What the builder of each house would have chosen: its style and the colour of its walls. What the
// map says counts, else what is usual in central Munich. Its roof is chosen in roofing.ts.
import type { Style } from '../engine/facades/styles';
import type { Shell } from './buildings';
import { hash } from './source';

export type Rgb = [number, number, number];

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
/** Brewers' tanks and gas holders: polished steel. */
const STEEL: Rgb[] = [
	[186, 188, 188],
	[170, 173, 175]
];

export const hex = (v: unknown): Rgb | null => {
	const m = typeof v === 'string' ? /^#([0-9a-f]{6})$/i.exec(v) : null;
	if (!m) return null;
	const n = Number.parseInt(m[1]!, 16);
	return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

export const pick = (list: readonly Rgb[], id: string, salt: number) =>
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

export const blend = (a: Rgb, b: Rgb, t: number): Rgb =>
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
/** One storey high whatever stands beside it. */
export const isHut = (s: Shell) =>
	SHEDS.has(String(s.row.class)) && (s.row.class !== 'service' || s.size < 150);
const isTank = (s: Shell) => s.row.class === 'storage_tank';
/** A hut keeps its style only as long as it is as low as one: a stair tower is no market stall. */
const HUT = 8;

/** A post or the edge of a roof on posts (aloft.ts): bare, whatever stands beside it. */
export const isPost = (s: Shell) => s.row.class === 'post';

/** `wall` is how high it is built from its lowest corner: more than the map says on a bank. */
export function styleOf(s: Shell, wall = s.top - s.bottom): Style {
	if (isPost(s)) return 'solemn';
	const material = s.row.facade_material;
	const chance = hash(s.dice, 21);
	const body = s.top - s.bottom;
	const { lead } = s;
	const aloft = s.bottom > 3 && lead;
	if (material === 'brick') return 'brick';
	if (isTank(s)) return 'stone';
	if (!aloft && (body < 4.5 || (body < HUT && (s.size < 45 || isHut(s)))))
		return wall < HUT ? 'shed' : 'plain';
	if (HOLY.has(String(s.row.class)) || s.row.subtype === 'religious') return 'solemn';
	if (material === 'glass') return 'glass';
	const high = body > 29;
	if (material === 'concrete' || material === 'metal' || material === 'stone') return 'stone';
	if (lead && lead !== s) {
		const own = styleOf(lead);
		return own === 'shed' ? 'rebuilt' : own;
	}
	if (isModern(s) && (s.size > 700 || high))
		return chance < 0.5 ? 'stone' : chance < (s.core ? 0.68 : 0.8) ? 'glass' : 'rebuilt';
	if (high) return chance < 0.6 ? 'rebuilt' : 'stone';
	// Inside the ring the war took more, outside it whole streets of 1890 still stand.
	if (chance < (s.core ? 0.34 : 0.46)) return 'rich';
	return chance < (s.core ? 0.6 : 0.6) ? 'plain' : 'rebuilt';
}

/** Colour belongs to the fronts of a street; a tower that rises over them is paler and stony. */
function calm(s: Shell, rgb: Rgb): Rgb {
	const body = s.top - s.bottom;
	const tower = body > 15 && body > 2 * Math.sqrt(s.size);
	return tower ? blend(rgb, [214, 202, 182], 0.5) : rgb;
}

export function wallColour(s: Shell, style: Style): Rgb {
	const mapped = hex(s.row.facade_color ?? s.lead?.row.facade_color);
	if (isTank(s)) return pick(STEEL, s.dice, 2);
	if (isPost(s)) return pick(STEEL, s.dice, 2);
	if (style === 'brick') return pick(BRICK, s.dice, 2);
	if (style === 'glass') return pick(METAL, s.dice, 2);
	if (mapped) return calm(s, plasterOf(mapped));
	if (style === 'shed' && s.core && !s.part && s.top - s.bottom < HUT)
		return pick(STALLS, s.dice, 2);
	if (style === 'solemn') return pick(STONE, s.dice, 2);
	if (style === 'stone') return pick(hash(s.dice, 11) < 0.6 ? STONE : CONCRETE, s.dice, 2);
	return calm(s, pick(PLASTER, s.dice, 1));
}
