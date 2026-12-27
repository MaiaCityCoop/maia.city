// What is made of many small stones: asphalt, granite, gravel.
import { clamp, dice, type Field, lean, type Loom, mix, step } from './field';
import { cracked } from './marks';
import { type Colour, colourOf, over, painted, shone, type Skin, sunk, times } from './skin';

export type AsphaltRow = {
	seed: number;
	/** Chippings: size in metres, the share that lies bare of bitumen, and how much they stand out. */
	chips: number[];
	bare: number;
	tall: number;
	bitumen: string;
	stone: string;
	/** How much the stones differ, and the share of nearly white ones. */
	tone: number;
	white: number;
	/** Pits where a chipping broke out. */
	pits: number;
	/** Where wheels and winters took the bitumen off: size of the clouds in metres, strength. */
	worn: number[];
	/** Oil and fresh bitumen that soaked in: size of a blot in metres, and how dark. */
	blots: number[];
	/** Mended places in a repeat, their size in metres, how much darker they are, and how dark
	 * their tarred seams are. */
	patches: number[];
	seams: number;
	cracks: number[];
	shine: number[];
};

/** Mended places: 0 on the old road, else the number of the patch, and metres to its edge. */
function mended(loom: Loom, [count, size]: number[]): { id: Field; edge: Field } {
	const seed = loom.next();
	const id = new Float32Array(loom.side * loom.side);
	const edge = new Float32Array(id.length).fill(1);
	const bend = [0, 1].map(() => loom.noise(size! * 0.7, { octaves: 6, gain: 0.55 }));
	const { metres, texel } = loom;
	for (let n = 0; n < count!; n++) {
		const [x, y] = [dice(n, 0, seed) * metres, dice(n, 1, seed) * metres];
		const [w, h] = [2, 3].map((k) => size! * (0.25 + dice(n, k, seed) * 0.55)) as [number, number];
		// Some are cut square with a saw, others only poured into a hole.
		const cut = dice(n, 4, seed) < 0.4;
		const stray = cut ? 0.05 : 0.42;
		const near = (v: number) => v - metres * Math.round(v / metres);
		for (let py = 0, i = 0; py < loom.side; py++)
			for (let px = 0; px < loom.side; px++, i++) {
				const dx = Math.abs(near(px * texel - x) + bend[0]![i]! * size! * stray);
				const dy = Math.abs(near(py * texel - y) + bend[1]![i]! * size! * stray);
				const inside = cut
					? Math.min(w - dx, h - dy)
					: (1 - Math.hypot(dx / w, dy / h)) * Math.min(w, h);
				if (inside > 0) id[i] = n + 1;
				if (Math.abs(inside) < edge[i]!) edge[i] = Math.abs(inside);
			}
	}
	return { id, edge };
}

/** Chippings strewn into a film: 0 between them to 1 on their tops, and which one it is. Two
 * layers, so that small ones fill what the large ones leave. */
function strewn(
	loom: Loom,
	size: number,
	open: (i: number) => number
): { top: Field; id: Int32Array } {
	const seed = loom.next();
	const top = new Float32Array(loom.side * loom.side);
	const id = new Int32Array(top.length);
	const lumpy = loom.noise(size * 0.8, { octaves: 3, gain: 0.7 });
	[1, 0.62, 0.45].forEach((part, layer) => {
		const cells = loom.cells(size * part, { jitter: 1 });
		for (let i = 0; i < top.length; i++) {
			const n = cells.id[i]! * 3 + layer;
			if (dice(n, 1, seed) > open(i)) continue;
			const reach = size * part * (0.42 + dice(n, 2, seed) * 0.2);
			const d = cells.middle[i]! / reach + lumpy[i]! * 0.2;
			const t = step(1.15, 0.2, d) * (0.6 + dice(n, 3, seed) * 0.4);
			if (t > top[i]!) {
				top[i] = t;
				id[i] = n;
			}
		}
	});
	return { top, id };
}

