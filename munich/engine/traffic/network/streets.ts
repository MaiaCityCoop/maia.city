// The mapped streets a car may use, cut at every place where two of them meet.
import type { Box, Pt } from '../../../city/geo';
import { PROPS } from '../../../city/layers';
import type { Baked } from '../../parts';

export type Street = {
	kind: string;
	name: string;
	width: number;
	oneway: boolean;
	line: Pt[];
	/** A one-way street that buses use the other way as well, in a lane of their own. */
	contra?: boolean;
};

/** Bigger means it goes first. A kind that is not here carries no cars, pedestrian zones above all. */
export const RANK: Record<string, number> = {
	trunk: 6,
	primary: 5,
	secondary: 4,
	tertiary: 3,
	unclassified: 2,
	residential: 2,
	living_street: 1
};

/** The centre and a block around it: beyond it cars leave the drawn world and others come in. */
const REGION = { minX: -1130, minZ: -1190, maxX: 1130, maxZ: 1060 } as const;
export type Inside = (p: Pt) => boolean;
const within =
	(b: Box): Inside =>
	([x, z]) =>
		x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ;
export const inRegion = within(REGION);
/** Round the stadium, far from the region: nobody drives there, but cars stand at the kerbs. */
export const inGiesing = within({ minX: -560, minZ: 2420, maxX: 760, maxZ: 3290 });

export function readStreets(baked: Baked): Street[] {
	const meta = baked.streets.meta as { kinds: string[]; names: string[] };
	const info = baked.streets.arrays.info as Uint16Array;
	const points = baked.streets.arrays.points as Int32Array;
	const out: Street[] = [];
	let at = 0;
	for (let i = 0; i < info.length; i += 5) {
		const count = info[i + 4]!;
		const line = Array.from(
			{ length: count },
			(_, k): Pt => [points[(at + k) * 2]! / 100, points[(at + k) * 2 + 1]! / 100]
		);
		at += count;
		out.push({
			kind: meta.kinds[info[i]!]!,
			name: meta.names[info[i + 1]!]!,
			width: info[i + 2]! / 10,
			oneway: info[i + 3] === 1,
			line
		});
	}
	return out;
}

export function readProps(baked: Baked, kind: (typeof PROPS)[number]): Pt[] {
	const at = baked.props.arrays.at as Int32Array;
	const want = PROPS.indexOf(kind);
	const out: Pt[] = [];
	for (let i = 0; i < at.length; i += 3)
		if (at[i] === want) out.push([at[i + 1]! / 100, at[i + 2]! / 100]);
	return out;
}

export const keyOf = (p: Pt) => `${Math.round(p[0] * 100)},${Math.round(p[1] * 100)}`;

/** Parts of a line inside a region, each cut exactly at its edge. */
export function clip(line: Pt[], inside: Inside = inRegion): Pt[][] {
	const out: Pt[][] = [];
	let now: Pt[] = [];
	for (let i = 0; i < line.length; i++) {
		const p = line[i]!;
		const before = line[i - 1];
		if (before && inside(before) !== inside(p)) {
			const edge = crossing(before, p, inside);
			now.push(edge);
			if (inside(before)) {
				out.push(now);
				now = [];
			}
		}
		if (inside(p)) now.push(p);
	}
	if (now.length > 1) out.push(now);
	return out;
}

function crossing(a: Pt, b: Pt, inside: Inside): Pt {
	let [lo, hi] = [0, 1];
	const at = (t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
	const first = inside(a);
	for (let i = 0; i < 24; i++) {
		const mid = (lo + hi) / 2;
		if (inside(at(mid)) === first) lo = mid;
		else hi = mid;
	}
	return at(lo);
}
