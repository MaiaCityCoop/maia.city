// The low flood wall on the left bank, between the old trees and the street behind them: concrete,
// high enough to lean on, open wherever a path comes through. How high it is and where its gaps
// are is set by eye.
import type { Pt } from '../../../city/geo';
import { made } from '../../render/queue';
import { placeAt } from '../course';
import type { Thing } from '../things';
import type { Site } from './plan';

/** Metres down the river between which the street runs along the bank. */
export const WALLED = { from: 652, to: 1742 } as const;
/** Metres of one piece between two joints. */
export const PIECE = 2.4;
const SOIL = new Set<string>(['grass', 'wood']);

/** Metres left of the middle where the green ends at the street's pavement; null where it does not. */
function borderAt({ floor, near }: Site, s: number): number | null {
	const kind = (v: number) => floor.kind(...placeAt(s, -v)) ?? '';
	let road = 34;
	while (road < 78 && kind(road) !== 'road') road += 0.5;
	if (road >= 78) return null;
	// Where cyclists have a way of their own beside the street, the wall stands before it.
	let from = road;
	for (let v = road; v > road - 7; v -= 0.25) if (kind(v) === 'cycle') from = v;
	for (let v = from; v > from - 9; v -= 0.15)
		if (SOIL.has(kind(v)) && near.off(...placeAt(s, -v)) > 0.8) return v - 0.1;
	return null;
}

/** Metres the wall may stand nearer to the river to pass before a tree, in steps. */
const ASIDE = [0, 0.3, 0.6, 0.9, 1.2, 1.5, 1.8] as const;
/** The line that meets the fewest trees and bends the least: the cheapest way through all joints,
 * where a tree in the way costs as much as three bends. */
function* around(
	line: readonly (number | null)[],
	free: (i: number, v: number) => boolean
): Generator<void, (number | null)[]> {
	let cost: number[] = ASIDE.map((a) => a * 0.1);
	const back: number[][] = [];
	for (const [i, v] of line.entries()) {
		if (i % AT_ONCE === 0) yield;
		const from: number[] = [];
		cost = ASIDE.map((aside, k) => {
			const here = v === null ? 0 : (free(i, v - aside) ? 0 : 9) + aside * 0.1;
			const ways = [k - 1, k, k + 1].filter((j) => j >= 0 && j < ASIDE.length);
			const best = ways.reduce((a, j) =>
				cost[j]! + (j === k ? 0 : 3) < cost[a]! + (a === k ? 0 : 3) ? j : a
			);
			from.push(best);
			return cost[best]! + (best === k ? 0 : 3) + here;
		});
		back.push(from);
	}
	let k = cost.indexOf(Math.min(...cost));
	const out: (number | null)[] = [];
	for (let i = line.length - 1; i >= 0; i--) {
		out.unshift(line[i] === null ? null : line[i]! - ASIDE[k]!);
		k = back[i]![k]!;
	}
	return out;
}

/** Joints looked at in one go. */
const AT_ONCE = 30;

/** `stands` is what is already there: benches with their backs to it keep their room. */
export const floodWall = (site: Site, stands: readonly Thing[]): Thing[] =>
	made(walling(site, stands));

/** The same some joints at a time, for a picture that is running already. */
export function* walling(site: Site, stands: readonly Thing[]): Generator<void, Thing[]> {
	const { floor, near, trunk } = site;
	const found: (number | null)[] = [];
	for (let s = WALLED.from; s <= WALLED.to; s += PIECE) {
		if (found.length % AT_ONCE === 0) yield;
		found.push(borderAt(site, s));
	}
	// Built straight: a lay-by or a tree pit in the pavement does not bend it.
	const even = found.map((_, i) => {
		const some = found.slice(Math.max(i - 6, 0), i + 7).filter((v) => v !== null) as number[];
		some.sort((a, b) => a - b);
		return some.length > 6 ? some[Math.floor(some.length / 2)]! : null;
	});
	const calm = even.map((v, i) => {
		const some = even.slice(Math.max(i - 3, 0), i + 4).filter((w) => w !== null) as number[];
		return v === null ? null : some.reduce((a, b) => a + b, 0) / some.length;
	});
	const left = stands.filter((t) => t.brought === undefined && t.kind !== 'block' && t.z > 1050);
	const free = (...[x, z]: Pt) =>
		SOIL.has(floor.kind(x, z) ?? '') &&
		near.off(x, z) > 0.5 &&
		trunk(x, z) > 0.62 &&
		!left.some((t) => Math.hypot(t.x - x, t.z - z) < 1.1);
	const line = yield* around(calm, (i, v) =>
		[-0.5, 0, 0.5].every((k) => free(...placeAt(WALLED.from + (i + k) * PIECE, -v)))
	);
	const out: Thing[] = [];
	for (let i = 1; i < line.length; i++) {
		if (i % (AT_ONCE * 4) === 0) yield;
		if (line[i - 1] === null || line[i] === null) continue;
		const s = WALLED.from + i * PIECE;
		const [a, b] = [placeAt(s - PIECE, -line[i - 1]!), placeAt(s, -line[i]!)];
		const mid: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
		if (![a, mid, b].every((p) => free(...p))) continue;
		// Its top runs level from joint to joint; the foot goes deep enough for either end.
		const y = Math.max(floor.at(...a), floor.at(...mid), floor.at(...b));
		const turn = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
		const wide = Math.hypot(b[0] - a[0], b[1] - a[1]) / PIECE;
		out.push({ kind: 'wall', x: mid[0], z: mid[1], y, turn, wide });
	}
	// A single piece left between two gaps would be a plinth without a statue.
	return out.filter((t, i) =>
		[out[i - 1], out[i + 1]].some((o) => o && Math.hypot(o.x - t.x, o.z - t.z) < PIECE * 1.3)
	);
}
