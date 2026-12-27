// What keeps one house's rows of windows from looking like its neighbour's: a high first floor and
// low rooms under the roof, windows in pairs, wide ones in the middle or at the ends, a wide living
// room beside a narrow kitchen, a staircase whose windows sit between the floors. The shader
// (glsl/rhythm.ts) works out the very same numbers from the same dice.
import { dice } from './dice';
import type { Grid } from './layout';
import { STYLES, type Style } from './styles';

/** How the columns take turns. */
export const BEAT = { even: 0, pairs: 1, middle: 2, ends: 3, turns: 4 } as const;
export type Rhythm = {
	/** Heights of the first floor, of those between, and of the last. */
	rise: readonly [first: number, middle: number, top: number];
	/** How high the windows of the last floor are, against the others. */
	crown: number;
	beat: number;
	/** The staircase's column, or -1. */
	stairs: number;
	/** Wooden shutters folded back beside every window. */
	shutters: boolean;
};
/** One window: its middle along the front and up from the floor, half its size, column and storey. */
export type Hole = { u: number; y: number; hx: number; hy: number; c: number; k: number };

/** No room is lower than this. */
const LOW = 2.6;

/** Shares of the houses with each beat: `old` ones first, then those rebuilt after the war. */
function beatOf(n: number, old: boolean, chance: number): number {
	if (n < 2) return BEAT.even;
	if (n < 3) return chance < 0.35 ? BEAT.pairs : BEAT.even;
	if (n < 4 && old) return chance < 0.4 ? BEAT.even : chance < 0.75 ? BEAT.middle : BEAT.ends;
	if (n < 4) return chance < 0.4 ? BEAT.even : BEAT.turns;
	if (old) return [0.36, 0.62, 0.82, 1].findIndex((to) => chance < to);
	return chance < 0.3 ? BEAT.even : chance < 0.48 ? BEAT.pairs : BEAT.turns;
}

export function rhythmOf(
	style: Style,
	seed: number,
	n: number,
	storeys: number,
	storey: number
): Rhythm {
	const kind = STYLES.indexOf(style);
	const rest = { crown: 1, beat: 0, stairs: -1, shutters: false };
	if (kind > 2) return { rise: [storey, storey, storey], ...rest };
	const byte = Math.floor(seed * 255);
	const [a, b] = [dice(byte, 3, 11), dice(byte, 4, 12)];
	let rise: Rhythm['rise'] = [storey, storey, storey];
	if (storeys > 2) {
		const top = Math.max(storey * (1 - (kind < 2 ? 0.26 : 0.1) * a[1]), Math.min(storey, LOW));
		const most = storeys * storey - top - Math.min(storey, LOW) * (storeys - 2);
		const tall = kind < 1 ? 0.05 + 0.13 * a[0] : kind < 2 ? 0.12 * a[0] : 0;
		const first = Math.min(storey * (1 + tall), most);
		rise = [first, (storeys * storey - first - top) / (storeys - 2), top];
	}
	const crown = storeys > 2 && kind < 2 && a[2] > 0.45 ? 1.1 - 0.42 * a[2] : 1;
	const beat = beatOf(n, kind < 2, b[0]);
	const stairs =
		kind > 1 && n > 4 && storeys > 2 && b[1] < 0.5 ? Math.floor(n * (0.3 + 0.4 * b[2])) : -1;
	const shutters =
		kind > 0 && storeys < 6 && beat === BEAT.even && dice(byte, 6, 21)[1] > (kind < 2 ? 0.62 : 0.8);
	return { rise, crown, beat, stairs, shutters };
}

/** The height of a storey's floor; 1 is the first floor, one more than there are is the ceiling. */
export function floorAt({ ground, storeys, rhythm }: Grid, k: number): number {
	const [first, middle, top] = rhythm.rise;
	if (k < 1.5) return ground;
	return ground + first + (Math.min(k, storeys) - 2) * middle + (k > storeys ? top : 0);
}

/** Whether a column's windows are the grand ones of their front, which wear the gables. */
export function grand({ columns, rhythm }: Grid, c: number): boolean {
	if (rhythm.beat === BEAT.pairs) return false;
	if (rhythm.beat === BEAT.middle) return Math.abs(2 * c - columns + 1) < 1.5;
	return rhythm.beat !== BEAT.ends || c === 0 || c === columns - 1;
}

