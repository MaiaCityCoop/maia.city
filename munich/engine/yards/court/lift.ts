// A lift added behind the stairs: a frame of steel with panes through which one sees the landings,
// or a tower clad in upright boards.
import { columnAt, floorAt } from '../../facades/rhythm';
import type { V3 } from '../../lake/seehaus/mould';
import { type Skin, SKIN } from './heap';
import { pick } from './mix';
import { clear, onWall, sunk, turnOf } from './onwall';
import type { Wall } from './region';
import type { Site } from './site';
import { drift } from './snow';

/** Half its breadth, and how far it stands out from the wall: skins.ts looks into the same shaft. */
export const [HALF, DEEP] = [0.95, 1.9] as const;
/** What is behind a pane: the landing with its door, the shaft from the side, the cabin. */
const [LANDING, ASIDE, CABIN] = [0, 1, 2] as const;
const BOX: readonly [number, number][] = [
	[-HALF, 0],
	[-HALF, DEEP],
	[HALF, DEEP],
	[HALF, 0]
];

/** Puts a tower to a wall, or says that it finds no room there. */
export function liftTower(s: Site, w: Wall): boolean {
	const { grid } = w.f;
	const column = grid.rhythm.stairs >= 0 ? grid.rhythm.stairs : grid.columns >> 1;
	const { u } = columnAt(grid, column);
	const [a, b] = [u - HALF, u + HALF];
	if (a < w.from + 0.3 || b > w.from + w.s.length - 0.3 || !clear(w, a, b)) return false;
	const at = onWall(w);
	const turn = turnOf(w);
	const [x, , z] = at(u, 0, DEEP / 2 + 0.3);
	const t = { x, z, turn, hx: HALF, hz: DEEP / 2, tall: 12 };
	if (!s.free(t, 0.1) || !s.passable(t, 1.5)) return false;
	s.rects.push(t);
	const foot = sunk(s, w, u) - 0.3;
	const top = Math.min(floorAt(grid, grid.storeys) + 2.7, w.h.eaves - w.h.bottom + 0.6);
	const boarded = pick(w.h.seed, 9) < 0.5;
	const levels = [foot + 0.3];
	for (let k = 1; k <= grid.storeys; k++) levels.push(floorAt(grid, k));
	const p: At3 = (k, y, v) => at(u + k, y, v);
	if (boarded) boards(s, p, foot, top);
	else panes(s, p, levels, top);
	const h = s.solid;
	h.of(SKIN.steel, 0x4c5153);
	for (const [k, v] of BOX)
		h.box(p(k, (top + foot) / 2, Math.max(v, 0.05)), [0.09, top - foot, 0.09], turn);
	if (!boarded) beams(s, p, levels, top, turn);
	h.of(SKIN.zinc, 0x7c8285).box(
		p(0, top + 0.05, DEEP / 2),
		[HALF * 2 + 0.2, 0.1, DEEP + 0.2],
		turn
	);
	// The door in the yard, its frame, and the button beside it.
	const y = foot + 0.3;
	h.of(SKIN.steel, 0x6d7274).box(p(0, y + 1.08, DEEP + 0.03), [1.12, 2.22, 0.05], turn);
	h.of(SKIN.steel, 0xa7abac);
	for (const k of [-0.24, 0.24]) h.box(p(k, y + 1.05, DEEP + 0.045), [0.47, 2.08, 0.05], turn);
	h.of(SKIN.steel, 0xc3c6c6).box(p(-0.72, y + 1.1, DEEP + 0.05), [0.09, 0.22, 0.03], turn);
	h.of(SKIN.lit, 0xffe2b0).box(p(-0.72, y + 1.13, DEEP + 0.066), [0.03, 0.03, 0.01], turn);
	h.of(SKIN.lit, 0xfff0d8).box(p(0, y + 2.3, DEEP + 0.07), [0.5, 0.05, 0.08], turn);
	drift(
		s.cold.solid,
		(k, up, v) => at(u - k, up, v),
		[0, top + 0.1, DEEP / 2],
		[HALF + 0.1, DEEP / 2 + 0.1]
	);
	return true;
}
type At3 = (k: number, y: number, v: number) => V3;

/** One side after the other; the front runs against the hands of the clock, so from the far end. */
function* sides() {
	for (let i = 0; i < 3; i++) {
		const [[u0, v0], [u1, v1]] = [BOX[i]!, BOX[i + 1]!];
		const on = (q: number): [number, number] => [u0 + (u1 - u0) * q, v0 + (v1 - v0) * q];
		yield { i, on, long: Math.hypot(u1 - u0, v1 - v0) };
	}
}

function boards(s: Site, p: At3, foot: number, top: number): void {
	const h = s.solid;
	for (const { on, long } of sides()) {
		const n = Math.round(long / 0.12);
		const strip = (a: number, b: number) => {
			const [[u0, v0], [u1, v1]] = [on(a / n), on(b / n)];
			h.quad(p(u1, foot, v1), p(u0, foot, v0), p(u0, top, v0), p(u1, top, v1));
		};
		for (let k = 0; k < n; k++) {
			h.of(SKIN.wood, 0x9a8468, 0.8 + 0.35 * s.next());
			h.shift = [k * 0.23, k * 1.9];
			strip(k, k + 0.86);
			h.of(SKIN.matt, 0x1c1814);
			strip(k + 0.86, k + 1);
		}
	}
	h.shift = [0, 0];
}

/** A pane for every side and floor. The shader finds the landing behind it by the pane's numbers:
 * how high the storey is, how high over the yard its floor lies, and what stands there. */
function panes(s: Site, p: At3, levels: readonly number[], top: number): void {
	const h = s.solid;
	const cabin = s.some(0, levels.length - 1);
	levels.forEach((low, k) => {
		const high = levels[k + 1] ?? top;
		for (const { i, on, long } of sides()) {
			const what = i !== 1 ? ASIDE : k === cabin ? CABIN : LANDING;
			const skin: Skin = [-3, high - low, low - levels[0]!, what];
			h.of(skin, 0xffffff);
			h.shift = [-long / 2, 0];
			const [[u0, v0], [u1, v1]] = [on(0), on(1)];
			h.quad(p(u1, low, v1), p(u0, low, v0), p(u0, high, v0), p(u1, high, v1));
		}
	});
	h.shift = [0, 0];
}

/** A broad beam at every floor, a thin one at the height of a hand. */
function beams(s: Site, p: At3, levels: readonly number[], top: number, turn: number): void {
	const h = s.solid.of(SKIN.steel, 0x565c5e);
	const ring = (y: number, high: number) => {
		h.box(p(0, y, DEEP), [HALF * 2, high, 0.08], turn);
		for (const k of [-HALF, HALF]) h.box(p(k, y, DEEP / 2), [0.08, high, DEEP], turn);
	};
	for (const y of levels.slice(1)) ring(y - 0.04, 0.2);
	for (const y of levels) if (y + 1.4 < top) ring(y + 1.25, 0.05);
	ring(top - 0.05, 0.12);
}
