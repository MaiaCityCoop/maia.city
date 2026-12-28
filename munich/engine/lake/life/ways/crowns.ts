// The crowns around the lake, for the swallows and for whoever else flies there.
import type { Pt } from '../../../../city/geo';
import { Aloft } from '../../../mould/aloft';
import { newTouch } from '../../../move/solids';
import { crownOf } from '../../../plants/crowns';
import { groundAt, LEVEL } from '../../place';
import { treesHere } from '../../seam';
import { PER_SAMPLE, SAMPLES } from './track';

export const lakeCrowns = (): Aloft =>
	new Aloft(treesHere().map((t) => crownOf(t.kind, { ...t, y: groundAt(t.x, t.z) })));

/** Half the span of a swallow's wings, and how far it keeps from leaves. */
const SPAN = 0.45;
const touch = newTouch();

/** Metres over the ground it keeps under the branches. */
const LOW = 0.9;
/** And over the water, where a willow hangs far out; the bed under it is no ground to it. */
const SKIM = 0.4;
const lowest = (x: number, z: number): number => Math.max(groundAt(x, z) + LOW, LEVEL + SKIM);

/** Leads a closed flight out of every crown it would cut, in wide bends; `at` holds a whole track,
 * and where there is no room under a tree it turns back to the middle of its hunting ground. */
export function* clearing(at: Float32Array, crowns: Aloft, [cx, cz]: Pt): Generator<void, void> {
	const away = new Float32Array(SAMPLES * 3);
	const push = (i: number, j: number, t: number) => {
		const [a, b] = [i * PER_SAMPLE, j * PER_SAMPLE];
		const place = (n: number) =>
			(at[a + n]! + away[i * 3 + n]!) * (1 - t) + (at[b + n]! + away[j * 3 + n]!) * t;
		const [x, z, y] = [place(0), place(1), place(2)];
		if (!crowns.holds(x, y, z, SPAN, touch)) return;
		if (touch.ny < 0 && y + touch.ny * touch.depth < lowest(x, z)) {
			const far = Math.hypot(cx - x, cz - z) || 1;
			Object.assign(touch, { nx: (cx - x) / far, ny: 0, nz: (cz - z) / far, depth: 0.6 });
		}
		for (const n of [i, j]) {
			away[n * 3]! += touch.nx * touch.depth;
			away[n * 3 + 1]! += touch.nz * touch.depth;
			away[n * 3 + 2]! += touch.ny * touch.depth;
		}
	};
	// It may be led over the bank, which is higher than the water.
	const lift = (i: number) => {
		const [k, n] = [i * PER_SAMPLE, i * 3];
		if (!away[n] && !away[n + 1] && !away[n + 2]) return;
		const low = lowest(at[k]! + away[n]!, at[k + 1]! + away[n + 1]!);
		away[n + 2] = Math.max(away[n + 2]!, low - at[k + 2]!);
	};
	for (let pass = 0; pass < 24; pass++) {
		if (pass % 3 === 0) yield;
		for (let i = 0; i < SAMPLES; i++)
			for (const t of [0, 0.33, 0.67]) push(i, (i + 1) % SAMPLES, t);
		for (let i = 0; i < SAMPLES; i++) lift(i);
		if (pass > 11) continue;
		const was = away.slice();
		for (let i = 0; i < SAMPLES; i++) {
			const [a, b] = [((i + SAMPLES - 1) % SAMPLES) * 3, ((i + 1) % SAMPLES) * 3];
			for (let n = 0; n < 3; n++)
				away[i * 3 + n] = was[i * 3 + n]! * 0.6 + (was[a + n]! + was[b + n]!) * 0.2;
		}
	}
	for (let i = 0; i < SAMPLES; i++)
		for (let n = 0; n < 3; n++) at[i * PER_SAMPLE + n]! += away[i * 3 + n]!;
}
