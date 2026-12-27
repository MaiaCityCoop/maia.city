// What stands on the roofs: dormers over the windows below them, chimneys near the ridge, roof
// windows, and the machines on flat decks.
import { STYLES } from './styles';
import { Axes, box, face, type Spot } from './frame';
import { chimneysOn, decksOn, type Matter, type Thing, topOf } from './furniture';
import { pick, type House } from './houses';
import { type Front, frontsOf } from './layout';
import type { Rooftop } from './rooftop';
import { bare, type Skin, type Soup, STUFF } from './soup';

const WIDE = 0.66;
const HIGH = 1.45;

type Slope = { axes: Axes; pitch: number; back: number };

/** The slope over a front, if it is one plane and the dormer's whole foot rests on it. */
function slopeAt(
	h: House,
	axes: Axes,
	roof: Rooftop,
	[u, back, half = WIDE]: readonly [u: number, back: number, half?: number],
	pane = false
): Slope | null {
	const near = axes.at(u, 0, -0.4);
	const far = axes.at(u, 0, -back);
	const [a, b] = [roof.at(near[0], near[2]), roof.at(far[0], far[2])];
	if (a === null || b === null) return null;
	const pitch = (b - a) / (back - 0.4);
	// A pane lies in almost any slope; a dormer needs one it can stand out of.
	if (pitch < (pane ? 0.14 : 0.55) || pitch > 1.35) return null;
	const deep = pane ? 1.2 : HIGH / pitch;
	const foot = [
		[u - half - 0.25, back],
		[u + half + 0.25, back],
		[u - half - 0.25, back + deep],
		[u + half + 0.25, back + deep]
	].map(([x, d]): Spot => {
		const [px, , pz] = axes.at(x!, 0, -d!);
		return [px, a + (d! - 0.4) * pitch, pz];
	});
	return roof.even(foot) && a + (back + deep) * pitch < h.top - h.eaves + 0.2
		? { axes, pitch, back }
		: null;
}

/** Half its width, in how many panes its front is cut, and what lies on it. */
type Shape = { half: number; panes: number; lid: 'gable' | 'sheet' | 'slope' };
/** Metres a lid climbs in one metre: nearly level under sheet, steeper where tiles lie on it. */
const CLIMB = { sheet: 0.06, slope: 0.3 } as const;
/** How high a small gable stands over its window. */
const PEAK = 0.62;
const SHAPES: readonly Shape[] = [
	{ half: WIDE, panes: 1, lid: 'gable' },
	{ half: WIDE, panes: 1, lid: 'sheet' },
	{ half: 0.95, panes: 2, lid: 'sheet' },
	{ half: 1.3, panes: 2, lid: 'slope' },
	{ half: 0.8, panes: 1, lid: 'slope' }
];

/** How far behind its front a lid meets the roof; it climbs, but never beyond the ridge. */
function reachOf(h: House, { pitch, back }: Slope, lid: Shape['lid']): number {
	if (lid === 'gable') return (HIGH + PEAK) / pitch;
	const deep = HIGH / pitch;
	const climb = CLIMB[lid];
	const room = Math.max((h.top - h.eaves) / pitch - back - deep - 0.3, 0.1);
	return deep + Math.min(Math.max((climb * deep) / (pitch - climb), 0.1), room);
}

type Laid = { soup: Soup; h: House; slope: Slope; u: number; shape: Shape };

function dormer({ soup, h, slope, u, shape }: Laid): void {
	const { axes, pitch, back } = slope;
	const y0 = back * pitch;
	const deep = HIGH / pitch;
	const metal = bare(STUFF.metal, h.seed, pick(h.seed, 43) < 0.6 ? [104, 84, 70] : [112, 116, 118]);
	const wide = 2 * shape.half;
	const front: Skin = {
		...bare(STYLES.indexOf('rebuilt'), h.seed, h.wall),
		size: [wide, HIGH, 0, wide / shape.panes],
		rows: [shape.panes, 0, HIGH + 0.02, HIGH],
		pane: [0.42, 0.5, 0.25, 0.08],
		flags: 0
	};
	const [l, r] = [u - shape.half, u + shape.half];
	const at = (x: number, y: number, d: number) => axes.at(x, y0 + y, -back - d);
	face(soup, [at(l, 0, 0), at(r, 0, 0), at(r, HIGH, 0), at(l, HIGH, 0)], axes.n, front, [
		[0, 0],
		[wide, 0],
		[wide, HIGH],
		[0, HIGH]
	]);
	for (const [x, way] of [
		[l, -1],
		[r, 1]
	] as const)
		face(soup, [at(x, 0, 0), at(x, HIGH, 0), at(x, HIGH, deep)], axes.way(way, 0, 0), metal);
	const cover = h.cover === 'tile' ? STUFF.tile : STUFF[h.cover];
	const tiles = bare(cover, h.seed, h.roof);
	if (shape.lid === 'gable') gabled({ soup, h, slope, u, shape }, front, tiles);
	else leaning({ soup, h, slope, u, shape }, shape.lid === 'sheet' ? metal : tiles, metal);
}

