// What code adds where no free photograph shows the Munich surface: the roof of plain tiles, the
// tone of each granite slab, the overlaps of gold leaf, the share of glass that dust covers. The
// skin of all of them stays photographed.
import { SIDE } from '../../engine/materials/names';
import { between, blur, dice, leanOf, make, means, noise, wrap, type Picture } from './picture';
import { evened, raw, type Skin } from './treat';

const TILE = { across: 10, rows: 12, metres: 1.8, arc: 0.24, thick: 0.013 };

type Tile = { col: number; row: number; u: number; down: number };
/** Which plain tile lies on top at a place, where on it (0 to 1 across) and how far above its own
 * lower edge, in rows. Every second row is moved by half a tile and the lower edge is an arc. */
function tileAt(x: number, y: number): Tile {
	const { across, rows, arc } = TILE;
	const v = (y / SIDE) * rows;
	const on = (row: number): Tile => {
		const sway = (dice(wrap(row, rows), 5) - 0.5) * 0.05;
		const u = (x / SIDE) * across + (wrap(row, 2) ? 0 : 0.5) + sway;
		const col = Math.floor(u);
		const at = u - col;
		const slip = (dice(wrap(col, across), wrap(row, rows), 3) - 0.5) * 0.07;
		const edge = row + 1 - 0.04 + slip - arc * Math.abs(2 * at - 1) ** 2.4;
		return { col: wrap(col, across), row: wrap(row, rows), u: at, down: edge - v };
	};
	for (let row = Math.floor(v) - 1; ; row++) {
		const tile = on(row);
		if (tile.down >= 0) return tile;
	}
}

/** The roof as heights in metres: each tile rises to its lower edge, sits a little askew and
 * leaves a narrow gap to its neighbours. */
function roofHeight(): Picture {
	return make(SIDE, 1, (x, y, out) => {
		const t = tileAt(x, y);
		const own = (n: number) => dice(t.col, t.row, n) - 0.5;
		const gap = Math.min(t.u, 1 - t.u) * (TILE.metres / TILE.across);
		const side = Math.min(1, gap / 0.004);
		const lip = Math.min(1, Math.max(0, t.down) / 0.03);
		const lie = TILE.thick * (1.9 - t.down * 0.95) + own(7) * 0.003;
		const skew = (t.u - 0.5) * own(8) * 0.006 + (1 - (2 * t.u - 1) ** 2) * own(9) * 0.004;
		out[0] = (lie + skew) * (0.86 + 0.14 * lip) - (1 - side) * 0.006;
	});
}

/** Tone of one tile: most alike, some burnt dark, some young and bright. */
function tone(t: Tile): [number, number, number] {
	const [a, b] = [dice(t.col, t.row, 11), dice(t.col, t.row, 12)];
	const light = a < 0.1 ? 0.62 + b * 0.15 : a > 0.93 ? 1.28 : 0.86 + b * 0.28;
	const warm = 1 + (dice(t.col, t.row, 13) - 0.5) * 0.22;
	return [light * Math.sqrt(warm), light, light / warm];
}

function tiles(clay: Skin): Skin {
	const height = roofHeight();
	const around = blur(height, 9);
	const skin = evened(clay.colour, 1);
	const mean = means(skin);
	/** Every tile shows another piece of the photographed clay, 30 cm of it. */
	const piece = (t: Tile) =>
		[
			(dice(t.col, t.row, 21) + t.u * 0.16) * SIDE,
			(dice(t.col, t.row, 22) - t.down * 0.14) * SIDE
		] as const;
	const colour = make(SIDE, 3, (x, y, out) => {
		const t = tileAt(x, y);
		const own = tone(t);
		const [px, py] = piece(t);
		const hidden = Math.max(0, around.v[y * SIDE + x]! - height.v[y * SIDE + x]!);
		const shade = 1 / (1 + (hidden / 0.0035) ** 1.5);
		// Moss and soot gather where water leaves the tile and in the shadow of the one above.
		const wet = noise(x, y, SIDE, 6, 4, 31) * (1.15 - Math.min(1, t.down));
		const soot = 1 - 0.45 * Math.max(0, Math.min(1, (wet - 0.35) * 2.6));
		for (let c = 0; c < 3; c++) {
			const grain = Math.max(0.2, between(skin, px, py, c) / mean[c]!);
			out[c] = 0.2 * own[c]! * grain ** 1.15 * shade * (c === 0 ? soot : 0.2 + 0.8 * soot);
		}
	});
	const lean = leanOf(height, TILE.metres);
	const rough = make(SIDE, 1, (x, y, out) => {
		const [px, py] = piece(tileAt(x, y));
		out[0] = between(clay.rough, px, py);
		const i = (y * SIDE + x) * 2;
		for (const c of [0, 1]) lean.v[i + c] = lean.v[i + c]! + between(clay.lean, px, py, c) * 0.7;
	});
	return { colour, lean, rough, height };
}

