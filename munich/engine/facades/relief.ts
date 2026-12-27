// What stands out of the walls by a hand's breadth: sills, hoods, bands and frames, pipes, railings
// and flower boxes. It lies exactly over what the shader draws there, and is only built for the
// houses around the eye, where one looks along a wall and sees its outline.
import { balconiesOf, HIGH, ironOf } from './balcony';
import { dice } from './dice';
import { Axes, face } from './frame';
import { cases } from './hang';
import { pick, type House } from './houses';
import { type Front, frontsOf } from './layout';
import { pipe, type Profile, rail, slab } from './moulding';
import { bare, type Skin, type Soup, STUFF } from './soup';

const linear = (v: number) => (v / 255) ** 2.2;
const byte = (v: number) => Math.round(Math.min(v, 1) ** (1 / 2.2) * 255);
type Rgb = [number, number, number];
/** Metres the eye may walk before this is built anew, and how far off it still shows. */
const MOVES = 15;
const SEEN = 74;

/** The colour of a house's mouldings, as `gTrim` in glsl/front.ts. */
function trimOf(h: House, house: readonly number[]): Rgb {
	const light = [0.72, 0.68, 0.6];
	const dark = [0.72, 0.7, 0.68];
	return h.wall.map((v, i) =>
		byte(house[2]! < 0.7 ? linear(v) * 0.38 + light[i]! * 0.62 : linear(v) * dark[i]!)
	) as Rgb;
}

const SILL: Profile = [
	[0, 0],
	[0.015, 0.13],
	[0.085, 0.15],
	[0.12, 0]
];
/** A sheet of zinc, as on every sill since the war. */
const SHEET: Profile = [
	[0.03, 0],
	[0.0, 0.075],
	[0.035, 0.08],
	[0.07, 0]
];
const HOOD: Profile = [
	[-0.06, 0],
	[0.0, 0.07],
	[0.03, 0.17],
	[0.1, 0.22],
	[0.16, 0]
];
const BAND: Profile = [
	[-0.02, 0],
	[0.02, 0.06],
	[0.08, 0.1],
	[0.15, 0.14],
	[0.22, 0]
];
const FINE: Profile = [
	[0, 0],
	[0.02, 0.05],
	[0.08, 0.07],
	[0.11, 0]
];

type Wall = { soup: Soup; axes: Axes; h: House; f: Front; house: number[]; stone: Skin };
/** One window: its middle along the wall and up, half its size, its column and storey. */
type Hole = { u: number; y: number; hx: number; hy: number; c: number; k: number };

/** The flat frame of plaster around a window, three centimetres proud of the wall. */
function framed({ soup, axes, stone }: Wall, { u, y, hx, hy }: Hole, wide: number): void {
	const OUT = 0.035;
	const [x0, x1, y0, y1] = [u - hx, u + hx, y - hy, y + hy];
	for (const [a, b] of [
		[x0 - wide, x0],
		[x1, x1 + wide]
	] as const)
		slab(soup, axes, [a, b], [y0, y1], [0, OUT], stone);
	slab(soup, axes, [x0 - wide, x1 + wide], [y1, y1 + wide], [0, OUT], stone);
}

/** The best floor's little roofs, pointed and round in turn: a bent rail over the straight hood. */
function gable({ soup, axes, stone, house }: Wall, { u, y, hx, hy, c }: Hole): void {
	const half = hx + 0.3;
	const pointed = c % 2 < 0.5 || house[2]! < 0.35;
	const steps = pointed ? 2 : 8;
	const at = (i: number): [number, number] => {
		const x = -half + (2 * half * i) / steps;
		const line = pointed
			? 0.42 * (1 - Math.abs(x) / half)
			: Math.sqrt(Math.max(1 - (x / (hx + 0.36)) ** 2, 0)) * 0.62 - 0.27;
		return [u + x, y + hy + 0.44 + Math.max(line, 0.02)];
	};
	const OUT = 0.2;
	for (let i = 0; i < steps; i++) {
		const [[a, ya], [b, yb]] = [at(i), at(i + 1)];
		const spot = (x: number, h: number, o: number) => axes.at(x, h, o);
		const lean = -(yb - ya) / (b - a);
		const uv = [
			[a, 0],
			[b, 0],
			[b, OUT],
			[a, OUT]
		] as const;
		face(
			soup,
			[spot(a, ya, 0), spot(b, yb, 0), spot(b, yb, OUT), spot(a, ya, OUT)],
			axes.way(lean, 1, 0),
			stone,
			uv
		);
		face(
			soup,
			[
				spot(a, ya - 0.09, OUT - 0.03),
				spot(b, yb - 0.09, OUT - 0.03),
				spot(b, yb, OUT),
				spot(a, ya, OUT)
			],
			axes.way(0, -0.3, 1),
			stone,
			uv
		);
		face(
			soup,
			[
				spot(a, ya - 0.09, 0),
				spot(b, yb - 0.09, 0),
				spot(b, yb - 0.09, OUT - 0.03),
				spot(a, ya - 0.09, OUT - 0.03)
			],
			axes.way(-lean, -1, 0),
			stone,
			uv
		);
	}
}

