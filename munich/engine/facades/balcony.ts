// Balconies, one over the other, as many houses rebuilt after the war have them: a plate of
// concrete and a parapet of boards, or bars that relief.ts adds near the eye.
import { Axes, face } from './frame';
import { pick, type House } from './houses';
import type { Front } from './layout';
import { slab } from './moulding';
import { columnAt, floorAt } from './rhythm';
import { bare, type Skin, type Soup, STUFF } from './soup';

export type Balcony = { u: [number, number]; y: number; out: number; bars: boolean };
export const HIGH = 0.95;
const THICK = 0.15;
const BOARDS: Skin['rgb'][] = [
	[150, 84, 66],
	[206, 200, 186],
	[120, 126, 122],
	[92, 74, 60]
];

/** Where a front has balconies; the same answer for the near and for the far. */
export function balconiesOf(h: House, f: Front): Balcony[] {
	const { grid } = f;
	const share = h.style === 'rebuilt' ? 0.16 : h.style === 'plain' ? 0.05 : 0;
	if (pick(h.seed, 95) > share || f.stretches.length > 1 || f.cover > 1) return [];
	if (f.facing === 'joined' || grid.columns < 3 || grid.storeys < 3 || grid.bay < 2.2) return [];
	const first = pick(h.seed, 96) < 0.5 ? 0 : grid.columns >> 1;
	const columns = grid.columns > 6 ? [first, grid.columns - 1 - first] : [first];
	const [half, out] = [Math.min(grid.bay * 0.46, 1.25), 0.85 + pick(h.seed, 97) * 0.3];
	return [...new Set(columns)].flatMap((c) => {
		if (c === grid.rhythm.stairs) return [];
		const { u } = columnAt(grid, c);
		return Array.from({ length: grid.storeys - 1 }, (_, i): Balcony => {
			const y = floorAt(grid, i + 2);
			return { u: [u - half, u + half], y, out, bars: pick(h.seed, 98) < 0.55 };
		});
	});
}

export const ironOf = (h: House): Skin =>
	bare(STUFF.metal, h.seed, pick(h.seed, 99) < 0.7 ? [46, 48, 50] : [196, 194, 188]);

export function balconies(soup: Soup, h: House, f: Front): void {
	const list = balconiesOf(h, f);
	if (!list.length) return;
	const axes = new Axes(f.stretches[0]!, h.base + h.bottom);
	const stone = bare(STUFF.trim, h.seed, [186, 182, 172]);
	const boards = bare(STUFF.metal, h.seed, BOARDS[Math.floor(pick(h.seed, 94) * BOARDS.length)]!);
	for (const { u, y, out, bars } of list) {
		slab(soup, axes, u, [y - THICK, y], [0, out], stone);
		const [low, high] = bars ? [HIGH - 0.05, HIGH] : [0.08, HIGH];
		const skin = bars ? ironOf(h) : boards;
		const plate = (a: readonly [number, number], b: readonly [number, number]) => {
			const n = axes.way(a[1] - b[1], 0, b[0] - a[0]);
			const spots = [
				axes.at(a[0], y + low, a[1]),
				axes.at(b[0], y + low, b[1]),
				axes.at(b[0], y + high, b[1]),
				axes.at(a[0], y + high, a[1])
			];
			face(soup, spots, n, skin);
			face(soup, spots, [-n[0], 0, -n[2]], skin);
		};
		plate([u[0], 0], [u[0], out]);
		plate([u[0], out], [u[1], out]);
		plate([u[1], out], [u[1], 0]);
	}
}
