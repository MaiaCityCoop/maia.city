// Marble was lime mud that broke, was pressed together again and healed: clouds, and veins where it
// cracked. The same for all three; what differs is how it broke and what filled the cracks.
import { clamp, dice, type Field, type Loom, step } from './field';
import { type Colour, colourOf, over, painted, shone, type Skin, times } from './skin';

export type MarbleRow = {
	seed: number;
	ground: string;
	/** Clouds of another stone in it: colour, size in metres, strength, and how sharp their edge. */
	cloud: string;
	clouds: number[];
	/** Lumps that were stone before the mud: size in metres and strength. */
	lumps: number[];
	/** Veins: colour, metres from one to the next, width as a share of that, strength. */
	vein: string;
	veins: number[];
	/** Hair-thin veins: metres apart, strength. */
	hairs: number[];
	/** Flecks that lie in patches: strength; how level all of it lies. */
	flecks: number;
	level: number;
	shine: number[];
};

/** Lines where a slow wave crosses 0, bent by quicker ones: 1 on the vein, 0 away from it. The
 * width changes along it, and here and there it closes. */
function veined(loom: Loom, apart: number, wide: number, level: number): Field {
	const bend = [0, 1].map(() => loom.noise(apart * 0.45, { octaves: 6, gain: 0.6 }));
	const wave = loom.moved(
		loom.noise(apart * 1.6, { octaves: 2, gain: 0.4, long: 1 / level }),
		bend[0]!,
		bend[1]!,
		apart * 0.16
	);
	const open = loom.noise(apart * 0.4, { octaves: 5, gain: 0.7 });
	return loom.field((i) => {
		const thick = wide * clamp(0.6 + open[i]! * 0.95, 0, 2);
		return thick > 0.004
			? step(thick, thick * 0.25, Math.abs(wave[i]!)) * clamp(0.6 + open[i]! * 1.2)
			: 0;
	});
}

export function marble(loom: Loom, row: MarbleRow): Skin {
	const seed = loom.next();
	const [size, much, sharp] = row.clouds as [number, number, number];
	const bend = [0, 1].map(() => loom.noise(size * 0.5, { octaves: 5, gain: 0.6 }));
	const clouds = loom.moved(
		loom.noise(size, { octaves: 4, gain: 0.5 }),
		bend[0]!,
		bend[1]!,
		size * 0.2
	);
	const lumps = loom.cells(row.lumps[0]!, { jitter: 1, long: 1 / row.level });
	const heaps = loom.noise(row.lumps[0]! * 3, { octaves: 3 });
	const big = veined(loom, row.veins[0]!, row.veins[1]!, row.level);
	const small = veined(loom, row.hairs[0]!, 0.09, row.level);
	const dust = loom.noise(0.012, { octaves: 5, gain: 0.85, long: 1 / row.level });
	const where = loom.noise(0.22, { octaves: 5, gain: 0.6, long: 1 / row.level });
	const fine = loom.noise(loom.texel * 4, { octaves: 2, gain: 0.8 });
	const [ground, cloud, vein] = [row.ground, row.cloud, row.vein].map(colourOf) as [
		Colour,
		Colour,
		Colour
	];
	const colour = painted(loom, (i, out) => {
		over(out, ground, 1);
		// A cloud's rim is a little darker than its inside, as if it had dried.
		const c = clouds[i]! + dust[i]! * 0.12;
		over(out, cloud, much * step(0.5 - sharp, 0.5 + sharp, 0.5 + c * 0.6));
		times(out, 1 - 0.05 * much * step(0.09, 0, Math.abs(c * 0.6)));
		const n = lumps.id[i]!;
		const lump =
			step(0, row.lumps[0]! * 0.1, lumps.border[i]! + dust[i]! * 0.002) * dice(n, 1, seed);
		over(out, vein, row.lumps[1]! * lump * step(0.2, 0.9, heaps[i]!));
		over(out, vein, clamp(big[i]! * row.veins[2]! * (0.75 + dust[i]! * 0.35)));
		over(out, vein, clamp(small[i]! * row.hairs[1]!));
		over(out, vein, row.flecks * step(0.35, 1.1, dust[i]! + where[i]! * 0.8 - 0.35));
		times(out, 1 + fine[i]! * 0.02 + dust[i]! * (0.03 + row.flecks * 0.1));
	});
	// Polished stone is flat: only the veins, softer than the rest, lie a breath deeper.
	const height = loom.field((i) => -(big[i]! + small[i]! * 0.4) * 0.00004 + fine[i]! * 0.000008);
	return { colour, height, rough: shone(loom, colour, row.shine) };
}
