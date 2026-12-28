// The bodies of many figures side by side in one store of points, as the graphics card takes them.
// Pure numbers: a small city has them grown and laid out beside the page (eisbach/grower.ts).
import type { Grown } from '../body/grow';
import type { Bones } from '../body/skeleton';

/** A body in the store: how it was grown and the pose it was grown in. */
export type Model = { grown: Grown; bind: Bones };

/** Numbers a point has in each list; the fourth of its place says whose it is. */
const EACH = 4;
const LISTS = ['place', 'normal', 'bones', 'shares', 'rest'] as const;

export type Store = {
	place: Int16Array;
	normal: Int8Array;
	bones: Uint8Array;
	shares: Uint8Array;
	rest: Int16Array;
	/** For each figure where its points begin, its pose while it grew, and the corners of its triangles
	 * from the finest model to the plainest; those of one body share their lists. `pared` if the
	 * finest is not here and the next stands in for it. */
	figures: { start: number; bind: Bones; lists: readonly Uint16Array[]; pared: boolean }[];
};

/** Points up to which a body is not worth going without its finest model: a beam, a dog, a board. */
const FEW = 1000;

/** The points of a body that its models from `finest` on stand on, and their triangles on these. */
function pared({ count, models }: Grown, finest: number) {
	const from = count > FEW ? finest : 0;
	const wanted = models.map((_, lod) => models[Math.max(lod, from)]!);
	const at = new Int32Array(count).fill(-1);
	for (const list of new Set(wanted)) for (const corner of list) at[corner] = 0;
	const points: number[] = [];
	for (let i = 0; i < count; i++) if (at[i] === 0) at[i] = points.push(i) - 1;
	const lists = wanted.map((list) => Uint16Array.from(list, (corner) => at[corner]!));
	return { points, lists, pared: from > 0 };
}

/** Lays them side by side, the first of them as the figure of row `first`. With `finest` above 0 the
 * models before that are left out: whoever asks for one of them gets the next. */
export function stored(models: readonly Model[], finest = 0, first = 0): Store {
	const known = new Map<Grown, ReturnType<typeof pared>>();
	const all = models.map(({ grown }) => {
		if (!known.has(grown)) known.set(grown, pared(grown, finest));
		return known.get(grown)!;
	});
	const total = all.reduce((sum, { points }) => sum + points.length, 0) * EACH;
	const out: Store = {
		...{ place: new Int16Array(total), normal: new Int8Array(total) },
		...{ bones: new Uint8Array(total), shares: new Uint8Array(total) },
		...{ rest: new Int16Array(total), figures: [] }
	};
	let o = 0;
	for (const [row, { grown, bind }] of models.entries()) {
		const { points, ...own } = all[row]!;
		out.figures.push({ start: o / EACH, bind, ...own });
		for (const point of points) {
			for (let k = 0, i = point * EACH; k < EACH; k++, i++, o++)
				for (const list of LISTS) out[list][o] = grown[list][i]!;
			out.place[o - 1] = first + row;
		}
	}
	return out;
}