/** Red and pink geraniums in a box on the sill, as Munich hangs them out from May on. */
function flowers({ soup, axes, h }: Wall, { u, y, hx, hy, c, k }: Hole): void {
	const box = bare(STUFF.metal, h.seed, [92, 66, 48]);
	const [y0, half] = [y - hy + 0.02, hx + 0.02];
	slab(soup, axes, [u - half, u + half], [y0, y0 + 0.16], [0.03, 0.22], box);
	const leaves = bare(STUFF.bloom, pick(h.seed, 90), [70, 92, 48]);
	const n = 7;
	const spot = (i: number, row: number) => {
		const wild = pick(h.seed, 300 + i * 7 + row * 31 + c * 3 + k * 13);
		const x = u - half - 0.06 + ((2 * half + 0.12) * i) / n;
		return row === 0
			? axes.at(x, y0 - 0.02 - wild * 0.16, 0.24 + wild * 0.05)
			: row === 1
				? axes.at(x, y0 + 0.2 + wild * 0.08, 0.32 + wild * 0.06)
				: axes.at(x, y0 + 0.27 + wild * 0.17, 0.06);
	};
	for (let i = 0; i < n; i++)
		for (let row = 0; row < 2; row++)
			face(
				soup,
				[spot(i, row), spot(i + 1, row), spot(i + 1, row + 1), spot(i, row + 1)],
				axes.way(0, row ? 1 : 0.2, 0.6),
				leaves,
				[
					[i * 0.2, row * 0.3],
					[i * 0.2 + 0.2, row * 0.3],
					[i * 0.2 + 0.2, row * 0.3 + 0.3],
					[i * 0.2, row * 0.3 + 0.3]
				]
			);
}

/** Bars before a tall window or around a balcony, between two rails. */
export function railing(
	soup: Soup,
	axes: Axes,
	u: readonly [number, number],
	y: readonly [number, number],
	out: number,
	skin: Skin
): void {
	for (const at of [y[0], y[1] - 0.04])
		slab(soup, axes, u, [at, at + 0.04], [out - 0.02, out + 0.02], skin);
	const n = Math.max(Math.round((u[1] - u[0]) / 0.115), 2);
	for (let i = 0; i <= n; i++) {
		const x = u[0] + ((u[1] - u[0]) * i) / n;
		// A bar is two faces that meet in front: round enough for a thumb's width.
		for (const way of [-1, 1])
			face(
				soup,
				[
					axes.at(x + way * 0.011, y[0], out - 0.011),
					axes.at(x, y[0], out + 0.011),
					axes.at(x, y[1], out + 0.011),
					axes.at(x + way * 0.011, y[1], out - 0.011)
				],
				axes.way(way, 0, 1),
				skin
			);
	}
}

/** Everything around one window, by the style of its house. */
function around(w: Wall, o: Hole): void {
	const { soup, axes, h, house, stone } = w;
	const rich = h.style === 'rich';
	const { u, y, hx, hy, c, k } = o;
	const over = rich || h.style === 'plain' ? 0.2 : 0.08;
	const zinc = h.style === 'rebuilt' || h.style === 'stone';
	const sill = zinc ? bare(STUFF.metal, h.seed, [176, 178, 176]) : stone;
	rail(
		soup,
		axes,
		[u - hx - over, u + hx + over],
		y - hy - (zinc ? 0.05 : 0.11),
		zinc ? SHEET : SILL,
		sill
	);
	if (h.style !== 'stone' && h.style !== 'brick')
		framed(w, o, rich ? 0.17 : over === 0.2 ? 0.12 : 0.07);
	if (rich) {
		const noble = k < 1.5 || (house[1]! > 0.6 && k < 2.5);
		if (noble || house[1]! > 0.4)
			rail(soup, axes, [u - hx - 0.3, u + hx + 0.3], y + hy + (noble ? 0.32 : 0.19), HOOD, stone);
		if (noble && house[0]! > 0.3) gable(w, o);
	}
	const [boxes, rails] = [pick(h.seed, 91), pick(h.seed, 92)];
	if (h.style !== 'stone' && boxes < 0.13 && k <= 3 && pick(h.seed, 400 + c * 5 + k * 29) < 0.72)
		flowers(w, o);
	else if (h.style === 'rebuilt' && rails < 0.22)
		railing(
			soup,
			axes,
			[u - hx - 0.06, u + hx + 0.06],
			[y - hy + 0.12, y - hy + 0.92],
			0.1,
			bare(STUFF.metal, h.seed, [44, 46, 48])
		);
}

