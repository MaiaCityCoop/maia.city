// An oriel: one window's width of a front, some storeys high, pushed out over the pavement.
import { skinOf } from './bodies';
import { Axes, face, type Spot } from './frame';
import { type House, pick } from './houses';
import type { Front } from './layout';
import { trimOf } from './paint';
import { BEAT, floorAt } from './rhythm';
import { bare, type Skin, type Soup, STUFF } from './soup';

/** How far the slanted foot reaches down, how far the lid sticks out, how thick it is, how steep. */
const FOOT = 0.55;
const LIP = 0.1;
const LID = 0.14;
const RISE = 0.6;

/** Where it hangs: along the wall, up the wall, and how far out. */
type Place = { u: [number, number]; y: [number, number]; out: number };

function placeOf(h: House, { grid, facing, stretches }: Front): Place | null {
	const suits = h.style === 'rich' || h.style === 'plain';
	const seen = facing === 'street' || facing === 'shops';
	if (!suits || !seen || stretches.length > 1) return null;
	if (grid.columns < 3 || grid.storeys < 3 || grid.bay < 2.3) return null;
	if (pick(h.seed, 35) > 0.3) return null;
	// Where windows stand in pairs, the oriel takes in a whole pair.
	const two = grid.rhythm.beat === BEAT.pairs;
	if (two && grid.bay > 2.8) return null;
	const c = two ? 0 : pick(h.seed, 36) < 0.6 ? grid.columns >> 1 : 1;
	return {
		u: [grid.margin + (c + 0.06) * grid.bay, grid.margin + (c + (two ? 1.94 : 0.94)) * grid.bay],
		y: [grid.ground + FOOT + 0.16, floorAt(grid, grid.storeys) + 0.1],
		out: 0.55 + pick(h.seed, 37) * 0.3
	};
}

/** The two kinds of piece it is made of, laid down in the wall's own axes. */
function pieces(soup: Soup, axes: Axes, u: [number, number]) {
	/** A flat piece across the oriel, from one height and depth to another. */
	const across = (from: [number, number], to: [number, number], n: Spot, s: Skin, lip = 0) => {
		const [l, e] = [u[0] - lip, u[1] + lip];
		const at = [
			[l, from[0]],
			[e, from[0]],
			[e, to[0]],
			[l, to[0]]
		] as const;
		const spots = at.map(([x, high], i) => axes.at(x, high, i < 2 ? from[1] : to[1]));
		face(soup, spots, n, s, at);
	};
	/** An upright piece at one end, given as heights and depths. */
	const side = (end: 0 | 1, rim: (readonly [number, number])[], s: Skin, lip = 0) => {
		const way = end ? 1 : -1;
		face(
			soup,
			rim.map(([high, deep]) => axes.at(u[end] + way * lip, high, deep)),
			axes.way(way, 0, 0),
			s,
			rim.map(([high, deep]) => [deep, high] as const)
		);
	};
	return { across, side };
}

export function oriel(soup: Soup, h: House, f: Front): void {
	const place = placeOf(h, f);
	if (!place) return;
	const { u, y, out } = place;
	const [y0, y1] = y;
	const over = out + LIP;
	const axes = new Axes(f.stretches[0]!, h.base + h.bottom);
	const { across, side } = pieces(soup, axes, u);
	const skin = skinOf(h, f);
	const plaster: Skin = { ...bare(STUFF.blind, h.seed, h.wall), size: skin.size };
	const stone = bare(STUFF.trim, h.seed, trimOf(h));
	const copper = bare(STUFF.metal, h.seed, [104, 84, 70]);

	// The same place on the front, so the shader draws the very windows it would draw on the wall.
	across([y0, out], [y1, out], axes.n, skin);
	across([y0 - FOOT, 0], [y0, out], axes.way(0, -1, 0.6), stone);
	across([y1, out], [y1, over], [0, -1, 0], stone, LIP);
	across([y1, over], [y1 + LID, over], axes.n, stone, LIP);
	across([y1 + LID, over], [y1 + LID + RISE, 0], axes.way(0, 1, 0.6), copper, LIP);
	for (const end of [0, 1] as const) {
		side(
			end,
			[
				[y0, 0],
				[y0, out],
				[y1, out],
				[y1, 0]
			],
			plaster
		);
		side(
			end,
			[
				[y0 - FOOT, 0],
				[y0, out],
				[y0, 0]
			],
			stone
		);
		side(
			end,
			[
				[y1, 0],
				[y1, over],
				[y1 + LID, over],
				[y1 + LID, 0]
			],
			stone,
			LIP
		);
		side(
			end,
			[
				[y1 + LID, 0],
				[y1 + LID, over],
				[y1 + LID + RISE, 0]
			],
			copper,
			LIP
		);
	}
}
