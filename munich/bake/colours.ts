// Wall and roof colours: what the map says, else the plaster and tile tones of central Munich.
import type { Shell } from './buildings';
import { hash } from './source';

type Rgb = [number, number, number];

const PLASTER: Rgb[] = [
	[232, 220, 192],
	[226, 205, 160],
	[238, 232, 216],
	[214, 190, 146],
	[222, 208, 184],
	[205, 196, 178],
	[230, 214, 200],
	[212, 204, 190],
	[198, 188, 160],
	[236, 224, 200],
	[218, 180, 140],
	[196, 200, 186],
	[224, 196, 178],
	[240, 236, 226],
	[206, 178, 132]
];
const STONE: Rgb = [196, 184, 160];
const CONCRETE: Rgb[] = [
	[186, 184, 178],
	[170, 172, 172],
	[204, 200, 190]
];
const BRICK: Rgb = [150, 82, 62];
const TILES: Rgb[] = [
	[150, 78, 54],
	[138, 70, 50],
	[160, 88, 62],
	[126, 66, 50],
	[146, 84, 66],
	[112, 64, 52]
];
const SLATE: Rgb[] = [
	[92, 94, 98],
	[108, 106, 104],
	[82, 84, 86]
];
const COPPER: Rgb = [104, 146, 128];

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
	if (h < 20 || h > 330) return blend([186, 116, 96], c, 0.12);
	if (h < 45) return blend([214, 172, 124], c, 0.15);
	if (h < 75) return blend([222, 188, 112], c, 0.12);
	if (h < 170) return blend([170, 184, 158], c, 0.12);
	return blend([160, 172, 184], c, 0.12);
}

const blend = (a: Rgb, b: Rgb, t: number): Rgb =>
	a.map((v, i) => Math.round(v * (1 - t) + b[i]! * t)) as Rgb;

export function wallColour(s: Shell): Rgb {
	const mapped = hex(s.row.facade_color);
	const material = s.row.facade_material;
	if (material === 'brick') return BRICK;
	if (mapped) return plasterOf(mapped);
	if (material === 'stone' || s.row.class === 'church') return STONE;
	if (material === 'concrete' || material === 'metal') return pick(CONCRETE, s.id, 2);
	const modern = ['commercial', 'office', 'parking', 'industrial'].includes(String(s.row.class));
	return pick(modern && hash(s.id, 11) < 0.5 ? CONCRETE : PLASTER, s.id, 1);
}

export function roofColour(s: Shell, kind: 'flat' | 'pitched' | 'pointed'): Rgb {
	const mapped = hex(s.row.roof_color);
	if (s.row.roof_material === 'copper') return COPPER;
	if (mapped) {
		const [h, sat, l] = hsl(mapped);
		if (sat < 0.2) return blend(pick(SLATE, s.id, 4), mapped, l > 0.7 ? 0.3 : 0.15);
		if (h > 75 && h < 200) return COPPER;
		if (h < 50 || h > 330) return pick(TILES, s.id, 6);
	}
	if (kind === 'flat') return pick(SLATE, s.id, 4);
	return hash(s.id, 5) < 0.86 ? pick(TILES, s.id, 6) : pick(SLATE, s.id, 6);
}
