// What is asked about the water once and everywhere, before anybody is near it: how high an arch may
// spring over the river, how deep a pier goes, from where to where a rope lies over a weir. The bake
// asks the very same questions of the whole map (munich/bake/tiles/water/early.ts) and keeps the
// answers, place by place; whoever asks elsewhere hears that there is no water.
import type { WaterAt } from '../../water/surface';
import { still } from '../../water/surface';

/** Steps in a metre of a place, and of the water's height and depth there. */
const [FINE, DEEP] = [100, 500];
/** More than there are steps from the middle of the city to its edge, and across it. */
const [HALF, ACROSS] = [500_000, 1_000_000];

/** Places from west to east, and from north to south where they lie level; height and depth. */
export type Early = { places: Int32Array; told: Int16Array };

const keyOf = (x: number, z: number): number => (x + HALF) * ACROSS + z + HALF;
const step = (v: number): number => Math.round(v * FINE);

/** Keeps what somebody is told: `ask` hears every question first. */
export class Kept {
	private readonly all = new Map<number, readonly [x: number, z: number, ...told: number[]]>();

	listening =
		(ask: WaterAt): WaterAt =>
		(x, z, time, out) => {
			const it = ask(x, z, time, out);
			const [u, v] = [step(x), step(z)];
			if (it) this.all.set(keyOf(u, v), [u, v, it.level, it.depth]);
			return it;
		};
	get early(): Early {
		const rows = [...this.all].sort(([a], [b]) => a - b).map(([, it]) => it);
		return {
			places: Int32Array.from(rows.flatMap((it) => it.slice(0, 2))),
			told: Int16Array.from(rows.flatMap((it) => it.slice(2).map((v) => Math.round(v * DEEP))))
		};
	}
}

export function earlyAt({ places, told }: Early): WaterAt {
	// They rise, so a place is found by halving.
	const keys = Float64Array.from({ length: places.length / 2 }, (_, i) =>
		keyOf(places[i * 2]!, places[i * 2 + 1]!)
	);
	const own = still();
	return (x, z, _, out = own) => {
		const key = keyOf(step(x), step(z));
		let [low, high] = [0, keys.length];
		while (low < high) {
			const middle = (low + high) >> 1;
			if (keys[middle]! < key) low = middle + 1;
			else high = middle;
		}
		if (keys[low] !== key) return null;
		out.level = told[low * 2]! / DEEP;
		out.depth = told[low * 2 + 1]! / DEEP;
		out.flowX = out.flowZ = out.up[0] = out.up[2] = 0;
		out.up[1] = 1;
		return out;
	};
}
