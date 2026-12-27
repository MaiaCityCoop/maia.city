// What hangs out over the pavement from a shop: its awning, let down or rolled in, a roof of glass
// and metal, and the sign that reads from down the street.
import { Axes, face, type Spot } from './frame';
import type { House } from './houses';
import type { Front } from './layout';
import { rail, slab } from './moulding';
import { type Shop, shopsOf } from './shops';
import { bare, type Skin, type Soup, STUFF } from './soup';

const CLOTH: Skin['rgb'][] = [
	[142, 44, 40],
	[38, 78, 58],
	[222, 210, 184],
	[44, 58, 88],
	[178, 132, 60],
	[70, 68, 66],
	[226, 222, 212]
];
type Rgb = Skin['rgb'];
const DARK: Rgb = [44, 45, 48];

/** Nothing hangs over the piers between two shops. */
const inset = (s: Shop) => Math.max(s.stand, 0.14);
const caseOf = (s: Shop): Rgb => (s.f[2] < 0.5 ? [206, 204, 198] : [64, 66, 70]);

/** Rolled in, an awning is a case under the sign; that is only seen from near by. */
export function cases(
	soup: Soup,
	axes: Axes,
	h: House,
	f: Front,
	from: number,
	length: number
): void {
	for (const s of shopsOf(h, f)) {
		const [u0, u1] = [s.from - from + inset(s), s.to - from - inset(s)];
		if (hangs(s) !== 'case' || u0 < 0 || u1 > length) continue;
		const y = f.grid.ground - 1.1;
		slab(soup, axes, [u0, u1], [y, y + 0.18], [0, 0.17], bare(STUFF.metal, 0.3, caseOf(s)));
	}
}

type Over = 'roof' | 'awning' | 'case' | 'nothing';
/** What a shop has against rain and sun. */
const hangs = (s: Shop): Over =>
	s.make === 1 && s.f[1] < 0.35 && s.to - s.from < 10
		? 'roof'
		: s.f[0] < 0.27
			? 'awning'
			: s.f[0] < 0.6
				? 'case'
				: 'nothing';

function awning(soup: Soup, axes: Axes, ground: number, s: Shop): void {
	const [u0, u1] = [s.from + inset(s), s.to - inset(s)];
	const high = ground - 0.93;
	const box = bare(STUFF.metal, 0.3, caseOf(s));
	const skin = bare(STUFF.cloth, s.f[2], CLOTH[Math.floor(s.f[1] * CLOTH.length)]!);
	const [low, out] = [high - 0.5 - 0.15 * s.e[2], 1.1 + 0.5 * s.e[1]];
	const uv = (y0: number, y1: number) =>
		[
			[u0, y0],
			[u1, y0],
			[u1, y1],
			[u0, y1]
		] as const;
	const sheet = [
		axes.at(u0, high, 0.03),
		axes.at(u1, high, 0.03),
		axes.at(u1, low, out),
		axes.at(u0, low, out)
	];
	const flap = [
		axes.at(u0, low, out),
		axes.at(u1, low, out),
		axes.at(u1, low - 0.2, out + 0.01),
		axes.at(u0, low - 0.2, out + 0.01)
	];
	for (const way of [1, -1]) {
		face(soup, sheet, [0, way, 0], skin, uv(0, 1));
		face(soup, flap, axes.way(0, 0, way), skin, uv(0, 1));
	}
	// The arms that hold it, under both ends.
	for (const u of [u0 + 0.15, u1 - 0.15])
		face(
			soup,
			[
				axes.at(u, high - 0.42, 0.02),
				axes.at(u, high - 0.38, 0.02),
				axes.at(u, low - 0.01, out - 0.04),
				axes.at(u, low - 0.05, out - 0.04)
			],
			axes.way(1, 0, 0),
			box
		);
}

function canopy(soup: Soup, axes: Axes, ground: number, s: Shop): void {
	const y = ground - 0.98;
	const metal = bare(STUFF.metal, 0.5, s.f[2] < 0.35 ? DARK : [178, 180, 180]);
	rail(
		soup,
		axes,
		[s.from + inset(s), s.to - inset(s)],
		y,
		[
			[0, 0],
			[0, 1.15],
			[0.11, 1.15],
			[0.16, 0]
		],
		metal
	);
}

/** Two faces of a hanging sign, its text the shop's own name, and the bracket it hangs on. */
function blade(soup: Soup, axes: Axes, ground: number, s: Shop): void {
	const tall = s.e[1] < 0.3;
	const [wide, high] = tall ? [0.62, 2.1] : s.e[1] < 0.65 ? [0.95, 0.5] : [0.74, 0.74];
	const u = s.from + (s.e[2] < 0.5 ? 0.12 : s.to - s.from - 0.12);
	const y0 = ground + (tall ? 0.15 : -0.32 + 0.3 * s.d[0]);
	const [near, far, thick] = [0.16, 0.16 + wide, 0.045];
	const paint: Rgb =
		s.d[2] < 0.3
			? [238, 235, 226]
			: s.d[2] < 0.5
				? [28, 30, 34]
				: s.d[2] < 0.64
					? [128, 34, 30]
					: s.d[2] < 0.8
						? [30, 62, 50]
						: [30, 52, 96];
	const board = {
		...bare(STUFF.board, (s.sells + 0.5) / 255, paint),
		size: [wide, high, 0, 0] as const
	};
	const metal = bare(STUFF.metal, 0.5, DARK);
	for (const way of [-1, 1] as const) {
		const at = (o: number, y: number): Spot => axes.at(u + way * thick, y, o);
		// The text starts at the wall on one side and at the free end on the other.
		const x = (o: number) => (way > 0 ? o - near : far - o);
		const spots = [at(near, y0), at(far, y0), at(far, y0 + high), at(near, y0 + high)];
		face(soup, spots, axes.way(way, 0, 0), board, [
			[x(near), 0],
			[x(far), 0],
			[x(far), high],
			[x(near), high]
		]);
	}
	const flat = (y: readonly [number, number], o: readonly [number, number], n: Spot) => {
		const at = (k: number, i: 0 | 1) => axes.at(u + k * thick, y[i], o[i]);
		face(soup, [at(-1, 0), at(1, 0), at(1, 1), at(-1, 1)], n, metal);
	};
	flat([y0, y0 + high], [far, far], axes.n);
	flat([y0, y0], [near, far], axes.way(0, -1, 0));
	// The bracket: a flat iron from the wall, seen from both sides.
	const iron = [y0 + high - 0.12, y0 + high - 0.06] as const;
	for (const way of [-1, 1] as const)
		face(
			soup,
			[
				axes.at(u, iron[0], 0),
				axes.at(u, iron[0], near),
				axes.at(u, iron[1], near),
				axes.at(u, iron[1], 0)
			],
			axes.way(way, 0, 0),
			metal
		);
}

export function hangings(soup: Soup, h: House, f: Front): void {
	const { ground } = f.grid;
	const shops = shopsOf(h, f);
	if (h.style === 'shed') return;
	let from = 0;
	for (const s of f.stretches) {
		const axes = new Axes(s, h.base + h.bottom);
		for (const shop of shops) {
			// A shop round a bend keeps its glass; nothing straight could hang along it.
			const own = { ...shop, from: shop.from - from, to: shop.to - from };
			if (own.from < -0.05 || own.to > s.length + 0.05) continue;
			const over = hangs(shop);
			if (over === 'roof') canopy(soup, axes, ground, own);
			if (over === 'awning') awning(soup, axes, ground, own);
			if (shop.e[0] < 0.5 && f.facing === 'shops') blade(soup, axes, ground, own);
		}
		from += s.length;
	}
}