/** A column's middle along the front, and half the width of its windows. */
export function columnAt(grid: Grid, c: number): { u: number; hx: number } {
	const { margin, bay, columns, rhythm, window } = grid;
	const [hx, i, left] = [window[0], Math.min(c, columns - 1 - c), 2 * c - columns + 1];
	const u = margin + (c + 0.5) * bay;
	const wide = (by: number) => ({ u, hx: Math.min(hx * by, Math.max(bay * 0.5 - 0.22, hx)) });
	if (c === rhythm.stairs) return wide(0.66);
	if (rhythm.beat === BEAT.pairs) {
		const off = Math.max(Math.min(0.17 * bay, bay * 0.5 - hx - 0.17), 0);
		return { u: u - off * Math.sign(left) * (i % 2 ? -1 : 1), hx };
	}
	if (rhythm.beat === BEAT.middle || rhythm.beat === BEAT.ends)
		return wide(grand(grid, c) ? 1.34 : 0.94);
	return rhythm.beat === BEAT.turns ? wide(i % 2 ? 0.68 : 1.32) : wide(1);
}

/** How high the shell over a window of a rich house's best floor may be, or 0: `shellHigh` in glsl. */
export function shellOf(h: { seed: number }, { rhythm, sill }: Grid, hy: number): number {
	const room = rhythm.rise[0] - sill - 2 * hy - 0.42;
	if (dice(Math.floor(h.seed * 255), 6, 21)[0] <= 0.5 || room < 0.25) return 0;
	return Math.min(room, 0.62);
}

/** Whether flat pillars stand between a rich house's windows, as `relieved` in glsl/front.ts. */
export function pillared(h: { seed: number }, { storeys }: Grid): boolean {
	const x = dice(Math.floor(h.seed * 255), 1, 5)[0];
	return storeys > 1 && x > 0.2 && x < 0.82;
}

/** Where those pillars stand: between two bays, if both windows leave them room. */
export function* pillarsOf(grid: Grid, length: number) {
	const { margin, bay, columns, ground, storeys, storey } = grid;
	const [from, to] = [ground + 0.12, ground + storeys * storey - 0.3];
	for (let c = 0; c <= columns; c++) {
		const u = margin + c * bay;
		if (u <= 0.3 || u >= length - 0.3) continue;
		const [left, right] = [c > 0 && columnAt(grid, c - 1), c < columns && columnAt(grid, c)];
		if (left && u - left.u - left.hx < 0.44) continue;
		if (right && right.u - right.hx - u < 0.44) continue;
		yield { c, u, from, to };
	}
}

/** Half the width of the shutters beside a window, or 0 where the wall has no room for them. */
export function shutterOf({ bay, rhythm }: Grid, hx: number): number {
	return rhythm.shutters && bay * 0.5 - hx * 2 > 0.12 ? hx / 2 : 0;
}

/** The windows of a column from the first floor up, or all but the last of a staircase. */
export function holeAt(grid: Grid, c: number, k: number): Hole | null {
	const { rhythm, sill, storeys, window } = grid;
	const { rise, crown, stairs } = rhythm;
	const { u, hx } = columnAt(grid, c);
	const floor = floorAt(grid, k);
	if (c === stairs)
		return k < storeys
			? { u, y: floor + sill + window[1] + rise[1] / 2, hx, hy: window[1] * 0.72, c, k }
			: null;
	const high = k < 2 ? rise[0] : k < storeys ? rise[1] : rise[2];
	const by = k >= storeys ? crown : k < 2 && storeys > 2 ? high / rise[1] : 1;
	const hy = Math.min(window[1] * by, (high - sill - 0.3) / 2);
	return { u, y: floor + sill + hy, hx, hy, c, k };
}

export function* holesOf(grid: Grid): Generator<Hole> {
	for (let c = 0; c < grid.columns; c++)
		for (let k = Math.max(grid.first, 1); k <= grid.storeys; k++) {
			const hole = holeAt(grid, c, k);
			if (hole) yield hole;
		}
}
