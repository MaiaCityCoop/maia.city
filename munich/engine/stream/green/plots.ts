// The hedges and flower beds of one tile, read back from its file. The land under them lies in the
// file too, told in the order in which their shapes ask for it: a worker has no map of heights.
import type { HeightAt } from '../../../city/height';
import type { Arrays } from '../../../city/pack';
import type { Box } from '../../../city/geo';
import { cap } from '../../plants/beds';
import { type Plot, raised, readPlots, type Tuft, tuftsOn } from '../../plants/plots';
import { unwound } from '../wire';

export type PlotsMeta = { box: Box };
export type PlotsFile = { meta: PlotsMeta; arrays: Arrays };
export type Plots = {
	box: Box;
	list: Plot[];
	/** Their numbers in the whole map: the colours of a bed follow from it. */
	numbers: Uint16Array;
	/** The land as the bodies ask for it, and as the tufts do, plot by plot. */
	under: { body: Told; tufts: Told };
	/** What stops whoever walks: heights and rings of the hedges that are too high to step over. */
	hedges: Hedge[];
};
export type Hedge = { low: number; high: number; rings: [number, number][][] };
/** Steps of a height: a quarter of a centimetre. */
export const FINE = 400;
type Told = { from: Uint32Array; y: Int32Array };

const told = (many: ArrayLike<number>, y: Uint8Array): Told => {
	const from = new Uint32Array(many.length + 1);
	for (let i = 0; i < many.length; i++) from[i + 1] = from[i]! + many[i]!;
	return { from, y: unwound(y, Int32Array) };
};
/** Answers as the land did when the bake asked the same questions. */
function land({ from, y }: Told, i: number): HeightAt {
	let next = from[i]!;
	return () => {
		if (next >= from[i + 1]!) throw new Error('a bed asks for ground it never saw');
		return y[next++]! / FINE;
	};
}

export function readPlotsOf({ meta, arrays }: PlotsFile): Plots {
	const plotAt = unwound(arrays.plotAt as Uint8Array, Int32Array, 2);
	const [rows, at] = [arrays.hedges!, unwound(arrays.hedgeAt as Uint8Array, Int32Array, 2)];
	const hedges: Hedge[] = [];
	for (let row = 0, point = 0; row < rows.length; ) {
		const [low, high, many] = [rows[row]!, rows[row + 1]!, rows[row + 2]!];
		const rings = Array.from({ length: many }, (_, r) =>
			Array.from({ length: rows[row + 3 + r]! }, (): [number, number] => {
				const k = point++ * 2;
				return [at[k]! / 1000, at[k + 1]! / 1000];
			})
		);
		hedges.push({ low: low / FINE, high: high / FINE, rings });
		row += 3 + many;
	}
	return {
		...{ box: meta.box, hedges, numbers: arrays.numbers as Uint16Array },
		list: readPlots({ plots: arrays.plots!, plotAt }),
		under: {
			body: told(arrays.bodyMany!, arrays.bodyY as Uint8Array),
			tufts: told(arrays.tuftMany!, arrays.tuftY as Uint8Array)
		}
	};
}

/** The bodies of a tile's hedges, or of its beds. */
export function bodiesIn({ list, numbers, under }: Plots, hedge: boolean) {
	let answer: HeightAt = () => 0;
	const height: HeightAt = (x, z) => answer(x, z);
	const patches = (i: number) => {
		answer = land(under.body, i);
		return numbers[i]! * 3;
	};
	return raised(list, hedge, { height, cap }, patches);
}

/** The tufts of one plot of a tile. */
export const tuftsIn = ({ list, numbers, under }: Plots, i: number): Tuft[] =>
	tuftsOn(list[i]!, numbers[i]!, land(under.tufts, i));
