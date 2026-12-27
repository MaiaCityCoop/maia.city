// Where the bridge meets the city. The map knows the street only as a stripe over the tracks and
// the platform as plain boxes; here is how high one stands on the bridge, what of the map's own
// things goes, and what a walker bumps into, above and below.
//
//   this.height = hackerLand(land)      everybody who asks the city for its height stands on the deck
//   bareOfHacker(height)                the land without it, for whoever draws the ground
import type { Pt } from '../../city/geo';
import type { HeightAt } from '../../city/height';
import type { Outline, Ring } from '../../city/outlines';
import type { Block } from '../move/solids';
import type { Indoors } from '../move/space';
import { BENCH, FEET } from './bridge/shape';
import {
	ARCH,
	at,
	EDGE,
	frame,
	isBridge,
	KERB,
	level,
	LONG,
	onStreet,
	RAMPS,
	ROAD,
	SPAN,
	SPANS,
	VAULT,
	VAULTS,
	street
} from './plan';
import { isOpen, PLATFORM } from './platform/plan';

const below = new WeakMap<HeightAt, HeightAt>();

/** The land, and on the street over the tracks its pavement. Ramps never dip under the land. */
export function hackerLand(land: HeightAt): HeightAt {
	const all: HeightAt = (x, z) => {
		// Most of the city is far away and must not pay for this.
		if (x > -1960 || x < -2130 || z > -200 || z < -690) return land(x, z);
		const here = onStreet(x, z);
		if (!here || here[0] <= RAMPS.from || here[0] >= RAMPS.to) return land(x, z);
		const high = level(here[0]);
		return isBridge(here[0]) ? high : Math.max(high, land(x, z));
	};
	below.set(all, land);
	return all;
}
/** The land without the bridge, from whatever the city calls its height. */
export const bareOfHacker = (height: HeightAt): HeightAt => below.get(height) ?? height;

/** Middles of the plain bodies whose place the platform's own roof and stairs take. */
const OURS: readonly Pt[] = [
	[-1964, -503],
	[-2064, -514],
	[-2014.6, -507.5],
	[-1996.1, -507.1],
	[-2035.5, -472]
];
export const bodiesAtHacker = (list: readonly Outline[]): Set<number> =>
	new Set(
		list
			.filter(({ ring }) => {
				const [x, z] = ring.reduce(
					(m, p) => [m[0] + p[0] / ring.length, m[1] + p[1] / ring.length] as Pt,
					[0, 0] as Pt
				);
				return OURS.some((o) => Math.hypot(o[0] - x, o[1] - z) < 2.5);
			})
			.map((o) => o.i)
	);

const patch = (s0: number, s1: number, t0: number, t1: number): Ring => [
	at(s0, t0),
	at(s1, t0),
	at(s1, t1),
	at(s0, t1)
];

/** Between these the street stands so high over the land that it has a railing. */
export const RAILED = { from: -124, to: 275 } as const;

/**
 * Railings and the feet of the arches for whoever walks over, pillars for whoever walks below.
 * Told from the street's own heights alone, so it does not matter who asks with which land.
 */
export function hackerSolids(): Block[] {
	const out: Block[] = [];
	const step = 3;
	for (let s: number = RAILED.from; s < RAILED.to; s += step)
		for (const side of [-1, 1]) {
			if (isOpen(s + 1, side) || isOpen(s + 2, side)) continue;
			const p = (a: number, t: number): Pt => {
				const { x, z } = street(a, side * t);
				return [x, z];
			};
			const e = s + step;
			out.push({
				rings: [[p(s, EDGE - 0.12), p(e, EDGE - 0.12), p(e, EDGE + 0.1), p(s, EDGE + 0.1)]],
				low: Math.min(level(s), level(e)) - 0.4,
				high: Math.max(level(s), level(e)) + 1.1
			});
		}
	for (let i = 0; i <= SPANS; i++)
		for (const side of [-1, 1]) {
			const s = i * SPAN;
			const t = side * ARCH;
			if (i && i < SPANS)
				out.push({
					rings: [patch(s - 0.95, s + 0.95, t - 1.35, t + 1.35)],
					...{ low: level(s) - 8.5, high: level(s) - 1 }
				});
			// The arch comes up through the deck; where it is higher than a head one passes under it.
			for (const way of [-1, 1]) {
				const [a, b] = [s + way * 0.2, s + way * FEET];
				if (Math.max(a, b) > LONG || Math.min(a, b) < 0) continue;
				out.push({
					rings: [patch(Math.min(a, b), Math.max(a, b), t - BENCH / 2, t + BENCH / 2)],
					...{ low: level(s) - 0.3, high: level(s) + 1.9 }
				});
			}
		}
	for (let i = 0; i <= VAULTS; i++) {
		const s = LONG + 1 + VAULT * i;
		out.push({
			rings: [patch(s - 0.8, s + 0.8, -EDGE, EDGE)],
			...{ low: level(s) - 8.5, high: level(s) - 0.6 }
		});
	}
	return out;
}

/** What lies under the deck and on the platform: the city itself knows only the street above. */
export function underneath(height: HeightAt): Indoors {
	const land = bareOfHacker(height);
	const floorOf = (x: number, z: number): number | null => {
		const [s, t] = frame(x, z);
		const on = PLATFORM.floor(s, t, land(x, z));
		if (on !== null) return on;
		return isBridge(s) && Math.abs(t) < EDGE + 0.6 ? land(x, z) + 0.12 : null;
	};
	const under = (x: number, y: number, z: number) => {
		const [s, t] = frame(x, z);
		return isBridge(s) && Math.abs(t) < EDGE + 0.6 && y < level(s) - 1.6;
	};
	return {
		floor(x, y, z) {
			if (x > -1880 || x < -2130 || z > -370 || z < -620) return null;
			const [s, t] = frame(x, z);
			const step = PLATFORM.stair(s, t, land(x, z));
			if (step !== null && step <= y) return step;
			if (isBridge(s) && Math.abs(t) < EDGE && y >= level(s) - 0.4)
				return level(s) - (Math.abs(t) < ROAD ? KERB : 0);
			const floor = floorOf(x, z);
			return floor !== null && floor <= y ? floor : null;
		},
		free(x, y, z) {
			if (x > -1960 || x < -2060 || z > -370 || z < -620) return null;
			const [s, t] = frame(x, z);
			if (PLATFORM.stair(s, t, land(x, z)) !== null) return y < level(LONG) + 1 ? true : null;
			// Walls and pillars below answer for themselves; the earth of the deck above does not count.
			if (!under(x, y, z)) return null;
			if (s < 1) return false;
			for (let i = 1; i <= SPANS; i++)
				if (Math.abs(s - i * SPAN) < 1.3 && Math.abs(Math.abs(t) - ARCH) < 1.7) return false;
			for (let i = 0; i <= VAULTS; i++)
				if (Math.abs(s - (LONG + 1 + VAULT * i)) < 1.1) return false;
			return true;
		},
		ceiling(x, y, z) {
			const [s] = frame(x, z);
			return under(x, y, z) ? level(s) - 1.05 : null;
		}
	};
}
