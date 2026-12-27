// Puts the roof on a house: which kind, over which outline, and never one that leaves a part of the
// house open to the sky.

import type { Style } from '../engine/facades/styles';
import { grow } from '../engine/ground/plan/shapes';
import { sizeOf } from './apart';
import type { Shell, Wall } from './buildings';
import { area, combine, MM, type Path, type Paths } from './clip';
import { party } from './neighbours';
import { flatRoof, linesOf, pitchedRoof, type Roof, type RoofPlan } from './roof';
import { JOG, kindOf, plain, planOf, type RoofKind, speedsOf } from './roofing';

/** Metres of wall a house needs under its roof, or it looks sunk into the ground. */
const DOOR = 2.6;
/** A mapped height holds the roof as well: a low, wide house gets a low roof and keeps its doors. */
function overDoors(plan: RoofPlan, s: Shell, reach: number): RoofPlan {
	const room = Math.max(s.top - s.bottom - DOOR, 0.5);
	if (s.part || s.row.height !== s.top || plan.maxHeight <= room) return plan;
	return {
		...plan,
		maxHeight: room,
		slope: Math.min(plan.slope, room / reach),
		bends: []
	};
}

/** Metres beside the wall that may lie under the gutter, and square metres nobody would notice. */
const [GUTTER, UNSEEN] = [0.3, 0.1];

/** Square metres of a house that its roof leaves open. */
export function openUnder({ xz, index }: Pick<Roof, 'xz' | 'index'>, rings: Paths): number {
	const tiles: Paths = [];
	for (let t = 0; t < index.length; t += 3) {
		const tile = [0, 1, 2].map((k) => {
			const v = index[t + k]! * 2;
			return { X: Math.round(xz[v]! * MM), Y: Math.round(xz[v + 1]! * MM) };
		}) as Path;
		const size = area(tile);
		if (size) tiles.push(size > 0 ? tile : tile.reverse());
	}
	return sizeOf(combine('minus', grow(rings, -GUTTER), combine('union', tiles)));
}

export type Topping = { roof: Roof; kind: RoofKind; plan?: RoofPlan };

export function roofFor(s: Shell, walls: Wall[][], style: Style): Topping {
	const kind = kindOf(s);
	const flat = () => ({
		// A parapet is seen from the houses next door; outside the centre it would only cost.
		roof: flatRoof(s.rings, s.core && s.size > 60 && !s.part ? 0.45 : 0),
		kind: 'flat' as const
	});
	if (kind === 'flat' || s.top - s.bottom < 2.5) return flat();
	const joined = walls.map((ring) => ring.map((w) => party(s, w.runs)));
	const walks = speedsOf(s, joined, kind);
	const over = (rings: Paths, speeds: number[][]): Topping | null => {
		const reach = pitchedRoof(rings, speeds, {
			slope: 1,
			maxHeight: 200
		}).reach;
		if (reach < 0.8) return null;
		const moving = linesOf(rings, speeds).filter((l) => l.speed);
		const twoSided = moving.some((a) => moving.some((b) => a.nx * b.nx + a.ny * b.ny < -0.6));
		const plan = overDoors(planOf(s, kind, style, reach, twoSided), s, reach);
		return { roof: pitchedRoof(rings, speeds, plan), kind, plan };
	};
	if (kind !== 'pointed' && s.size >= 30)
		// Along a wall without eaves a jog that was left out may lie open: then only smaller ones are.
		for (const jog of [JOG, JOG / 2]) {
			const { rings, speeds } = plain(s.rings, walks, jog);
			const simple = over(rings, speeds);
			if (!simple || openUnder(simple.roof, s.rings) < UNSEEN) return simple ?? flat();
		}
	return over(s.rings, walks) ?? flat();
}
