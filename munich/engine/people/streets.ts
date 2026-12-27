// The baked streets and street furniture as plain lists.
import type { Pt } from '../../city/geo';
import { CORE, inBox } from '../../city/geo';
import { PROPS, type Prop } from '../../city/layers';
import type { Baked } from '../parts';
import { BURIED } from './survey';

export type Street = { line: Pt[]; kind: string; name: string; width: number; oneway: boolean };
export type Spot = { kind: Prop; x: number; z: number };

const CARS = new Set([
	'motorway',
	'trunk',
	'primary',
	'secondary',
	'tertiary',
	'residential',
	'unclassified',
	'living_street',
	'service'
]);
/** Streets wide and fast enough to need lights, tall lamps and a proper crossing. */
const BIG = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary']);
export const drives = (s: Street) => CARS.has(s.kind);
export const isBig = (s: Street) => BIG.has(s.kind);

export const lengthOf = (line: readonly Pt[]) => {
	let sum = 0;
	for (let i = 1; i < line.length; i++)
		sum += Math.hypot(line[i]![0] - line[i - 1]![0], line[i]![1] - line[i - 1]![1]);
	return sum;
};

/** The streets that touch the centre; the far city is only a view. */
export function readStreets(baked: Baked): Street[] {
	const { kinds, names } = baked.streets.meta as { kinds: string[]; names: string[] };
	const info = baked.streets.arrays.info as Uint16Array;
	const points = baked.streets.arrays.points as Int32Array;
	const list: Street[] = [];
	let at = 0;
	for (let i = 0; i < info.length; i += 5) {
		const count = info[i + 4]!;
		const line = Array.from(
			{ length: count },
			(_, k): Pt => [points[(at + k) * 2]! / 100, points[(at + k) * 2 + 1]! / 100]
		);
		at += count;
		if (!line.some(([x, z]) => inBox(x, z, CORE))) continue;
		list.push({
			line,
			kind: kinds[info[i]!]!,
			name: names[info[i + 1]!]!,
			width: info[i + 2]! / 10,
			oneway: info[i + 3] === 1
		});
	}
	return list;
}

/** Mapped furniture that stands in the open: what the map puts on a platform below is left out. */
export function readSpots(baked: Baked): Spot[] {
	const at = baked.props.arrays.at as Int32Array;
	const buried = new Set<string>();
	for (let i = 0; i < BURIED.length; i += 3)
		buried.add(`${BURIED[i]},${BURIED[i + 1]},${BURIED[i + 2]}`);
	const list: Spot[] = [];
	for (let i = 0; i < at.length; i += 3) {
		const [kind, x, z] = [at[i]!, at[i + 1]!, at[i + 2]!];
		if (buried.has(`${kind},${x},${z}`) || !inBox(x / 100, z / 100, CORE)) continue;
		list.push({ kind: PROPS[kind]!, x: x / 100, z: z / 100 });
	}
	return list;
}
