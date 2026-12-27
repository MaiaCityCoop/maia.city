// Light that reaches a place straight from a window, a sun or a lamp, for all kinds of light at
// once. `add` is told how much comes, for which set, and from where.
import { GROUPS } from '../../engine/rooms/contract';
import { FIRST_LAMP, FIRST_SUN, insideOf, type Lights, outside } from './scene';
import { chance } from './dice';
import type { Tree } from './tree';

/** Set, red, green, blue, and the unit way the light came from. */
export type Add = (
	set: number,
	r: number,
	g: number,
	b: number,
	x: number,
	y: number,
	z: number
) => void;

const share = new Float64Array(2);
const GAP = 0.03;

/**
 * Sky and land through every opening, and the sun its glass scatters. What is added is radiance
 * times the solid angle; a surface multiplies with its own cosine, a point in the air with nothing.
 * With a seed below 0 neighbours ask at the same places: a small error then has no edges.
 */
export function throughPanes(
	tree: Tree,
	{ panes, suns }: Lights,
	p: ArrayLike<number>,
	n: ArrayLike<number> | null,
	seed: number,
	fine: number,
	add: Add
): void {
	for (let k = 0; k < panes.length; k++) {
		const w = panes[k]!;
		const [mx, my, mz] = [w.at[0] - p[0]!, w.at[1] + w.h / 2 - p[1]!, w.at[2] - p[2]!];
		const far2 = mx * mx + my * my + mz * mz;
		if (mx * w.out[0] + mz * w.out[2] <= 0) continue;
		// Near or large windows are asked at more points than far, small ones.
		const angle = w.area / Math.max(far2, w.area * 0.3);
		const count = Math.min(Math.max(Math.ceil(angle * fine), 1), 24);
		const start = seed < 0 ? 0 : Math.floor(chance(seed, k + 11) * 24);
		for (let i = 0; i < count; i++) {
			const at = ((start + i) % 24) * 3;
			const dx = w.points[at]! - p[0]!;
			const dy = w.points[at + 1]! - p[1]!;
			const dz = w.points[at + 2]! - p[2]!;
			const far = Math.hypot(dx, dy, dz);
			if (far < 0.05) continue;
			const [x, y, z] = [dx / far, dy / far, dz / far];
			const leaves = x * w.out[0] + z * w.out[2];
			if (leaves <= 0 || (n && x * n[0]! + y * n[1]! + z * n[2]! <= 0)) continue;
			if (tree.blocked(p[0]!, p[1]!, p[2]!, x, y, z, far - GAP)) continue;
			const solid = Math.min((w.area * leaves) / (far * far), 3) / count;
			const [r, g, b] = [w.tint[0] * solid, w.tint[1] * solid, w.tint[2] * solid];
			outside(y, share);
			if (share[0]! > 0) add(0, r * share[0]!, g * share[0]!, b * share[0]!, x, y, z);
			if (share[1]! > 0) add(1, r * share[1]!, g * share[1]!, b * share[1]!, x, y, z);
			if (!w.veil) continue;
			for (let s = 0; s < suns.length; s++) {
				const on = suns[s]![0] * w.out[0] + suns[s]![2] * w.out[2];
				if (on <= 0) continue;
				const milk = ((0.02 + w.veil) * on) / Math.PI;
				add(FIRST_SUN + s, r * milk, g * milk, b * milk, x, y, z);
			}
		}
	}
}

/** The suns themselves on a surface: through which window, and what stands in the way. */
export function suns(
	tree: Tree,
	{ panes, suns: list }: Lights,
	p: ArrayLike<number>,
	n: ArrayLike<number>,
	add: Add
): void {
	for (let s = 0; s < list.length; s++) {
		const [x, y, z] = list[s]!;
		const facing = x * n[0]! + y * n[1]! + z * n[2]!;
		if (facing <= 0) continue;
		for (const w of panes) {
			const leaves = x * w.out[0] + z * w.out[2];
			if (leaves <= 0.02) continue;
			const far = ((w.at[0] - p[0]!) * w.out[0] + (w.at[2] - p[2]!) * w.out[2]) / leaves;
			if (far <= 0) continue;
			const across =
				(p[0]! + x * far - w.at[0]) * w.side[0] + (p[2]! + z * far - w.at[2]) * w.side[2];
			const up = p[1]! + y * far - w.at[1];
			if (insideOf(across, up, w.w, w.h, w.head) < 0) continue;
			if (tree.blocked(p[0]!, p[1]!, p[2]!, x, y, z, far - GAP)) break;
			const clear = facing * (1 - w.veil);
			add(FIRST_SUN + s, w.tint[0] * clear, w.tint[1] * clear, w.tint[2] * clear, x, y, z);
			break;
		}
	}
}

/** Lamps: lux square to the light. Of very many only those that count here are asked. */
export function lamps(
	tree: Tree,
	{ lamps: list }: Lights,
	p: ArrayLike<number>,
	n: ArrayLike<number> | null,
	least: number,
	add: Add
): void {
	let all = 0;
	for (const { at, power } of list)
		all +=
			power / Math.max((at[0] - p[0]!) ** 2 + (at[1] - p[1]!) ** 2 + (at[2] - p[2]!) ** 2, least);
	for (let k = 0; k < list.length; k++) {
		const { at, power, colour, group } = list[k]!;
		const [dx, dy, dz] = [at[0] - p[0]!, at[1] - p[1]!, at[2] - p[2]!];
		const far2 = dx * dx + dy * dy + dz * dz;
		let lux = power / Math.max(far2, least);
		// A faint lamp is asked now and then, and counts for the others like it.
		const often = Math.min((lux / all) * 40, 1);
		if (often < 1 && chance(k * 7919 + Math.round(p[0]! * 97 + p[2]! * 31), 17) > often) continue;
		lux /= often;
		const far = Math.sqrt(far2);
		const [x, y, z] = [dx / far, dy / far, dz / far];
		if (n && x * n[0]! + y * n[1]! + z * n[2]! <= 0) continue;
		// The lamp's own arms and shade are left out of the way.
		if (far > 0.5 && tree.blocked(p[0]!, p[1]!, p[2]!, x, y, z, far - 0.3)) continue;
		const set = FIRST_LAMP + GROUPS.indexOf(group);
		add(set, lux * colour[0], lux * colour[1], lux * colour[2], x, y, z);
	}
}
