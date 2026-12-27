// A roof of plain tiles with round ends: each lies on two others, was burnt in its own corner of
// the kiln, and has had rain, soot and moss since.
import { clamp, dice, lean, type Loom, step, wrap } from './field';
import { dragged } from './marks';
import { type Colour, colourOf, over, painted, shone, type Skin, sunk, times } from './skin';

export type TilesRow = {
	seed: number;
	/** Tiles across and rows down in one repeat. */
	across: number;
	rows: number;
	/** Depth of the round end in rows, metres of thickness, and metres between two tiles. */
	arc: number;
	thick: number;
	gap: number;
	/** How far a tile slipped, in rows, and leans, in metres. */
	slip: number;
	askew: number;
	clay: string[];
	/** How much tiles differ, and the share that was burnt dark. */
	tone: number;
	burnt: number;
	/** Streaks in the clay from the press, spots of iron in it. */
	pressed: number;
	iron: number;
	/** Soot and moss where water leaves the tile, pale lichen in rings. */
	soot: number;
	moss: number;
	lichen: number;
	shade: number;
	grit: number;
	shine: number[];
};

type On = { id: Int32Array; u: Float32Array; down: Float32Array };
/** Which tile lies on top at a texel, where across it (0 to 1) and how many rows above its end. */
function covering(loom: Loom, row: TilesRow): On {
	const { side } = loom;
	const seed = loom.next();
	const ragged = loom.noise(0.012, { octaves: 2 });
	const out = {
		id: new Int32Array(side * side),
		u: new Float32Array(side * side),
		down: new Float32Array(side * side)
	};
	for (let y = 0, i = 0; y < side; y++)
		for (let x = 0; x < side; x++, i++) {
			const v = ((y + 0.5) / side) * row.rows + ragged[i]! * 0.006;
			for (let r = Math.floor(v) - 1; ; r++) {
				const own = wrap(r, row.rows);
				const u = ((x + 0.5) / side) * row.across + (own % 2 ? 0 : 0.5) + lean(own, 1, seed) * 0.03;
				const col = Math.floor(u);
				const id = own * row.across + wrap(col, row.across);
				const at = u - col;
				const turned = (at - 0.5) * lean(id, 2, seed) * 0.05;
				const end =
					r + 0.96 + lean(id, 3, seed) * row.slip + turned - row.arc * Math.abs(2 * at - 1) ** 2.4;
				if (end < v) continue;
				out.id[i] = id;
				out.u[i] = at;
				out.down[i] = end - v;
				break;
			}
		}
	return out;
}

/** Fired clay: pressed out of a mould in long streaks, with iron in it and a skin of fine sand. */
function clay(loom: Loom, row: TilesRow, on: On, seed: number): Float32Array {
	const all = row.clay.map(colourOf);
	const press = loom.noise(0.035, { octaves: 5, gain: 0.72, long: 7 });
	const cloud = loom.noise(0.07, { octaves: 5, gain: 0.6, long: 1.6 });
	const spots = loom.noise(0.02, { octaves: 4, gain: 0.75 });
	const fine = loom.noise(loom.texel * 4, { octaves: 2, gain: 0.9 });
	const pit = loom.cells(0.006, { jitter: 1 });
	const red = colourOf('#8e2f1c');
	return painted(loom, (i, out) => {
		const n = on.id[i]!;
		// Every tile shows another piece of the same clay.
		const j = (i + Math.floor(dice(n, 9, seed) * press.length)) % press.length;
		const [a, b, c] = [4, 5, 6].map((k) => all[Math.floor(dice(n, k, seed) * all.length)]!) as [
			Colour,
			Colour,
			Colour
		];
		over(out, a, 1);
		over(out, b, dice(n, 7, seed) * 0.7);
		over(out, c, clamp(0.3 + cloud[j]! * 0.6) * 0.7);
		const own = dice(n, 8, seed) < row.burnt ? -0.42 : lean(n, 10, seed) * row.tone;
		times(out, Math.exp(own + press[j]! * row.pressed + cloud[j]! * 0.05 + fine[i]! * 0.055));
		over(out, red, row.iron * step(0.75, 1.15, spots[j]! + cloud[j]! * 0.3));
		if (dice(pit.id[i]!, 1, seed) < 0.05) times(out, 1 - 0.3 * step(0.0028, 0.001, pit.middle[i]!));
	});
}

