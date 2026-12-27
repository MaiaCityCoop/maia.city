// Landmarks as somebody meets who goes everywhere they can round one: into what of the hollow model
// they get, and along how many metres the map's outline stops them where nothing is drawn.
import { blockOf } from '../../engine/body';
import type { Outline } from '../../city/outlines';
import { newTouch, type Solids, solidsOf } from '../../engine/move/solids';
import { wayIn } from '../../engine/landmarks/open';
import { height } from './town';

/** Metres between two places that are tried: less than a walker is wide, so no wall is jumped. */
const STEP = 0.35;
/** The walker, and the most nothing may be seen around somebody who is stopped. */
const [R, SEE] = [0.3, 1.3];
/** Metres within a wall from which on one is in the model and no longer in a niche of it. */
const WITHIN = 1;
const touch = newTouch();

function boxOf(own: readonly Outline[]): [number, number, number, number] {
	const [xs, zs] = [0, 1].map((k) => own.flatMap(({ ring }) => ring.map((p) => p[k]!)));
	const least = (list: number[]) => list.reduce((a, b) => Math.min(a, b)) - 4;
	const most = (list: number[]) => list.reduce((a, b) => Math.max(a, b)) + 4;
	return [least(xs!), least(zs!), most(xs!), most(zs!)];
}

/** `shell`: what the model is made of, cut. `loose`: metres within the map's outline from which on it stops people too. Square metres within
 * the walls that can be reached, and metres of outline that stop somebody who sees nothing there. */
export function round(
	shell: Solids,
	own: readonly Outline[],
	loose: number
): { inside: number; bare: number; spots: string[] } {
	const low = own.filter(({ bottom }) => bottom < 1.7);
	const plan = solidsOf(low.map((o) => ({ ...blockOf(o), what: 'house' })));
	const [x0, z0, x1, z1] = boxOf(own);
	const [wide, deep] = [Math.ceil((x1 - x0) / STEP), Math.ceil((z1 - z0) / STEP)];
	const seen = new Uint8Array(wide * deep);
	const next: number[] = [];
	for (let i = 0; i < wide; i++) next.push(i, (deep - 1) * wide + i);
	for (let j = 0; j < deep; j++) next.push(j * wide, j * wide + wide - 1);
	let [inside, bare] = [0, 0];
	const spots: string[] = [];
	const at = { x: 0, y: 0, z: 0 };
	const stops = (all: Solids, r: number) =>
		all.stands(at.x, at.z, r, at.y + 0.38, at.y + 1.75, touch);
	while (next.length) {
		const c = next.pop()!;
		if (seen[c]) continue;
		seen[c] = 1;
		const [i, j] = [c % wide, Math.floor(c / wide)];
		[at.x, at.z] = [x0 + (i + 0.5) * STEP, z0 + (j + 0.5) * STEP];
		at.y = height(at.x, at.z);
		if (stops(shell, R)) continue;
		const within = stops(plan, 0.01) ? touch.depth : 0;
		// Behind a door a room answers, and in the way through a gate the gate's own walls.
		if (within > 0.6 && wayIn(at.x, at.z)) continue;
		if (stops(plan, R) && touch.depth > loose) {
			if (stops(shell, SEE)) continue;
			bare += STEP;
			spots.push(`${at.x.toFixed(0)},${at.z.toFixed(0)}`);
			continue;
		}
		if (within > WITHIN + (loose < 9 ? loose : 0)) {
			inside += STEP * STEP;
			spots.push(`${at.x.toFixed(0)},${at.z.toFixed(0)}`);
		}
		if (i > 0) next.push(c - 1);
		if (i < wide - 1) next.push(c + 1);
		if (j > 0) next.push(c - wide);
		if (j < deep - 1) next.push(c + wide);
	}
	return { inside, bare, spots: [...new Set(spots)].slice(0, 4) };
}