/** Bands from end to end: over the ground floor, at every sill of a rich house, under its top. */
function bands(w: Wall, length: number): void {
	const { soup, axes, h, f, house, stone } = w;
	const { ground, storey, storeys, sill } = f.grid;
	if (storeys < 1) return;
	const u = [0, length] as const;
	const old = h.style === 'rich' || h.style === 'plain';
	if (old) rail(soup, axes, u, ground - 0.16, BAND, stone);
	else if (h.style === 'rebuilt' && house[1]! > 0.55)
		rail(soup, axes, u, ground - 0.1, FINE, stone);
	if (h.style !== 'rich') return;
	for (let k = 1; k <= storeys; k++) {
		const floor = ground + (k - 1) * storey;
		if (house[0]! > 0.45) rail(soup, axes, u, floor + sill - 0.13, FINE, stone);
		if (k > 1 && house[1]! > 0.5) rail(soup, axes, u, floor - 0.08, FINE, stone);
	}
}

function downpipe(w: Wall): void {
	const { soup, axes, h, house } = w;
	const zinc = bare(STUFF.metal, h.seed, house[2]! < 0.5 ? [112, 97, 84] : [148, 150, 152]);
	const high = h.eaves - h.bottom;
	pipe(soup, axes, 0.22, [0.0, high - 0.2], 0.09, 0.055, zinc);
	for (let y = 2.2; y < high - 1; y += 2.6)
		slab(soup, axes, [0.145, 0.295], [y, y + 0.05], [0, 0.155], zinc);
}

/** One house's sides that can be seen from around `eye`. */
export function relief(soup: Soup, h: House, eye: { x: number; z: number }): void {
	if (h.style === 'glass' || h.style === 'solemn' || h.style === 'shed' || h.bottom > 0) return;
	const seed = Math.floor(h.seed * 255);
	const house = dice(seed, 1, 5);
	const stone = bare(STUFF.trim, h.seed, trimOf(h, house));
	for (const f of frontsOf(h)) {
		if (f.facing === 'joined' || f.cover > 1) continue;
		const { grid } = f;
		let from = 0;
		for (const s of f.stretches) {
			const axes = new Axes(s, h.base + h.bottom);
			const w: Wall = { soup, axes, h, f, house, stone };
			from += s.length;
			// From behind the wall, or farther off than a sill is worth: nothing.
			const [dx, dz] = [eye.x - s.ax, eye.z - s.az];
			const [out, along] = [dx * axes.n[0] + dz * axes.n[2], dx * axes.t[0] + dz * axes.t[2]];
			if (out < -MOVES || Math.hypot(out, Math.max(-along, along - s.length, 0)) > SEEN) continue;
			if (s === f.stretches[0] && f.length > 7 && h.style !== 'stone' && h.style !== 'brick')
				downpipe(w);
			if (f.facing !== 'yard') bands(w, s.length);
			for (const b of balconiesOf(h, f).filter((b) => b.bars)) {
				railing(soup, axes, b.u, [b.y + 0.06, b.y + HIGH - 0.03], b.out, ironOf(h));
			}
			if (grid.shops) cases(soup, axes, h, f, from - s.length, s.length);
			for (let c = 0; c < grid.columns; c++) {
				const u = grid.margin + (c + 0.5) * grid.bay - from + s.length;
				if (u - grid.window[0] < 0 || u + grid.window[0] > s.length) continue;
				for (let k = Math.max(grid.first, 1); k <= grid.storeys; k++) {
					const y = grid.ground + (k - 1) * grid.storey + grid.sill + grid.window[1];
					around(w, { u, y, hx: grid.window[0], hy: grid.window[1], c, k });
				}
			}
		}
	}
}
