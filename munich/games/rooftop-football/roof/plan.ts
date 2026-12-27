// The sports ground on the roof of the house at the corner of Müllerstraße and Blumenstraße: where
// the pitch, its cage and the stairs in the yard are. All in metres of the game's own place, x to the
// right, y up from the pitch, z towards Müllerstraße. Pure numbers, so that a gate can ask them.
import type { HeightAt } from '../../../city/height';
import { type Body, box } from '../../../engine/body';
import type { Indoors } from '../../../engine/move/space';
import type { Place } from '../../../modules/door/contract';
import { floorOf, toCity, toPlace } from '../../../modules/play/place';
import manifest from '../manifest.json';

export const PLACE = manifest.place as unknown as Place;
/** Half the width and half the length of the cage, how high its net is, and its lower bars. */
export const CAGE = { x: 4.75, z: 6.62, high: 4.2, bars: 1.1 } as const;
/** The gate into the cage, from the terrace over the staircase wing. */
export const DOOR = { from: -4.6, to: -3.5, high: 2.1 } as const;
/** The roof: the pitch's part and the terrace behind it, a hand over the wall's face. */
export const ROOF = { x: 4.93, back: -6.62, front: 6.78 } as const;
export const TERRACE = { left: -4.93, right: 6.24, back: -10.26, rail: 1.1 } as const;
export const GOAL = { z: 5.5, wide: 1.2, high: 1.6 } as const;

/** The steel stairs in the yard, at the back wall: ten flights to and fro, two beside each other. */
export const STAIRS = {
	...{ x: -4.35, z: -12.74, long: 5.74, wide: 2.46, landing: 1.25 },
	...{ flights: 10, treads: 12 }
} as const;
const HALF = STAIRS.wide / 2;
const [L0, L1] = [STAIRS.landing, STAIRS.long - STAIRS.landing];

/** Absolute heights: the pitch, the yard at the foot of the stairs, and the metres of one flight. */
export function levels(height: HeightAt) {
	const base = floorOf(PLACE, height);
	const foot = toCity(PLACE, STAIRS.x + 0.6, STAIRS.z + 0.6);
	const yard = height(foot.x, foot.z);
	return { base, yard, each: (base - yard) / STAIRS.flights };
}
export type Levels = ReturnType<typeof levels>;

/** Metres over the yard of the stairs' surfaces at a point of them, from the lowest up. */
function* treads(u: number, v: number, each: number): Generator<number> {
	const t = Math.min(Math.max((u - L0) / (L1 - L0), 0), 1);
	const first = v < HALF ? t : 2 - t;
	// At their near end one landing more, level with the roof.
	if (u <= L0) for (let k = 0; k <= STAIRS.flights; k += 2) yield k * each;
	else for (let k = 0; k < STAIRS.flights; k += 2) yield (k + first) * each;
}

const onRoof = (x: number, z: number) =>
	(Math.abs(x) < ROOF.x && z > ROOF.back - 0.1 && z < ROOF.front) ||
	(x > TERRACE.left && x < TERRACE.right && z > TERRACE.back && z <= ROOF.back);

/** Floors for whoever walks: the roof and every flight of the stairs. */
export function floors(height: HeightAt): Indoors {
	let now: Levels | undefined;
	return {
		floor(x, y, z) {
			if (Math.abs(x - PLACE.at[0]) > 20 || Math.abs(z - PLACE.at[1]) > 20) return null;
			now ??= levels(height);
			const { base, yard, each } = now;
			const p = toPlace(PLACE, x, z);
			if (y >= base && onRoof(p.x, p.z)) return base;
			const [u, v] = [p.x - STAIRS.x, p.z - STAIRS.z];
			if (u < 0 || v < 0 || u > STAIRS.long || v > STAIRS.wide) return null;
			let best: number | null = null;
			for (const up of treads(u, v, each)) if (yard + up <= y) best = yard + up;
			return best;
		},
		free: () => null,
		// Open to the sky on all sides: from here one may rise as from any street.
		ceiling: () => null
	};
}

