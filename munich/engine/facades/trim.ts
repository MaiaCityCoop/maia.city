// What sticks out of a wall far enough to change its outline: the cornice under the eaves with its
// gutter, awnings over the shops, and here and there an oriel.
import { dice } from './dice';
import { Axes, face, type Spot } from './frame';
import { pick, type House, type Stretch } from './houses';
import { type Front, frontsOf } from './layout';
import { oriel } from './oriel';
import type { Rooftop } from './rooftop';
import { bare, type Skin, type Soup, STUFF } from './soup';

const OVER = 0.46;
/** Outwards and down from the roof's edge, from the wall to the gutter: rich and plain houses. */
const MOULDED = [
	[0, -0.62],
	[0.1, -0.55],
	[0.12, -0.36],
	[0.34, -0.2],
	[0.4, -0.02]
] as const;
const SIMPLE = [
	[0, -0.3],
	[0.34, -0.2],
	[0.4, -0.02]
] as const;

/** The height of the roof's edge over the eaves, or null where there is no eaves but a gable. */
function edgeOf(s: Stretch, roof: Rooftop, n: Spot): number | null {
	const heights = [0.25, 0.5, 0.75].map((t) =>
		roof.at(s.ax + (s.bx - s.ax) * t + n[0] * OVER, s.az + (s.bz - s.az) * t + n[2] * OVER)
	);
	const [a, b, c] = heights;
	if (a == null || b == null || c == null) return null;
	return Math.max(a, b, c) - Math.min(a, b, c) < 0.1 && b < 0 ? b : null;
}

/** Where the mouldings of two walls meet, per metre out from the corner. */
function mitre(n: Spot, other: Spot | undefined): Spot {
	if (!other) return n;
	const c = n[0] * other[0] + n[2] * other[2];
	if (c < -0.4) return n;
	return [(n[0] + other[0]) / (1 + c), 0, (n[2] + other[2]) / (1 + c)];
}

type Eave = { s: Stretch; n: Spot; edge: number | null };

function cornice(soup: Soup, h: House, eaves: Eave[]): void {
	const lighter = h.wall.map((v) => v + (226 - v) * 0.4) as unknown as Skin['rgb'];
	const stone = bare(STUFF.trim, h.seed, lighter);
	const copper = pick(h.seed, 41) < 0.55;
	const zinc = bare(STUFF.metal, h.seed, copper ? [104, 82, 66] : [128, 132, 134]);
	const shape =
		h.style === 'rich' || h.style === 'plain' || h.style === 'solemn' ? MOULDED : SIMPLE;
	eaves.forEach(({ s, n, edge }, i) => {
		if (edge === null || s.cover > h.eaves - 1) return;
		const count = eaves.length;
		const beside = (k: number) => {
			const e = eaves[(i + k + count) % count]!;
			return e.edge === null ? undefined : e.n;
		};
		const [from, to] = [mitre(n, beside(-1)), mitre(n, beside(1))];
		const top = h.base + h.eaves + edge;
		const spot = (end: 0 | 1, out: number, y: number): Spot => {
			const m = end ? to : from;
			return [(end ? s.bx : s.ax) + m[0] * out, top + y, (end ? s.bz : s.az) + m[2] * out];
		};
		const strip = (p: readonly [number, number], q: readonly [number, number], skin: Skin) => {
			const way: Spot = [n[0] * (q[1] - p[1]), -(q[0] - p[0]), n[2] * (q[1] - p[1])];
			face(soup, [spot(0, ...p), spot(1, ...p), spot(1, ...q), spot(0, ...q)], way, skin, [
				[0, 0],
				[s.length, 0],
				[s.length, q[1] - p[1]],
				[0, q[1] - p[1]]
			]);
		};
		for (let k = 1; k < shape.length; k++) strip(shape[k - 1]!, shape[k]!, stone);
		strip([0.4, -0.1], [0.56, -0.12], zinc);
		strip([0.56, -0.12], [0.6, 0.03], zinc);
	});
}

const CLOTH: Skin['rgb'][] = [
	[142, 44, 40],
	[38, 78, 58],
	[222, 210, 184],
	[44, 58, 88],
	[178, 132, 60]
];

/** Awnings over some of the shops, unit by unit as the shader lays them out. */
function awnings(soup: Soup, h: House, f: Front): void {
	const { grid } = f;
	if (!grid.shops || h.style === 'glass' || f.length < 3) return;
	const seed = Math.floor(h.seed * 255);
	const house = dice(seed, 1, 5);
	const units = Math.max(Math.floor((f.length - 0.6) / (3.7 + house[0] * 1.3) + 0.5), 1);
	const wide = (f.length - 0.6) / units;
	const s: Stretch = { ...f.stretches[0]!, length: f.stretches[0]!.length };
	if (f.stretches.length > 1) return;
	const axes = new Axes(s, h.base + h.bottom);
	for (let c = 0; c < units; c++) {
		const shop = Math.floor((c + Math.floor(house[1] * 3)) / 3);
		if (dice(seed, shop, 53)[0] > 0.3) continue;
		const tone = CLOTH[Math.floor(dice(seed, shop, 53)[1] * CLOTH.length)]!;
		const skin = bare(STUFF.cloth, dice(seed, shop, 53)[2], tone);
		const [u0, u1] = [0.3 + c * wide + 0.12, 0.3 + (c + 1) * wide - 0.12];
		const [high, low, out] = [grid.ground - 0.95, grid.ground - 1.45, 1.25];
		const at = [
			[u0, 0],
			[u1, 0],
			[u1, 1],
			[u0, 1]
		] as const;
		const sheet = [
			axes.at(u0, high, 0.03),
			axes.at(u1, high, 0.03),
			axes.at(u1, low, out),
			axes.at(u0, low, out)
		];
		face(soup, sheet, [0, 1, 0], skin, at);
		face(soup, sheet, [0, -1, 0], skin, at);
		const flap = [
			axes.at(u0, low, out),
			axes.at(u1, low, out),
			axes.at(u1, low - 0.22, out),
			axes.at(u0, low - 0.22, out)
		];
		face(soup, flap, axes.n, skin, at);
		face(soup, flap, axes.way(0, 0, -1), skin, at);
	}
}

export function trim(soup: Soup, h: House, roof: Rooftop): void {
	if (h.cover !== 'deck' && h.style !== 'glass')
		for (const ring of h.rings)
			cornice(
				soup,
				h,
				ring.map((s): Eave => {
					const n = new Axes(s, 0).n;
					return { s, n, edge: s.length < 0.3 ? null : edgeOf(s, roof, n) };
				})
			);
	for (const f of frontsOf(h)) {
		awnings(soup, h, f);
		oriel(soup, h, f);
	}
}