/** Old roofs grow lichen in pale rings with a hole in the middle: 0 to 1. */
function lichenOf(loom: Loom, much: number) {
	const cells = loom.cells(0.045, { jitter: 1 });
	const seed = loom.next();
	const lumps = loom.noise(0.014, { octaves: 4, gain: 0.7 });
	return loom.field((i) => {
		const n = cells.id[i]!;
		if (dice(n, 1, seed) > much) return 0;
		const r = 0.004 + dice(n, 2, seed) ** 2 * 0.014;
		const d = cells.middle[i]! / r + lumps[i]! * 0.45;
		return step(1.05, 0.8, d) * (0.45 + 0.55 * step(0.25, 0.75, d));
	});
}

export function tiles(loom: Loom, row: TilesRow): Skin {
	const seed = loom.next();
	const on = covering(loom, row);
	const wide = loom.metres / row.across;
	const high = loom.metres / row.rows;
	const grit = loom.noise(loom.texel * 6, { octaves: 3, gain: 0.8 });
	const height = loom.field((i) => {
		const [n, u, down] = [on.id[i]!, on.u[i]!, on.down[i]!];
		const side = step(0, 0.004, Math.min(u, 1 - u) * wide - row.gap / 2);
		// The end is a little rounded by the mould, and by a hundred winters.
		const lip = step(-0.001, 0.005, down * high);
		const lies = row.thick * (1.9 - down * 0.95) + lean(n, 11, seed) * row.askew;
		const bow =
			(u - 0.5) * lean(n, 12, seed) * row.askew * 2 +
			(1 - (2 * u - 1) ** 2) * lean(n, 13, seed) * row.askew;
		return (lies + bow) * (0.8 + 0.2 * lip) - (1 - side) * 0.006 + grit[i]! * row.grit;
	});
	const skin = clay(loom, row, on, seed);
	const damp = loom.noise(0.3, { octaves: 5, gain: 0.6 });
	const blots = loom.noise(0.05, { octaves: 5, gain: 0.7, long: 2 });
	const tails = dragged(
		loom,
		blots.map((b) => step(0.6, 1.2, b)),
		0.05
	);
	const lichen = lichenOf(loom, row.lichen);
	const [near, far] = [loom.hollow(height, 0.01), loom.hollow(height, 0.028)];
	const [soot, moss, pale] = ['#3a342e', '#4a4a2a', '#a79c86'].map(colourOf) as [
		Colour,
		Colour,
		Colour
	];
	const colour = painted(loom, (i, out) => {
		for (let c = 0; c < 3; c++) out[c] = skin[i * 3 + c]!;
		const [n, down] = [on.id[i]!, on.down[i]!];
		const end = step(0.75, 0, down);
		const wet = clamp(
			damp[i]! * 0.5 + 0.2 + lean(n, 14, seed) * 0.5 + end * 0.35 + tails[i]! * 0.8 - 0.3
		);
		over(out, soot, wet * row.soot);
		over(out, pale, lichen[i]! * 0.5);
		const under = clamp(Math.max(0, far[i]!) * 160);
		const green = step(0.8, 1.6, damp[i]! + blots[i]! * 0.7 + under * 0.6);
		over(out, moss, green * row.moss);
		const hidden = Math.max(0, near[i]!) / 0.0035 + Math.max(0, far[i]!) / 0.008;
		sunk(out, 1 / (1 + (hidden * row.shade) ** 1.4));
		const crack = Math.min(on.u[i]!, 1 - on.u[i]!) * wide;
		times(out, 1 - 0.6 * step(row.gap / 2 + loom.texel * 0.6, row.gap / 4, crack));
	});
	return { colour, height, rough: shone(loom, colour, row.shine) };
}
