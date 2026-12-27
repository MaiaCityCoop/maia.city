// The land beside a brook. The terrain was measured from above and smoothed, so it has pits where
// there are none and rises between them; a stream that may never run uphill then lies metres deep
// in a ravine. Here every park stream gets the even fall it has in reality, and the land around it
// is drawn to about a metre over the water; runsOf() then finds the higher water by itself.
import { type Box, inBox, type Pt } from '../../city/geo';
import { heightField, type HeightMeta } from '../../city/height';
import { bakeTerrain } from '../terrain';
import { runsOf } from './courses';
import { MEADOW } from './fall';
import { shapesOf } from './shapes';

/** Metres from the water within which the land is drawn to it, and where it is itself again. */
const NEAR = 45;
const FAR = 100;
/** How much higher the land may get for every metre away from the bank. */
const RISE = 0.05;
/** Metres from the Isar and from the wave's own place, which have banks of their own, up to which the
 * land stays as it is, and over which it then gives way. */
const KEEPS = { from: 70, over: 60 } as const;
/** Towards the south the high bank of the Isar begins, with the mill stream at its foot: there the
 * land keeps the slope that terrain.ts gives it. */
const SLOPE = { from: 2050, full: 2300 } as const;

const boxOf = (line: readonly Pt[]): Box => ({
	minX: Math.min(...line.map((p) => p[0])) - FAR,
	minZ: Math.min(...line.map((p) => p[1])) - FAR,
	maxX: Math.max(...line.map((p) => p[0])) + FAR,
	maxZ: Math.max(...line.map((p) => p[1])) + FAR
});

/** Where the Eisbach comes out from under the street. */
const WAVE: Pt = [911, -680];

type Brook = { line: readonly Pt[]; far: readonly number[]; level: ArrayLike<number> };

/** Metres from a place to a line, or `far` when it is further than that. */
function offOf(line: readonly Pt[], x: number, z: number, far: number): number {
	let off = far;
	for (let k = 1; k < line.length; k++) {
		const [a, b] = [line[k - 1]!, line[k]!];
		const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
		const t = ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1e-6);
		const u = Math.min(Math.max(t, 0), 1);
		off = Math.min(off, Math.hypot(a[0] + dx * u - x, a[1] + dz * u - z));
	}
	return off;
}

/** The terrain's heights with the land along these brooks drawn to their water. */
export function valley(
	meta: HeightMeta,
	cm: Int16Array,
	brooks: readonly Brook[],
	/** Along these nothing moves. */
	kept: readonly (readonly Pt[])[] = []
): Int16Array {
	const { box, step, cols } = meta;
	const out = cm.slice();
	const reach = brooks.map(({ line }) => boxOf(line));
	for (let i = 0; i < cm.length; i++) {
		const [x, z] = [box.minX + (i % cols) * step, box.minZ + Math.floor(i / cols) * step];
		let [off, water] = [FAR, 0];
		brooks.forEach(({ line, far, level }, n) => {
			if (!inBox(x, z, reach[n]!)) return;
			for (let k = 1; k < line.length; k++) {
				const [a, b] = [line[k - 1]!, line[k]!];
				const long = far[k]! - far[k - 1]! || 1e-6;
				if (Math.hypot(a[0] - x, a[1] - z) > FAR + long) continue;
				const t = ((x - a[0]) * (b[0] - a[0]) + (z - a[1]) * (b[1] - a[1])) / long ** 2;
				const u = Math.min(Math.max(t, 0), 1);
				const d = Math.hypot(a[0] + (b[0] - a[0]) * u - x, a[1] + (b[1] - a[1]) * u - z);
				if (d >= off) continue;
				off = d;
				water = level[Math.min(Math.round(far[k - 1]! + long * u), level.length - 1)]!;
			}
		});
		if (off >= FAR) continue;
		const land = cm[i]! / 100;
		const drawn = Math.min(
			Math.max(land, water + MEADOW - 0.2),
			water + MEADOW + 0.3 + RISE * Math.max(off - 8, 0)
		);
		const flat = Math.min(Math.max((SLOPE.full - z) / (SLOPE.full - SLOPE.from), 0), 1);
		const near = kept.reduce((d, line) => offOf(line, x, z, d), KEEPS.from + KEEPS.over);
		const free = Math.max((near - KEEPS.from) / KEEPS.over, 0);
		const share = Math.min((FAR - off) / (FAR - NEAR), 1) * flat * free;
		out[i] = Math.round((land + (drawn - land) * share) * 100);
	}
	return out;
}

/** The same for all brooks of the map. */
export function withValleys(meta: HeightMeta, cm: Int16Array): Int16Array {
	const { streams, weirs } = shapesOf();
	const wished = runsOf(streams, weirs, heightField(meta, cm), true);
	const river = wished.filter((run) => run.name.includes('Isar'));
	const [x, z] = WAVE;
	return valley(
		meta,
		cm,
		wished.filter((run) => !river.includes(run)),
		[
			...river.map((run) => run.line),
			[
				[x, z - 30],
				[x, z + 60]
			]
		]
	);
}

/** The land everything else is baked on: what was measured, with a valley for every brook. */
export async function landWithBrooks(): Promise<{ meta: HeightMeta; cm: Int16Array }> {
	const { meta, cm } = await bakeTerrain();
	return { meta, cm: withValleys(meta, cm) };
}
