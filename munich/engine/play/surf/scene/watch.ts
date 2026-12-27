// Those who watch: they breathe, shift, turn their heads after whoever rides, and film it. Warm
// afternoons bring all of them, a January day three, four in the morning nobody.
import type { Frame } from '../../../part';
import { ZERO } from '../../../eisbach/plan';
import { B, FLOATS, newBones, P, POSE, solve } from '../body/skeleton';
import { CARRY } from '../poses';
import type { Figures, Stage } from '../look/figures';
import { drift, ease } from './dice';
import { lookTo, shift, stageAt } from './motion';
import { eyesOn } from './round';
import type { Crowd } from './when';
import { type Watcher, WATCHERS_BY } from './watchers';

const row = new Float64Array(POSE);
const bones = newBones();
const stage: Stage = new Float64Array(12);

/** Whether somebody is there at all, by how much the hour and the weather invite. */
export const comes = (w: Watcher, crowd: Crowd): boolean =>
	crowd.watchers > 0.04 && crowd.watchers > w.from && (crowd.mild || w.kind !== 'sit');

/** Puts a watcher into its pose of this second. */
export function watchingAt(w: Watcher, i: number, time: number, cold: number): Stage {
	const [x, h, z] = w.at;
	const below = w.on === undefined ? null : WATCHERS_BY[w.on]!;
	row.set(w.pose);
	const breath = 0.012 * Math.sin(time * 1.25 + i * 1.7);
	row[P.back]! += breath + 0.03 * drift(time, i + 60, 0.22);
	row[P.back + 1]! += 0.035 * drift(time, i + 70, 0.17);
	if (w.kind !== 'sit' && w.on === undefined && w.pose !== CARRY.father) {
		shift(row, 0.03 * drift(time, i + 80, 0.3), -0.004, 0, w.kind === 'lean' ? 0 : 0.8);
		row[P.back]! += 0.03 * cold;
	}
	// A child sits where the shoulders of its father are.
	const up = below ? 1.475 * below.size : 0;
	const behind = below ? 0.07 : 0;
	const [bx, bz] = [x - Math.sin(w.turn) * behind, z + Math.cos(w.turn) * behind];
	stageAt(stage, bx, ZERO + h + up, bz, w.turn, w.size);
	// Now and then one looks at a neighbour instead.
	const away = ease(4 * drift(time, i + 90, 0.16) - 2.4);
	const other = w.also ? ease(1.6 * Math.sin(time * 0.42 + w.also[2]) + 0.4) : 0;
	const [ox, oz] = [w.also?.[0] ?? eyesOn.x, w.also?.[1] ?? eyesOn.z];
	const [lx, lz] = [eyesOn.x + (ox - eyesOn.x) * other, eyesOn.z + (oz - eyesOn.z) * other];
	lookTo(row, stage, lx, eyesOn.y, lz, w.kind === 'film' ? 0.45 : 0.85 * (1 - away));
	row[P.head]! += away * (i % 2 ? 0.7 : -0.7);
	return stage;
}

export class Watch {
	constructor(
		private readonly figures: Figures,
		private readonly first: number,
		private readonly fine: (x: number, y: number, z: number) => number
	) {}

	update(frame: Frame, crowd: Crowd): void {
		const cold = frame.air.season === 'winter' ? 1 : 0;
		for (let i = 0; i < WATCHERS_BY.length; i++) {
			const w = WATCHERS_BY[i]!;
			const at = this.first + i;
			const fine = comes(w, crowd) ? this.fine(w.at[0], ZERO + w.at[1] + 0.8, w.at[2]) : -1;
			this.figures.show(at, fine);
			if (fine < 0) continue;
			watchingAt(w, i, frame.time, cold);
			solve(row, bones);
			// Children have big heads for their size.
			if (w.child) for (let k = 0; k < 9; k++) bones[B.head * FLOATS + k]! *= 1.32;
			this.figures.pose(at, bones, stage);
		}
	}
}