/** A lid that leans to the front. */
function leaning({ soup, h, slope, u, shape }: Laid, cover: Skin, rim: Skin): void {
	const { axes, pitch, back } = slope;
	const lip = 0.14;
	const [l, r] = [u - shape.half - lip, u + shape.half + lip];
	const at = (x: number, y: number, d: number) => axes.at(x, back * pitch + y, -back - d);
	const end = reachOf(h, slope, shape.lid);
	const top = end * pitch;
	const low = HIGH - lip * (shape.lid === 'sheet' ? CLIMB.sheet : CLIMB.slope);
	const lid = [at(l, low, -lip), at(r, low, -lip), at(r, top, end), at(l, top, end)];
	face(soup, lid, [0, 1, 0], cover);
	const board = [
		at(l, low - 0.1, -lip),
		at(r, low - 0.1, -lip),
		at(r, low, -lip),
		at(l, low, -lip)
	];
	face(soup, board, axes.n, rim);
}

function gabled({ soup, slope, u, shape }: Laid, front: Skin, tiles: Skin): void {
	const { axes, pitch, back } = slope;
	const [l, r] = [u - shape.half, u + shape.half];
	const at = (x: number, y: number, d: number) => axes.at(x, back * pitch + y, -back - d);
	const [lip, top] = [0.14, PEAK];
	const end = (HIGH + top) / pitch;
	face(soup, [at(l, HIGH, 0), at(r, HIGH, 0), at(u, HIGH + top, 0)], axes.n, {
		...front,
		rows: [0, 0, 0, 0]
	});
	for (const [x, way] of [
		[l - lip, -1],
		[r + lip, 1]
	] as const) {
		const low = HIGH - lip * (top / shape.half);
		const side = [
			at(x, low, -lip),
			at(u, HIGH + top, -lip),
			at(u, HIGH + top, end),
			at(x, low, low / pitch)
		];
		face(soup, side, axes.way(way, 0.8, 0), tiles);
	}
}

/** How many found their place. */
function dormers(soup: Soup, h: House, f: Front, roof: Rooftop): number {
	const { grid } = f;
	if (grid.columns < 2 || f.cover > 5) return 0;
	let built = 0;
	// The slope itself says whether a front of several stretches is straight enough for a row.
	const s = f.stretches[0]!;
	const axes = new Axes(s, h.base + h.eaves);
	const shape = SHAPES[Math.floor(pick(h.seed, 32) * SHAPES.length)]!;
	const tight = grid.bay < 2 * shape.half + 1 || pick(h.seed, 31) < 0.55;
	const every = tight ? 2 : 1;
	const back = 0.9 + pick(h.seed, 33) * 0.5;
	const odd = grid.columns % every ? 0 : Math.floor(pick(h.seed, 34) * every);
	for (let c = odd; c < grid.columns; c += every) {
		const u = grid.margin + grid.bay * (c + 0.5);
		// Nobody built them all: here a flat was never finished, there a roof window does.
		if (pick(h.seed, 400 + c) < 0.14) continue;
		const slope = slopeAt(h, axes, roof, [u, back, shape.half]);
		if (!slope) continue;
		// Where the end wall runs aslant, the lid's far corners could reach over it.
		const behind = -back - reachOf(h, slope, shape.lid);
		const corners = [u - shape.half - 0.3, u + shape.half + 0.3].map((x) => axes.at(x, 0, behind));
		if (corners.some(([x, , z]) => roof.at(x, z) === null)) continue;
		dormer({ soup, h, slope, u, shape });
		built++;
	}
	return built;
}

/**
 * Roof windows lie in the slope, a frame and a pane. Half the houses had one roofer who set them
 * all in one straight row over the eaves, the others got them one by one over the years.
 */