/** The way up on foot from the pavement of Müllerstraße: round the corner into the yard, up ten
 * flights, over the terrace and through the gate into the cage. For gates and tools. */
export const WAY_UP: readonly (readonly [x: number, z: number])[] = [
	[-7, 10],
	[-7, -16],
	[-4.9, -12.1],
	...Array.from({ length: STAIRS.flights }, (_, k) => {
		const [near, far] = [STAIRS.x + L0 / 2, STAIRS.x + STAIRS.long - L0 / 2];
		const z = STAIRS.z + (k % 2 ? 1.5 : 0.5) * HALF;
		return [[k % 2 ? far : near, z] as const, [k % 2 ? near : far, z] as const];
	}).flat(),
	[STAIRS.x + L0 / 2, -9.4],
	[-4.05, -8],
	[-4.05, -5.5],
	[0, 0]
];

type Line = readonly [x0: number, z0: number, x1: number, z1: number];
/** Bars and nets: from where to where, and between which heights over the pitch. */
export function fences(rise: number): { what: string; line: Line; low: number; high: number }[] {
	const { x, z, high } = CAGE;
	const { left, right, back, rail } = TERRACE;
	const s = STAIRS;
	const [a, c, mid] = [s.x, s.x + s.long, s.z + HALF];
	const net = { what: 'net', low: -0.15, high };
	const bar = { what: 'railing', low: -0.15, high: rail };
	const stair = { what: 'stairs', low: -rise - 0.2, high: rail };
	return [
		{ ...net, line: [-x, -z, -x, z] },
		{ ...net, line: [x, -z, x, z] },
		{ ...net, line: [-x, z, x, z] },
		{ ...net, line: [DOOR.to, -z, x, -z] },
		{ ...net, line: [-x, -z, DOOR.from, -z] },
		{ ...net, line: [DOOR.from, -z - 1.05, DOOR.from, -z], high: DOOR.high },
		{ ...bar, line: [left + 0.06, back, left + 0.06, ROOF.back] },
		{ ...bar, line: [left, back + 0.06, a, back + 0.06] },
		{ ...bar, line: [a + L0, back + 0.02, right, back + 0.02] },
		{ ...bar, line: [right - 0.06, back, right - 0.06, ROOF.back] },
		{ ...stair, line: [a, s.z, c, s.z] },
		{ ...stair, line: [c, s.z, c, back] },
		{ ...stair, line: [a, s.z, a, back], low: 2.2 - rise },
		{ ...stair, line: [a + L0, mid, a + L1, mid] },
		// Nobody creeps under the lowest flights, and nobody falls off beside the last one.
		{ ...stair, line: [a + L0, mid, a + L0, back], high: 1.95 - rise },
		{ ...stair, line: [a + L0, s.z, a + L0, mid], low: -0.1 }
	];
}

/** The bench on the terrace, with room for what players put down. */
export const BENCH = { x: 1.5, z: -7.15, long: 2.2, deep: 0.42, high: 0.46 } as const;

/** What stops whoever walks or flies here, for the city's register of solid things. */
export function solids(height: HeightAt): Body[] {
	const { base, yard } = levels(height);
	const { turn } = PLACE;
	const walls = fences(base - yard).map(({ what, line: [x0, z0, x1, z1], low, high }) => {
		const { x, z } = toCity(PLACE, (x0 + x1) / 2, (z0 + z1) / 2);
		const half = Math.hypot(x1 - x0, z1 - z0) / 2;
		const way = turn + Math.atan2(z1 - z0, x1 - x0);
		return box(what, [x, base + low, z], [half, 0.03, high - low], way, base + low);
	});
	const { x, z } = toCity(PLACE, BENCH.x, BENCH.z);
	const bench = [BENCH.long / 2, BENCH.deep / 2, BENCH.high] as const;
	return [...walls, box('bench', [x, base, z], bench, turn, base - 0.1)];
}
