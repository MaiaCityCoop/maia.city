import { roundedPoly } from './hex';

// I-364: the landing's social links as tiles of its hex grid. Five cells, low-high-low-high-low
// (YouTube, TikTok, Instagram, X, LinkedIn): Instagram on the base row with YouTube and LinkedIn.
// Each cell is [column, row] from the middle column's base cell; odd columns sit half a row lower
// on the grid, so the middle column must land on an even one. The box, every tile's place in it
// and the snapping anchor follow from the cells: change the cells and the rest moves with them.

export const SOCIAL_CELLS: readonly (readonly [number, number])[] = [
	[-2, 0],
	[-1, -0.5],
	[0, 0],
	[1, -0.5],
	[2, 0]
];
const BASE_ROW = 0;
const TOP_ROW = Math.min(...SOCIAL_CELLS.map((c) => c[1]));
const LEFT_COL = Math.min(...SOCIAL_CELLS.map((c) => c[0]));
const RIGHT_COL = Math.max(...SOCIAL_CELLS.map((c) => c[0]));

/** The socials' box and places on a grid of tiles r wide (corner radius), col apart, row tall. */
export function socialLayout(r: number, col: number, row: number) {
	return {
		width: (RIGHT_COL - LEFT_COL) * col + 2 * r,
		height: (BASE_ROW - TOP_ROW + 1) * row,
		left: (i: number) => (SOCIAL_CELLS[i][0] - LEFT_COL) * col,
		top: (i: number) => (SOCIAL_CELLS[i][1] - TOP_ROW) * row,
		/** The middle column's base cell centre, from the box's top left corner. */
		anchor: { x: -LEFT_COL * col + r, y: (BASE_ROW - TOP_ROW + 0.5) * row }
	};
}

/*
 * One hexagon grid for everything under the horizon: flat side down, R from centre to corner.
 * Neighbouring columns are 1.5 R apart and odd columns sit half a row lower. The grid is
 * anchored on the centre of the waitlist button, and the social links snap onto its cells.
 */
export const R = 32;
export const ROW = Math.sqrt(3) * R; // one row: the height of a tile
export const COL = 1.5 * R;
export const GAP = 2.5;
const r = R - GAP; // a tile's drawn corner radius, leaving a gap to its neighbours
/** A tile, centred on 0 0. */
export const tilePath = roundedPoly(
	[0, 1, 2, 3, 4, 5].map((i) => [r * Math.cos((Math.PI / 3) * i), r * Math.sin((Math.PI / 3) * i)]),
	6
);
export const social = socialLayout(R, COL, ROW);
