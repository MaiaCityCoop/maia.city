// What grows or settles: grass, bark, cloth, and the dirt on a pane of glass.
import { clamp, dice, lean, type Loom, mix, step } from './field';
import { drawn, dragged } from './marks';
import { type Colour, colourOf, over, painted, shone, type Skin, sunk, times } from './skin';

export type LawnRow = {
	seed: number;
	/** Blades per square metre, their length and width in metres, and how far they stand up. */
	blades: number;
	blade: number[];
	tall: number;
	/** Young and old green, dry straw and its share, and the earth below. */
	greens: string[];
	straw: string;
	dry: number;
	earth: string;
	tone: number;
	shade: number;
	shine: number[];
};

/** Every blade is drawn by itself, the lowest first; those above lie in the light. */
export function lawn(loom: Loom, row: LawnRow): Skin {
	const { metres, side } = loom;
	const seed = loom.next();
	const count = Math.min(120_000, Math.round(row.blades * metres * metres));
	const height = new Float32Array(side * side);
	const paint = new Float32Array(side * side * 3);
	const greens = row.greens.map(colourOf);
	const [straw, earth] = [colourOf(row.straw), colourOf(row.earth)];
	const soil = loom.noise(0.02, { octaves: 5, gain: 0.7 });
	for (let i = 0; i < height.length; i++)
		for (let c = 0; c < 3; c++) paint[i * 3 + c] = earth[c]! * (1 + soil[i]! * 0.3);
	const out: [number, number, number] = [0, 0, 0];
	for (let n = 0; n < count; n++) {
		const up = n / count;
		const throwOf = (k: number) => dice(n, k, seed);
		const [a, b] = [2, 3].map((k) => greens[Math.floor(throwOf(k) * greens.length)]!) as [
			Colour,
			Colour
		];
		out[0] = out[1] = out[2] = 0;
		over(out, a, 1);
		over(out, b, throwOf(4) * 0.6);
		if (throwOf(5) < row.dry * (1.3 - up * 0.6)) over(out, straw, 0.45 + throwOf(6) * 0.5);
		// Deep down hardly any light arrives, and blades that lean towards the sun shine.
		times(out, Math.exp(lean(n, 7, seed) * row.tone) * mix(1 - row.shade * 0.75, 1, up ** 0.8));
		const long = row.blade[0]! * (0.35 + throwOf(8) * 0.9);
		const stroke = {
			x: throwOf(0) * metres,
			y: throwOf(1) * metres,
			turn: throwOf(9) * Math.PI * 2,
			long,
			wide: row.blade[1]! * (0.6 + throwOf(10) * 0.8),
			bend: lean(n, 11, seed) * long * 0.22
		};
		const [r, g, bl] = out;
		drawn(loom, stroke, (i, s, t) => {
			const taper = step(1, 0.35, s);
			if (Math.abs(t) > 0.25 + 0.75 * taper) return;
			// A blade is folded along its middle, dark at its foot and light at its tip.
			const fold = 1 + t * 0.16 - 0.1 * step(0.2, 0, Math.abs(t));
			const light = fold * (0.86 + s * 0.14);
			paint[i * 3] = r * light;
			paint[i * 3 + 1] = g * light;
			paint[i * 3 + 2] = bl * light;
			height[i] = (up * 0.8 + (s * 0.5 + 0.5) * 0.3 - Math.abs(t) * 0.12) * row.tall;
		});
	}
	const hidden = loom.hollow(height, row.blade[1]! * 1.6);
	const colour = painted(loom, (i, o) => {
		for (let c = 0; c < 3; c++) o[c] = paint[i * 3 + c]!;
		sunk(o, 1 / (1 + Math.max(0, hidden[i]! / row.tall) * 2.2 * row.shade));
	});
	return { colour, height, rough: shone(loom, colour, row.shine) };
}

export type BarkRow = {
	seed: number;
	/** Plates: width in metres, how many times longer than wide, metres of depth. */
	plate: number;
	long: number;
	deep: number;
	/** Strips that lift off, by share, and how far the ridges weave. */
	lifted: number;
	weave: number;
	bark: string;
	pale: string;
	crack: string;
	tone: number;
	shade: number;
	shine: number[];
};