/** Granite in the photographed joints, every slab from another block. */
async function slabs(paving: Skin): Promise<Skin> {
	const stone = await raw('granite');
	const grain = evened(stone.colour, 1);
	const mean = means(grain)[1]!;
	const colour = make(SIDE, 3, (x, y, out) => {
		const row = Math.floor((y / SIDE) * 6);
		const col = Math.floor((x / SIDE) * 3 + (row % 2 ? 0 : 0.5)) % 3;
		const light = 0.84 + dice(col, row, 41) * 0.32;
		const warm = 1 + (dice(col, row, 42) - 0.5) * 0.1;
		const speck = between(grain, x * 2 + dice(col, row, 43) * SIDE, y * 2, 1) / mean;
		const i = (y * SIDE + x) * 3;
		for (let c = 0; c < 3; c++)
			out[c] = paving.colour.v[i + c]! * light * warm ** (1 - c) * (0.55 + 0.45 * speck);
	});
	return { ...paving, colour };
}

/** Gold leaf comes in squares of 8 cm that overlap by a finger's breadth and tear a little. */
function leaf(metal: Skin): Skin {
	const count = 10;
	const at = (x: number, y: number) => {
		const [u, v] = [(x / SIDE) * count, (y / SIDE) * count];
		const tear = (noise(x, y, SIDE, 48, 3, 51) - 0.5) * 0.1;
		const row = Math.floor(v + tear);
		const across = u + tear + dice(wrap(row, count), 52);
		const col = Math.floor(across);
		return { col: wrap(col, count), row: wrap(row, count), u: across - col, v: v + tear - row };
	};
	const height = make(SIDE, 1, (x, y, out) => {
		const l = at(x, y);
		const crease = noise(x, y, SIDE, 40, 4, 53);
		out[0] = (l.u < 0.07 || l.v < 0.07 ? 0.00012 : 0) + crease * 0.0009;
	});
	const colour = make(SIDE, 3, (x, y, out) => {
		const l = at(x, y);
		const own = 0.95 + dice(l.col, l.row, 54) * 0.1;
		const twice = l.u < 0.07 || l.v < 0.07 ? 1.025 : 1;
		const i = (y * SIDE + x) * 3;
		// Where the leaf is thin the red bole under it shines through.
		const thin = Math.max(0, noise(x, y, SIDE, 14, 5, 55) - 0.6) * 1.6;
		for (let c = 0; c < 3; c++)
			out[c] = metal.colour.v[i + c]! * own * twice * (1 - thin * [0.35, 0.7, 0.8][c]!);
	});
	const lean = leanOf(height, 0.8);
	lean.v.forEach((v, i) => (lean.v[i] = v + metal.lean.v[i]!));
	return { ...metal, colour, lean, height };
}

/** Rain draws stains out into long runs; the photographed sheet lay flat and kept its drops. */
function runs(sheet: Skin): Skin {
	const drawn = (p: Picture) =>
		make(SIDE, p.of, (x, y, out) => {
			// Four times as long; the last third fades into the start, so the picture fits itself.
			const back = Math.max(0, (y / SIDE - 0.66) / 0.34);
			const sway = (noise(x, y, SIDE, 5, 2, 61) - 0.5) * 24;
			for (let c = 0; c < p.of; c++) {
				const long =
					between(p, x + sway, y / 4, c) * (1 - back) +
					between(p, x + sway, (y - SIDE) / 4, c) * back;
				out[c] = long * 0.75 + p.v[(y * SIDE + x) * p.of + c]! * 0.25;
			}
		});
	return { ...sheet, colour: drawn(sheet.colour), rough: drawn(sheet.rough) };
}

/** Tufa is lime that grew round moss: a photographed block, and the holes the moss left. */
function pores(stone: Skin): Skin {
	const hole = make(SIDE, 1, (x, y, out) => {
		const wide = noise(x, y, SIDE, 9, 3, 71);
		const fine = noise(x, y * 2, SIDE, 64, 2, 72) * 0.75 + noise(x, y, SIDE, 128, 2, 73) * 0.25;
		out[0] = Math.max(0, Math.min(1, (fine - 0.74 + (wide - 0.5) * 0.4) * 7));
	});
	const soft = blur(hole, 1);
	const height = { ...soft, v: soft.v.map((h) => 0.012 * (1 - h)) };
	const lean = leanOf(height, 2);
	lean.v.forEach((v, i) => (lean.v[i] = v * 0.8 + stone.lean.v[i]!));
	const colour = { ...stone.colour, v: stone.colour.v.slice() };
	colour.v.forEach((v, i) => (colour.v[i] = v * (1 - 0.72 * soft.v[Math.floor(i / 3)]!)));
	return { ...stone, colour, lean, height };
}

/** Dust on glass: its height map says how much of the pane it covers. */
function dirt(stains: Skin): Skin {
	const cover = evened(stains.height, 0.6);
	return { ...stains, height: blur(cover, 1), rough: cover };
}

export const GROWN = { tiles, slabs, leaf, runs, pores, dirt };
