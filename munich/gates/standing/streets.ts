// Streets that run into houses, plain bodies left standing inside a model, and how wide the
// well-known streets are.
import type { Pt } from '../../city/geo';
import { lanesOf } from '../../engine/ground/plan/widths';
import { readStreets, type Street } from '../../engine/people/streets';
import type { Fault } from './faults';
import { drawn, holds, houseGrid, mappedGrid } from './plan';
import { baked, gone, modelled, once } from './town';

export const streets = once(() => readStreets(baked()));

/** Points on a line, so many metres apart, each with the way it runs. */
export function* walk(line: readonly Pt[], step: number): Generator<[Pt, Pt]> {
	for (let i = 1; i < line.length; i++) {
		const [[ax, az], [bx, bz]] = [line[i - 1]!, line[i]!];
		const long = Math.hypot(bx - ax, bz - az);
		if (long < 1e-6) continue;
		const way: Pt = [(bx - ax) / long, (bz - az) / long];
		for (let d = step / 2; d < long; d += step) yield [[ax + way[0] * d, az + way[1] * d], way];
	}
}

/** Metres a street runs inside a house that has no passage over it. */
export function through(): Fault[] {
	const out: Fault[] = [];
	for (const street of streets()) {
		let [inside, at, house]: [number, Pt, number] = [0, [0, 0], -1];
		for (const [spot] of walk(street.line, 0.5)) {
			const hit = houseGrid()
				.at(...spot)
				.find((h) => h.bottom < 2 && holds(h, ...spot));
			if (!hit) continue;
			if (!inside) [at, house] = [spot, hit.i];
			inside += 0.5;
		}
		const what = `${street.kind} ${street.name || 'without a name'} in house ${house}`;
		if (inside > 2) out.push({ x: at[0], z: at[1], much: inside, what });
	}
	return out;
}

/** Plain bodies of the map that are drawn although a model stands in the same place. */
export const doubled = (): Fault[] =>
	drawn()
		.filter((h) => modelled().has(h.i) && !gone().has(h.i))
		.map((h) => ({ x: h.box[0], z: h.box[1], much: h.eaves, what: `house ${h.i}` }));

/** Metres from a street's middle to the house on one side, models included; null at an open place. */
function free([x, z]: Pt, [ux, uz]: Pt): number | null {
	for (let d = 0.5; d < 45; d += 0.5) {
		const [px, pz] = [x + ux * d, z + uz * d];
		if (
			mappedGrid()
				.at(px, pz)
				.some((h) => h.bottom < 2 && holds(h, px, pz))
		)
			return d;
	}
	return null;
}
const middle = (list: number[]) => [...list].sort((a, b) => a - b)[list.length >> 1] ?? 0;

/** What counts as the street itself: not its cycle ways, its pavements and the ways to its yards. */
const WHOLE = new Set(
	'trunk,primary,secondary,tertiary,residential,unclassified,living_street,pedestrian'.split(',')
);
export type Width = {
	kerbs: number;
	lanes: number;
	houses: number;
	/** Whether it is a street for people on foot. */
	walked: boolean;
	x: number;
	z: number;
};
/** A street's carriageway from kerb to kerb with its lanes, and from house to house, in the middle. */
export function widthOfStreet(name: string): Width {
	const mine = streets().filter((s) => s.name === name && WHOLE.has(s.kind));
	const long = (s: Street) => s.line.length;
	const kerbs = middle(mine.flatMap((s) => Array(long(s)).fill(s.width) as number[]));
	const best = mine.find((s) => s.width === kerbs);
	const gaps = mine.flatMap((s) =>
		[...walk(s.line, 6)].flatMap(([at, [ux, uz]]) => {
			const [left, right] = [free(at, [-uz, ux]), free(at, [uz, -ux])];
			return left && right ? [left + right] : [];
		})
	);
	const [x, z] = best?.line[0] ?? [0, 0];
	const lanes = best ? lanesOf({ ...best, link: false }) : 0;
	return { kerbs, lanes, houses: middle(gaps), walked: best?.kind === 'pedestrian', x, z };
}
