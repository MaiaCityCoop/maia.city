// Plaster and stucco: lime and sand, pulled flat by a trowel, painted, then rained on for years.
import { clamp, type Loom, step } from './field';
import { cracked, dragged, runs, troweled } from './marks';
import { type Colour, colourOf, over, painted, shone, type Skin, times } from './skin';

export type CoatRow = {
	seed: number;
	/** Grains of sand: size and height in metres, and how much they differ in lightness; and how
	 * unevenly they show, 0 everywhere alike. */
	sand: number[];
	patchy: number;
	/** Pits where a grain fell out: how often, and how dark. */
	pits: number[];
	/** A trowel's pull: length and height in metres, and how much of it is seen in the paint. */
	trowel: number[];
	/** The paint, a second coat that shows in clouds, and these: size in metres, strength, and how
	 * far the brush drew them down. */
	paint: string;
	second: string;
	clouds: number[];
	/** Dirt that rain washed down: strength, length in metres, colour. */
	rain: number;
	washed: number;
	dirt: string;
	/** Hairline cracks: how many in a repeat, how long and how wide in metres. */
	cracks: number[];
	shine: number[];
};

export function coat(loom: Loom, row: CoatRow): Skin {
	const [size, tall, differ] = row.sand as [number, number, number];
	const pull = troweled(loom, row.trowel[0]!);
	// Paint is brushed up and down over a coat that was pulled level: clouds with both in them.
	const soft = loom.noise(row.clouds[0]!, { octaves: 5, gain: 0.6 });
	const brushed = loom.noise(row.clouds[0]! * 0.22, {
		octaves: 5,
		gain: 0.7,
		long: row.clouds[2]!
	});
	const level = loom.noise(row.clouds[0]! * 0.5, { octaves: 5, gain: 0.65, long: 0.5 });
	const clouds = soft.map((s, i) => s * 0.8 + brushed[i]! * 0.4 + level[i]! * 0.1);
	const patches = loom.noise(0.4, { octaves: 5, gain: 0.6 });
	const grains = loom.noise(size, { octaves: 2, gain: 0.7 });
	const grit = loom.grit();
	const lost = loom.noise(size * 1.15, { octaves: 3, gain: 0.8 });
	const streaks = row.rain ? runs(loom, 0.05, row.washed) : undefined;
	const spots = loom.noise(0.12, { octaves: 5, gain: 0.65 });
	const soot = row.rain
		? dragged(
				loom,
				spots.map((s) => step(0.75, 1.3, s)),
				row.washed * 0.3
			)
		: undefined;
	const cracks = row.cracks[0]
		? cracked(loom, row.cracks[0], row.cracks[1]!, row.cracks[2]!, 0.4)
		: undefined;
	/** How much sand shows here: where the trowel pressed, it went under. */
	const open = loom.field((i) =>
		clamp(1 - row.patchy * step(0.35, -0.45, patches[i]! + pull[i]! * 0.3), 0, 1)
	);
	const line = 1.25 - row.pits[0]! * 1.5;
	const pit = loom.field((i) => step(line, line + 0.55, lost[i]! + open[i]! * 0.35 - 0.2));
	const height = loom.field(
		(i) =>
			grains[i]! * tall * open[i]! -
			pit[i]! * tall * 1.6 +
			pull[i]! * row.trowel[1]! +
			patches[i]! * row.trowel[1]! * 0.8 -
			(cracks ? cracks[i]! * 0.0012 : 0)
	);
	const [paint, second, dirt] = [row.paint, row.second, row.dirt].map(colourOf) as [
		Colour,
		Colour,
		Colour
	];
	const colour = painted(loom, (i, out) => {
		over(out, paint, 1);
		over(out, second, clamp(0.45 + clouds[i]! * 0.7 + pull[i]! * row.trowel[2]!) * row.clouds[1]!);
		times(out, 1 + (grains[i]! * 0.8 + grit[i]! * 0.9) * (0.35 + 0.65 * open[i]!) * differ);
		times(out, 1 - pit[i]! * row.pits[1]!);
		if (streaks) {
			const ran = clamp(streaks[i]! * 0.5 + soot![i]! * 2.4 + clouds[i]! * 0.3 - 0.1);
			over(out, dirt, ran * row.rain * (0.55 + 0.45 * open[i]!));
		}
		if (cracks) times(out, 1 - cracks[i]! * 0.4);
	});
	return { colour, height, rough: shone(loom, colour, row.shine) };
}
