// The masonry over the ways through the gates. The map knows houses as outlines only, and an
// outline that is open for a walker would be open up to the roof; a drone must not fly through the
// gable over an arch.
import type { HeightAt } from '../../city/height';
import type { Outline } from '../../city/outlines';
import { WAYS } from './passages';
import type { Block } from '../body';

/**
 * For each way: the metres from the paving to the stone near its sides, where the arch is lowest,
 * and the share of the way that has something above it. Measured on the models; the gate measures
 * them again.
 */
export const VAULTS: Record<string, readonly [high: number, from: number, to: number][]> = {
	'Altes Rathaus': [
		[5.3, 0, 1],
		[5.3, 0, 1],
		[4.2, 0, 1]
	],
	'Neues Rathaus': [
		[2.6, 0.02, 0.98],
		[2.8, 0.03, 0.97],
		[2.8, 0.03, 0.97],
		[2.8, 0.03, 0.97],
		[2.6, 0.02, 0.98],
		[2.6, 0.02, 0.98]
	],
	Isartor: [
		[4.4, 0.24, 1],
		[3.3, 0.38, 0.92],
		[4, 0.38, 0.92],
		[3.4, 0.38, 0.92]
	],
	'Sendlinger Tor': [[5, 0.14, 0.84]],
	Karlstor: [
		[3.8, 0.04, 0.96],
		[5.8, 0.1, 0.9],
		[3.7, 0.04, 0.96]
	],
	Dianatempel: [
		[4.3, 0.02, 0.98],
		[4.3, 0.02, 0.98],
		[4.3, 0.02, 0.98],
		[4.3, 0.02, 0.98]
	],
	Siegestor: [
		[5.6, 0.08, 0.92],
		[9.4, 0.08, 0.92],
		[5.7, 0.08, 0.92]
	],
	Justizpalast: [
		[3.5, 0, 1],
		[2.6, 0, 1]
	],
	'Alte Akademie': [
		[3.2, 0, 1],
		[3.4, 0, 1],
		[2.8, 0, 1]
	],
	Oberpollinger: [[3.8, 0, 1]],
	Antikensammlungen: [
		[3.2, 0, 1],
		[2.9, 0, 1],
		[3, 0, 1]
	],
	Staatsbibliothek: [
		[3.5, 0, 1],
		[3.2, 0, 1]
	],
	Glyptothek: [[2.6, 0, 1]],
	'Residenz Westfront': [[3.4, 0, 1]],
	Ruffinihaus: [[3.2, 0, 1]],
	'Rondell Nord': [
		[4, 0, 1],
		[3.7, 0, 1]
	],
	'Rondell Süd': [[2.9, 0, 1]],
	Gärtnerplatztheater: [[2.9, 0, 1]]
};

/** Metres from the middle of a way in which the corners of the houses above it lie. */
const BESIDE = 15;

/** West, east, north and south of every house: so a way asks only those beside it for their corners,
 * and not the whole city, which took a quarter of a second. */
function sidesOf(list: readonly Outline[]): Float64Array {
	const out = new Float64Array(list.length * 4);
	list.forEach(({ ring }, i) => {
		let [west, east, north, south] = [Infinity, -Infinity, Infinity, -Infinity];
		for (const [x, z] of ring) {
			west = Math.min(west, x);
			east = Math.max(east, x);
			north = Math.min(north, z);
			south = Math.max(south, z);
		}
		out.set([west, east, north, south], i * 4);
	});
	return out;
}

/** What hangs over every way, up to the highest roof around it. */
export function lintels(list: readonly Outline[], height: HeightAt): Block[] {
	const sides = sidesOf(list);
	const beside = (i: number, x: number, z: number) =>
		sides[i * 4]! < x + BESIDE &&
		sides[i * 4 + 1]! > x - BESIDE &&
		sides[i * 4 + 2]! < z + BESIDE &&
		sides[i * 4 + 3]! > z - BESIDE;
	return Object.entries(WAYS).flatMap(([name, ways]) =>
		ways.map(({ from: a, to: b, wide }, i): Block => {
			const [high, t0, t1] = VAULTS[name]?.[i] ?? [2.4, 0, 1];
			const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
			const k = wide / 2 / Math.hypot(dx, dz);
			const [nx, nz] = [-dz * k, dx * k];
			const at = (t: number, s: number): [number, number] => [
				a[0] + dx * t + nx * s,
				a[1] + dz * t + nz * s
			];
			const [mx, mz] = at((t0 + t1) / 2, 0);
			const around = list.filter(
				(o, i) =>
					beside(i, mx, mz) &&
					o.ring.some(([x, z]) => Math.abs(x - mx) < BESIDE && Math.abs(z - mz) < BESIDE)
			);
			const low = height(mx, mz) + high;
			return {
				rings: [[at(t0, -1), at(t1, -1), at(t1, 1), at(t0, 1)]],
				low,
				high: Math.max(low + 1, ...around.map((o) => o.base + o.top))
			};
		})
	);
}
