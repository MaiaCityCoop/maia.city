// A house as it is seen from a kilometre away: its outline on a grid of one metre, walls up to the
// eaves, and a roof of one of four plain shapes. The bake picks the shape and the way its ridge
// runs that come closest to the real roof (bake/tiles/far.ts).
import { ShapeUtils, Vector2 } from 'three';
import type { Pt } from '../../../city/geo';

/** flat: a deck at the eaves; level: a deck half way up the roof; gable and hip: two long slopes to
 * one ridge, whose ends stand upright or lean as well. */
export const SHAPES = ['flat', 'level', 'gable', 'hip'] as const;
export type Shape = (typeof SHAPES)[number];

/** A piece of roof that looks one way: places as x, z and share of the roof's height; triples. */
export type Slab = { spots: [x: number, z: number, up: number][]; faces: number[]; wall: boolean };

function laid(outer: readonly Slab['spots'][number][], holes: readonly Pt[][] = []): number[] {
	const plan = (ring: readonly (readonly number[])[]) => ring.map((p) => new Vector2(p[0], p[1]));
	const [first, ...rest] = [plan(outer), ...holes.map(plan)];
	const faces = ShapeUtils.triangulateShape(first!, rest) as number[][];
	return faces.flat();
}

type Side = { x: number; z: number; off: number; on: number };

/** Two slopes on both sides of a ridge that runs at `angle` through the middle of a ring. */
function ridged(ring: readonly Pt[], angle: number, hip: boolean): Slab[] {
	const [c, s] = [Math.cos(angle), Math.sin(angle)];
	const off = ring.map(([x, z]) => x * -s + z * c);
	const [low, high] = [Math.min(...off), Math.max(...off)];
	const middle = (low + high) / 2;
	const all: Side[] = ring.map(([x, z], i) => ({
		...{ x, z, on: x * c + z * s },
		// A corner right on the ridge belongs to one side.
		off: off[i]! - middle || 1e-6
	}));
	/** Where the ring crosses the line of the ridge, by the corner before it. */
	const cuts = new Map<number, Side>();
	all.forEach((a, i) => {
		const b = all[(i + 1) % all.length]!;
		if (a.off > 0 === b.off > 0) return;
		const t = a.off / (a.off - b.off);
		cuts.set(i, { off: 0, on: a.on + (b.on - a.on) * t, x: 0, z: 0 });
	});
	const row = [...cuts.values()].sort((a, b) => a.on - b.on);
	row.forEach((cut, k) => {
		const other = row[k % 2 ? k - 1 : k + 1] ?? cut;
		const room = Math.abs(other.on - cut.on) / 2;
		const inwards = hip ? Math.min((high - low) / 2, room) * (k % 2 ? -1 : 1) : 0;
		cut.x = (cut.on + inwards) * c - middle * s;
		cut.z = (cut.on + inwards) * s + middle * c;
	});
	const slabs: Slab[] = [];
	for (const left of [true, false]) {
		const spots: Slab['spots'] = [];
		all.forEach((a, i) => {
			if (a.off > 0 === left) spots.push([a.x, a.z, 0]);
			const cut = cuts.get(i);
			if (cut) spots.push([cut.x, cut.z, 1]);
		});
		if (spots.length > 2) slabs.push({ spots, faces: laid(spots), wall: false });
	}
	for (const [i, cut] of cuts) {
		const [a, b] = [all[i]!, all[(i + 1) % all.length]!];
		const spots: Slab['spots'] = [
			[a.x, a.z, 0],
			[b.x, b.z, 0],
			[cut.x, cut.z, 1]
		];
		slabs.push({ spots, faces: [0, 1, 2], wall: !hip });
	}
	return slabs;
}

/** The roof over an outline and its yards. */
export function lidOver(rings: readonly Pt[][], shape: Shape, angle: number): Slab[] {
	const [outer, ...yards] = rings;
	if (shape === 'gable' || shape === 'hip') return ridged(outer!, angle, shape === 'hip');
	const up = shape === 'level' ? 0.5 : 0;
	const spots = rings.flat().map(([x, z]): Slab['spots'][number] => [x, z, up]);
	return [
		{
			spots,
			faces: laid(
				outer!.map(([x, z]) => [x, z, up]),
				yards
			),
			wall: false
		}
	];
}