export function asphalt(loom: Loom, row: AsphaltRow): Skin {
	const seed = loom.next();
	const [size] = row.chips as [number];
	const worn = loom.noise(row.worn[0]!, { octaves: 6, gain: 0.62 });
	const film = loom.noise(size * 2.5, { octaves: 4, gain: 0.8 });
	const grit = loom.grit();
	const patch = row.patches[0] ? mended(loom, row.patches) : undefined;
	const cracks = row.cracks[0]
		? cracked(loom, row.cracks[0], row.cracks[1]!, row.cracks[2]!)
		: undefined;
	const [bitumen, stone] = [colourOf(row.bitumen), colourOf(row.stone)];
	const [spread, dark] = row.blots as [number, number];
	const blot = dark ? loom.noise(spread, { octaves: 7, gain: 0.62 }) : undefined;
	/** Each patch was mixed anew: how dark it came out, and how coarse. */
	const kinds = Array.from({ length: row.patches[0]! + 1 }, (_, n) =>
		n ? [dice(n, 5, seed) * 1.6 - 0.4, dice(n, 6, seed) - 0.5] : [0, 0]
	) as [dark: number, coarse: number][];
	const kind = (i: number) => kinds[patch ? patch.id[i]! : 0]!;
	const { top, id } = strewn(
		loom,
		size,
		(i) => row.bare + (worn[i]! * row.worn[1]! + kind(i)[1] * (row.patches[2] ?? 0) * 3) * 0.5
	);
	const holes = loom.cells(size * 1.6, { jitter: 1 });
	const hole = loom.field((i) => {
		const n = holes.id[i]!;
		if (dice(n, 7, seed) > row.pits) return 0;
		return step(
			1,
			0.5,
			holes.middle[i]! / (size * (0.3 + dice(n, 8, seed) * 0.5)) + film[i]! * 0.2
		);
	});
	const seam = loom.field((i) =>
		patch ? step(0.016, 0.003, patch.edge[i]!) * step(-0.2, 0.5, worn[i]!) : 0
	);
	const colour = painted(loom, (i, out) => {
		const n = id[i]!;
		over(out, bitumen, 1);
		over(out, stone, clamp(top[i]!));
		const own = top[i]! > 0.2 ? lean(n, 4, seed) * row.tone : 0;
		const slow = worn[i]! * row.worn[1]! * 0.26 - kind(i)[0] * (row.patches[2] ?? 0);
		times(out, Math.exp(own + grit[i]! * 0.07 + film[i]! * 0.07 + slow));
		if (top[i]! > 0.5 && dice(n, 5, seed) < row.white) times(out, 2.4);
		times(out, (1 - hole[i]! * 0.55) * (1 - seam[i]! * row.seams));
		if (blot) times(out, 1 - dark * step(0.42, 0.6, blot[i]! + film[i]! * 0.08));
		if (cracks) times(out, 1 - cracks[i]! * 0.5);
	});
	const height = loom.field(
		(i) =>
			(top[i]! +
				film[i]! * 0.3 +
				worn[i]! * 3 -
				hole[i]! * 1.5 +
				seam[i]! * 0.5 -
				(cracks ? cracks[i]! * 2.5 : 0)) *
			row.tall
	);
	return { colour, height, rough: shone(loom, colour, row.shine) };
}

export type GraniteRow = {
	seed: number;
	/** Size of a grain in metres; the share of grey quartz and of black mica, by area. */
	grain: number;
	quartz: number;
	mica: number;
	feldspar: string;
	grey: string;
	black: string;
	tone: number;
	/** Metres by which soft grains lie under the hard ones. */
	worn: number;
	shine: number[];
};

/** Feldspar grew first and left the rest for the others, so mica and quartz lie in ragged heaps
 * between pale grains. */