function skylights(soup: Soup, h: House, f: Front, roof: Rooftop): void {
	const { grid } = f;
	const axes = new Axes(f.stretches[0]!, h.base + h.eaves);
	const skin = bare(STUFF.skylight, h.seed, [70, 74, 78]);
	const row = pick(h.seed, 35) < 0.5;
	const share = row ? 0.86 : 0.42;
	const columns = Math.max(Math.round(f.length / grid.bay) - 1, 1);
	const margin = (f.length - columns * grid.bay) / 2;
	for (let c = 0; c < columns; c++) {
		if (pick(h.seed, 60 + c) > share) continue;
		const u = margin + grid.bay * (c + 0.5);
		const wanted = 1.4 + pick(h.seed, 80 + (row ? 0 : c % 3)) * 1.6;
		const slope = [wanted, 1.2, 2.2, 3.4].reduce<Slope | null>(
			(found, back) => found ?? slopeAt(h, axes, roof, [u, back, 0.3], true),
			null
		);
		if (!slope) continue;
		const { back, pitch } = slope;
		const at = (x: number, d: number) =>
			axes.at(u + x, (back + d) * pitch + 0.07, -back - d + 0.05);
		face(
			soup,
			[at(-0.42, 0), at(0.42, 0), at(0.42, 0.95), at(-0.42, 0.95)],
			axes.way(0, 1, pitch),
			skin,
			[
				[0, 0],
				[0.84, 0],
				[0.84, 1.3],
				[0, 1.3]
			]
		);
	}
}

const STUFFS: Record<Matter, number> = {
	brick: STUFF.bricks,
	plaster: STUFF.trim,
	metal: STUFF.metal,
	panel: STUFF.metal,
	dome: STUFF.metal,
	wood: STUFF.trim
};

function stand(soup: Soup, h: House, t: Thing): void {
	const skin = bare(STUFFS[t.matter], h.seed, t.rgb);
	const { at, along, half, high } = t;
	if (t.matter === 'panel') {
		// A row of panels: a dark face that leans back, and the frame behind it.
		const [n, rise] = [[along[2], 0, -along[0]] as const, 2 * half[1] * Math.sin(t.lean ?? 0)];
		const spot = (a: number, b: number, y: number): Spot => [
			at[0] + along[0] * half[0] * a + n[0] * half[1] * b,
			at[1] + 0.15 + y,
			at[2] + along[2] * half[0] * a + n[2] * half[1] * b
		];
		face(
			soup,
			[spot(-1, -1, 0), spot(1, -1, 0), spot(1, 1, rise), spot(-1, 1, rise)],
			[-n[0] * 0.3, 1, -n[2] * 0.3],
			skin
		);
		return;
	}
	const plain = t.matter !== 'brick' && (t.matter !== 'plaster' || half[1] > 0.5);
	const cap = bare(STUFF.trim, h.seed, [104, 97, 88]);
	box(soup, at, along, half, high, skin, plain ? skin : cap);
	if (plain) return;
	// The mouths of the flues, black with soot, in one row along its top.
	const top: Spot = [at[0], at[1] + high, at[2]];
	const [a, b] = [half[0] - 0.12, 0.11];
	const mouth = (i: number, j: number): Spot => [
		top[0] + along[0] * a * i - along[2] * b * j,
		top[1] + 0.04,
		top[2] + along[2] * a * i + along[0] * b * j
	];
	face(
		soup,
		[mouth(-1, -1), mouth(1, -1), mouth(1, 1), mouth(-1, 1)],
		[0, 1, 0],
		bare(STUFF.trim, h.seed, [30, 27, 25])
	);
}

/** Everything on one roof. `near` houses get dormers, the rest of the city chimneys only. */
export function crown(soup: Soup, h: House, roof: Rooftop, near: boolean): void {
	const size = Math.abs(h.rings[0]!.reduce((n, s) => n + s.ax * s.bz - s.bx * s.az, 0) / 2);
	if (h.bottom > 0 || size < 60) return;
	if (h.cover === 'deck') {
		if (near) for (const t of decksOn(h, roof, size)) stand(soup, h, t);
		return;
	}
	if (h.style === 'solemn' || h.style === 'shed' || roof.rise < 2.5) return;
	if (near) {
		const chance = pick(h.seed, 30);
		for (const f of frontsOf(h)) {
			if (f.facing === 'joined') {
				// Over a much lower neighbour the slope still has its windows.
				if (f.cover < h.eaves - 3) skylights(soup, h, f, roof);
				continue;
			}
			const yard = f.facing === 'yard';
			const built = roof.rise > 3.4 && chance < (yard ? 0.5 : 0.76) ? dormers(soup, h, f, roof) : 0;
			// Where no dormer fits, or none was ever paid for, panes lie in the slope.
			if (!built) skylights(soup, h, f, roof);
		}
	}
	const things = chimneysOn(h, roof, size);
	if (near) things.push(...topOf(h, roof, size));
	for (const t of things) stand(soup, h, t);
}
