// Metal under the open sky: copper that years of running water turned green, zinc with its dull
// bloom, and leaves of gold laid on by hand.
import { clamp, dice, lean, type Loom, step, wrap } from './field';
import { tongues } from './marks';
import { type Colour, colourOf, over, painted, shone, type Skin, times } from './skin';

export type SheetRow = {
	seed: number;
	/** Bare or oldest metal, the bloom on it, the freshest bloom, and what water washed down. */
	metal: string;
	bloom: string;
	fresh: string;
	washed: string;
	/** Years of rain as a share: how far the bloom has closed over the metal. */
	years: number;
	/** Runs of water: width and length in metres, and how strongly they show. */
	water: number[];
	run: number;
	/** Fine mottling, and metres by which the sheet is dented. */
	mottle: number;
	dents: number;
	shine: number[];
};

export function sheet(loom: Loom, row: SheetRow): Skin {
	const [wide, long] = row.water as [number, number];
	const first = tongues(loom, wide, long);
	const second = tongues(loom, wide * 1.6, long * 1.3, 3);
	const thin = tongues(loom, wide * 0.35, long * 0.7, 1.6);
	const cloud = loom.noise(0.35, { octaves: 4, gain: 0.5, long: 2 });
	const crust = loom.noise(0.016, { octaves: 4, gain: 0.7, long: 6 });
	const fine = loom.noise(loom.texel * 3, { octaves: 1, long: 8 });
	const dents = loom.noise(0.4, { octaves: 2 });
	const [metal, bloom, fresh, washed] = [row.metal, row.bloom, row.fresh, row.washed].map(
		colourOf
	) as [Colour, Colour, Colour, Colour];
	const old = loom.field((i) =>
		clamp(row.years + second[i]! * row.run * 0.6 + cloud[i]! * 0.15 + crust[i]! * row.mottle * 0.3)
	);
	const colour = painted(loom, (i, out) => {
		over(out, metal, 1);
		over(out, bloom, old[i]!);
		over(out, fresh, clamp((first[i]! + cloud[i]! * 0.5) * row.run) * old[i]!);
		over(
			out,
			washed,
			clamp(step(0.3, 0.75, thin[i]!) * 0.8 + step(0.5, 0.9, second[i]!) * 0.5) * row.run
		);
		const slow = second[i]! * 0.06 + first[i]! * 0.05 + thin[i]! * 0.05;
		times(out, Math.exp(slow * row.run * 1.6 + (crust[i]! * 0.06 + fine[i]! * 0.03) * row.mottle));
	});
	const height = loom.field((i) => dents[i]! * row.dents + (old[i]! + crust[i]! * 0.3) * 0.00012);
	return { colour, height, rough: shone(loom, colour, row.shine) };
}

export type LeafRow = {
	seed: number;
	/** Leaves along one repeat, and the share of each that lies on its neighbour. */
	leaves: number;
	lap: number;
	gold: string;
	/** The red ground under the gold, how much shines through, and the share worn quite bare. */
	bole: string;
	thin: number;
	bare: number;
	/** How much leaves differ, and metres of creases. */
	tone: number;
	creases: number;
	shine: number[];
};

export function leaf(loom: Loom, row: LeafRow): Skin {
	const seed = loom.next();
	const { side } = loom;
	const tear = loom.noise(0.016, { octaves: 4, gain: 0.6 });
	const brush = loom.noise(0.05, { octaves: 5, gain: 0.6, long: 2.5 });
	const cloud = loom.noise(0.09, { octaves: 5, gain: 0.6 });
	const specks = loom.noise(0.012, { octaves: 4, gain: 0.8 });
	const heaps = loom.noise(0.13, { octaves: 3 });
	const crease = loom.noise(0.02, { octaves: 4, gain: 0.6 });
	const own = new Int32Array(side * side);
	const twice = loom.field((i, x, y) => {
		// The picture's own edge runs through leaves and not along a lap, where packing would show it.
		const [u, v] = [x, y].map((p) => ((p + 0.5) / side) * row.leaves + 0.37) as [number, number];
		const lost = tear[i]! * 0.02;
		const line = Math.floor(v + lost);
		const across = u + lost + dice(wrap(line, row.leaves), 1, seed);
		const col = Math.floor(across);
		own[i] = wrap(line, row.leaves) * row.leaves + wrap(col, row.leaves);
		return across - col < row.lap || v + lost - line < row.lap ? 1 : 0;
	});
	const bare = loom.field((i) =>
		step(1.62 - row.bare * 6, 1.8 - row.bare * 6, specks[i]! * 0.75 + heaps[i]! * 0.8)
	);
	const [gold, bole] = [colourOf(row.gold), colourOf(row.bole)];
	const colour = painted(loom, (i, out) => {
		over(out, gold, 1);
		times(out, Math.exp(lean(own[i]!, 2, seed) * row.tone + twice[i]! * 0.018 + brush[i]! * 0.016));
		over(out, bole, row.thin * step(0.2, 1.2, cloud[i]!) * (1 - twice[i]! * 0.7));
		over(out, bole, bare[i]! * 0.85);
		times(out, 1 - bare[i]! * 0.45);
	});
	const height = loom.field(
		(i) => twice[i]! * 0.00004 + crease[i]! * row.creases - bare[i]! * 0.00012
	);
	return { colour, height, rough: shone(loom, colour, row.shine) };
}