export function granite(loom: Loom, row: GraniteRow): Skin {
	const seed = loom.next();
	const bend = [0, 1].map(() => loom.noise(row.grain * 0.7, { octaves: 3, gain: 0.7 }));
	const pale = loom.cells(row.grain, { jitter: 1 });
	const heap = (long: number) => loom.noise(row.grain * 2.2, { octaves: 4, gain: 0.85, long });
	const [first, second] = [heap(1), heap(1)];
	const flakes = loom.cells(row.grain * 0.5, { jitter: 1 });
	const at = (f: Field) => loom.moved(f, bend[0]!, bend[1]!, row.grain * 0.3);
	const [mica, quartz] = [at(first), at(second)];
	const own = loom.field((i) => lean(flakes.id[i]!, 1, seed));
	const wide = loom.noise(0.12, { octaves: 3 });
	const fine = loom.noise(loom.texel * 3, { octaves: 2 });
	const [f, q, b] = [row.feldspar, row.grey, row.black].map(colourOf) as [Colour, Colour, Colour];
	/** The height of the noise below which about this share of the area lies. */
	const line = (part: number) => 0.3 * Math.log(part / (1 - part));
	const [m0, q0] = [line(row.mica), line(row.quartz)];
	const soft = new Float32Array(own.length);
	const colour = painted(loom, (i, out) => {
		over(out, f, 1);
		times(out, 1 + lean(pale.id[i]!, 2, seed) * row.tone + fine[i]! * 0.04);
		const grey = step(q0 + 0.12, q0 - 0.12, quartz[i]! + own[i]! * 0.35 + wide[i]! * 0.15);
		over(out, q, grey * (0.7 + own[i]! * 0.3));
		const dark = step(m0 + 0.1, m0 - 0.1, mica[i]! + own[i]! * 0.5 + wide[i]! * 0.2);
		over(out, b, dark * clamp(0.8 + own[i]! * 0.4));
		soft[i] = dark + grey * 0.3;
	});
	const height = loom.field((i) => (fine[i]! * 0.15 - soft[i]!) * row.worn);
	return { colour, height, rough: shone(loom, colour, row.shine) };
}

export type GravelRow = {
	seed: number;
	/** The larger and the smaller stones, metres. */
	stone: number[];
	/** How far they lie over each other, metres. */
	tall: number;
	colours: string[];
	tone: number;
	/** Darkness between them. */
	shade: number;
	shine: number[];
};

/** Layers of loose stones: each layer lies on the last wherever one of its stones happens to be. */
export function gravel(loom: Loom, row: GravelRow): Skin {
	const seed = loom.next();
	const all = row.colours.map(colourOf);
	const [large, small] = row.stone as [number, number];
	const height = new Float32Array(loom.side * loom.side).fill(-1);
	const kind = new Int32Array(height.length);
	[small, small * 1.2, mix(small, large, 0.5), large].forEach((size, layer) => {
		const heap = loom.cells(size, { jitter: 1 });
		const lumpy = loom.noise(size * 0.7, { octaves: 2 });
		for (let i = 0; i < height.length; i++) {
			const n = heap.id[i]! * 4 + layer;
			if (layer && dice(n, 1, seed) > 0.62) continue;
			// A stone is round, a little flat, and lies as it fell.
			const reach = size * (0.42 + dice(n, 2, seed) * 0.2);
			const d = heap.middle[i]! / reach + lumpy[i]! * 0.14;
			const edge = Math.min(1 - d, (heap.border[i]! / reach) * 2.2);
			if (edge <= 0) continue;
			const round = Math.sqrt(1 - (1 - Math.min(1, edge)) ** 2);
			const lies = (heap.right[i]! * lean(n, 3, seed) + heap.down[i]! * lean(n, 4, seed)) / size;
			const h = dice(n, 5, seed) * 0.8 + layer * 0.16 + (round + lies * 0.6) * (size / large) * 0.9;
			if (h > height[i]!) [height[i], kind[i]] = [h, n];
		}
	});
	const relief = height.map((h) => Math.max(-0.1, h) * row.tall);
	const hidden = loom.hollow(relief, small * 0.45);
	const wide = loom.hollow(relief, small * 1.4);
	const fine = loom.noise(loom.texel * 4, { octaves: 2, gain: 0.8 });
	const colour = painted(loom, (i, out) => {
		const n = kind[i]!;
		const [a, b] = [6, 7].map((k) => all[Math.floor(dice(n, k, seed) * all.length)]!) as [
			Colour,
			Colour
		];
		over(out, a, 1);
		over(out, b, dice(n, 8, seed) * 0.6);
		times(out, Math.exp(lean(n, 9, seed) * row.tone + fine[i]! * 0.06));
		const deep = Math.max(0, hidden[i]! + wide[i]! * 0.6) / row.tall;
		sunk(out, 1 / (1 + (deep * 2.4 * row.shade) ** 1.4));
	});
	return { colour, height: relief, rough: shone(loom, colour, row.shine) };
}