/** A trunk grows and its skin does not: it tears into long plates, and strips of it lift off. */
export function bark(loom: Loom, row: BarkRow): Skin {
	const seed = loom.next();
	const sway = loom.noise(row.plate * 5, { octaves: 3, long: 3 });
	const kink = loom.noise(row.plate * 1.2, { octaves: 5, gain: 0.6, long: 2 });
	const plates = loom.cells(row.plate, { long: row.long, jitter: 1 });
	const thin = loom.cells(row.plate * 0.42, { long: row.long * 1.3, jitter: 1 });
	const bent = (f: Float32Array) =>
		loom.moved(
			f,
			sway.map((s, i) => s * 1.6 + kink[i]! * 0.5),
			kink,
			row.weave
		);
	const [edge, small] = [bent(plates.border), bent(thin.border)];
	const own = bent(loom.field((i) => lean(plates.id[i]!, 1, seed)));
	const strip = bent(loom.field((i) => dice(thin.id[i]!, 2, seed)));
	const fibre = loom.noise(0.008, { octaves: 3, gain: 0.6, long: 6 });
	const lumps = loom.noise(0.03, { octaves: 5, gain: 0.65, long: 1.6 });
	const height = loom.field((i) => {
		const ridge = step(0, row.plate * 0.3, edge[i]!) * (0.75 + own[i]! * 0.3);
		// A strip comes off at one end first and stands away from the trunk there.
		const lift = strip[i]! < row.lifted ? step(0, row.plate * 0.05, small[i]!) * 0.45 : 0;
		const split = step(0, row.plate * 0.06, small[i]!) * 0.14;
		return (ridge + lift + split + lumps[i]! * 0.16 + fibre[i]! * 0.05) * row.deep;
	});
	const [near, far] = [loom.hollow(height, 0.004), loom.hollow(height, 0.016)];
	const wide = loom.noise(0.3, { octaves: 4 });
	const [base, pale, crack] = [row.bark, row.pale, row.crack].map(colourOf) as [
		Colour,
		Colour,
		Colour
	];
	const colour = painted(loom, (i, out) => {
		over(out, base, 1);
		const lift = strip[i]! < row.lifted ? step(0, row.plate * 0.05, small[i]!) : 0;
		over(out, pale, clamp(lift * (0.55 + own[i]! * 0.3) + lumps[i]! * 0.16));
		times(
			out,
			Math.exp(own[i]! * row.tone + fibre[i]! * 0.09 + lumps[i]! * 0.07 + wide[i]! * 0.07)
		);
		const deep = (Math.max(0, near[i]!) * 1.8 + Math.max(0, far[i]!)) / row.deep;
		over(out, crack, clamp(deep * 1.5 * row.shade));
	});
	return { colour, height, rough: shone(loom, colour, row.shine) };
}

export type VelvetRow = {
	seed: number;
	cloth: string;
	/** Metres from tuft to tuft, how much tufts differ, and metres they stand. */
	tuft: number;
	tone: number;
	tall: number;
	/** Where a hand stroked the pile the other way: size in metres, strength. */
	stroked: number[];
	shine: number[];
};

export function velvet(loom: Loom, row: VelvetRow): Skin {
	const nap = loom.noise(row.tuft * 2, { octaves: 3, gain: 0.8, long: 1.4 });
	const folds = loom.noise(row.stroked[0]!, { octaves: 5, gain: 0.6 });
	const lies = loom.noise(0.02, { octaves: 4, gain: 0.7 });
	const grit = loom.grit();
	const [cloth, sheen] = [colourOf(row.cloth), colourOf('#c98a8f')];
	const colour = painted(loom, (i, out) => {
		over(out, cloth, 1);
		// Tufts that stand towards the light show their pale sides.
		over(out, sheen, clamp((nap[i]! + grit[i]!) * row.tone * 0.2));
		times(
			out,
			Math.exp(
				nap[i]! * row.tone +
					grit[i]! * row.tone * 0.9 +
					(folds[i]! + lies[i]! * 0.7) * row.stroked[1]! -
					Math.max(0, -nap[i]! - 0.3) * row.tone * 3
			)
		);
	});
	const height = loom.field((i) => (nap[i]! * 0.4 + lies[i]! * 1.6) * row.tall);
	return { colour, height, rough: shone(loom, colour, row.shine) };
}

export type DirtRow = {
	seed: number;
	dust: string;
	dark: string;
	/** Specks of dust: size in metres, and how much they differ. */
	speck: number[];
	/** Dried drops: metres across, share of places with one, strength. */
	drops: number[];
	/** Metres that rain drew the dust down, and strength. */
	run: number[];
	clouds: number;
	shine: number[];
};

/** Its height says how much of the pane it covers; the shader reads it from the roughness. */
export function dirt(loom: Loom, row: DirtRow): Skin {
	const seed = loom.next();
	const [size, much] = row.speck as [number, number];
	const specks = loom.noise(size, { octaves: 3, gain: 0.9 });
	const grit = loom.grit();
	const clouds = loom.noise(0.3, { octaves: 6, gain: 0.7 });
	const drops = loom.cells(row.drops[0]!, { jitter: 1 });
	const lumps = loom.noise(row.drops[0]! * 0.35, { octaves: 5, gain: 0.7 });
	const spots = loom.field((i) => {
		const n = drops.id[i]!;
		if (dice(n, 1, seed) > row.drops[1]!) return 0;
		const r = row.drops[0]! * (0.1 + dice(n, 2, seed) ** 2 * 0.3);
		return (
			step(1.15, 0.75, drops.middle[i]! / r + lumps[i]! * 0.6) * (0.5 + dice(n, 3, seed) * 0.5)
		);
	});
	const tails = dragged(loom, spots, row.run[0]!);
	const cover = loom.field((i) => {
		const dust = 0.46 + clouds[i]! * row.clouds + (specks[i]! * 0.6 + grit[i]! * 0.75) * much;
		return clamp(dust * (1 - spots[i]! * row.drops[2]!) * (1 - tails[i]! * row.run[1]!), 0.02, 1);
	});
	const [dust, dark] = [colourOf(row.dust), colourOf(row.dark)];
	const colour = painted(loom, (i, out) => {
		over(out, dark, 1);
		over(out, dust, cover[i]! ** 1.6 + grit[i]! * much * 0.6 * cover[i]!);
	});
	const rough = cover.map((c) => (c - 0.46) * (row.shine[0]! / 0.18));
	return { colour, height: cover.map((c) => c * 0.0002), rough };
}
