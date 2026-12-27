// Everything that is laid of stones: walls of brick and block, setts, slabs. One set of rules, and
// what makes a brick or a granite slab is the numbers in its row: see rows.ts.
import { clamp, dice, type Field, lean, type Loom, mix, step } from './field';
import { fanned, type Laid, laid } from './layout';
import { broken, pitted, spalled, struck } from './faces';
import { type Colour, colourOf, over, painted, shone, type Skin, sunk, times } from './skin';

export type StonesRow = {
	seed: number;
	courses: number;
	long: number[];
	joint: number[];
	round: number;
	crooked: number;
	ragged: number;
	/** Arcs in one repeat and how steep their feet stand, in radians; 0 arcs are plain courses. */
	arcs: number;
	steep: number;
	/** Metres: how far stones stand out of the joint, bulge in the middle and lean to a side. */
	proud: number;
	belly: number;
	tilt: number;
	/** A face that was split and not sawn: metres across a break, metres deep, and how many times
	 * longer down than across; share of faces that
	 * frost flaked. */
	split: number[];
	flaked: number;
	/** Shells that the hammer took off its lower edge: how often, and metres deep. */
	shells: number[];
	/** Share of a face that is holes, and how long they are drawn. */
	holes: number;
	/** What the stones are coloured like, and how much they differ in lightness. */
	stones: string[];
	tone: number;
	/** Clouds of another of these colours within a stone: size in metres, strength. */
	clouds: number[];
	/** Grains of mineral: size in metres, how much they differ, and share of dark ones. */
	grains: number[];
	/** A pale or dark film that weather left: strength, and its colour. */
	film: number;
	filmed: string;
	/** What lies in the joints, how sandy it is, how much of it moss covers. */
	mortar: string;
	sand: number;
	moss: number;
	mossy: string;
	/** Metres by which mortar was smeared over the edges. */
	smear: number;
	/** Darkness of corners and hollows where little light comes. */
	shade: number;
	/** Metres of fine roughness over all. */
	grit: number;
	/** How much the shine changes, and how closely it follows lightness. */
	shine: number[];
};

/** Which of the row's colours a stone has: between two of them, light or dark by its own throw. */
function toneOf(row: StonesRow, id: number, seed: number): Colour {
	const all = row.stones.map(colourOf);
	const [a, b] = [0, 1].map((n) => all[Math.floor(dice(id, n, seed) * all.length)]!) as [
		Colour,
		Colour
	];
	const t = dice(id, 2, seed) * 0.5;
	const light = Math.exp(lean(id, 3, seed) * row.tone);
	return [0, 1, 2].map((c) => mix(a[c]!, b[c]!, t) * light) as unknown as Colour;
}

type Made = Laid & { height: Field; on: Field; flakes: Field; moss: Field };

/** The relief: stones stand out of their bed, each a little askew, with the faces of their kind. */
function relief(loom: Loom, row: StonesRow): Made {
	const lay = row.arcs ? fanned(loom, row, row.arcs, row.steep) : laid(loom, row);
	const seed = loom.next();
	const { id, edge, u, v } = lay;
	const wear = Math.max(loom.texel * 1.5, row.round * 0.7);
	const on = edge.map((e) => step(-loom.texel * 0.4, loom.texel * 0.9, e));
	const [broad, steep, drawnOut] = row.split as [number, number, number];
	const split = steep ? broken(loom, broad, steep, drawnOut) : undefined;
	const flakes = row.flaked ? spalled(loom, lay, row.flaked) : new Float32Array(on.length);
	const [often, back] = row.shells as [number, number];
	const shells = often ? struck(loom, lay, often) : undefined;
	const holes = row.holes ? pitted(loom, row.holes) : undefined;
	const grit = loom.noise(loom.texel * 7, { octaves: 2, gain: 0.8 });
	const bed = loom.noise(0.05, { octaves: 4, gain: 0.7 });
	const height = loom.field((i) => {
		const n = id[i]!;
		const rise = step(-wear * 0.6, wear, edge[i]!) * row.proud;
		const bulge = row.belly * (1 - (u[i]! ** 2 + v[i]! ** 2) / 2);
		const lies =
			lean(n, 5, seed) * row.tilt +
			row.tilt * (u[i]! * lean(n, 6, seed) + v[i]! * lean(n, 7, seed));
		// A split face falls away towards its edges, where the mason struck it off.
		const face = split ? split[i]! * step(0, steep * 1.4, edge[i]!) : 0;
		const lost = (flakes[i]! * 0.5 + (holes ? holes[i]! : 0)) * row.proud * 0.7;
		const shell = shells ? shells[i]! * back : 0;
		const stone = bulge + lies + face - shell - lost + grit[i]! * row.grit;
		const sand = bed[i]! * row.sand * 0.004 + grit[i]! * row.sand * 0.0016;
		return mix(sand, rise + stone, on[i]!);
	});
	const damp = loom.noise(0.35, { octaves: 4, gain: 0.65 });
	const moss = loom.field((i) => {
		const near = 1 - step(0, 0.004 + row.round * 0.5, edge[i]!);
		if (!row.moss) return 0;
		return near * step(1.2 - row.moss * 2, 1.5 - row.moss * 2, damp[i]! + bed[i]! * 0.9 + 0.35);
	});
	return {
		...lay,
		height,
		on,
		flakes: flakes.map((f, i) => Math.max(f, holes?.[i] ?? 0, (shells?.[i] ?? 0) * 0.4)),
		moss
	};
}

/** Grains of mineral as steps of lightness, from about -1 to 1: feldspar and quartz side by side,
 * and mica in dark flecks that lie in small heaps. */
export function minerals(loom: Loom, [size, much, dark]: number[]): Field | undefined {
	if (!much) return;
	const pale = loom.cells(size!, { jitter: 1 });
	const fine = loom.noise(size! * 1.6, { octaves: 3, gain: 0.9 });
	const heaps = loom.noise(size! * 5, { octaves: 2 });
	const flecks = loom.cells(size! * 0.8, { jitter: 1 });
	const seed = loom.next();
	return loom.field((i) => {
		const t = dice(flecks.id[i]!, 1, seed) + heaps[i]! * 0.12;
		const mica = t < dark! ? 1.9 * step(0, size! * 0.12, flecks.border[i]!) : 0;
		return (lean(pale.id[i]!, 0, seed) * 0.8 + fine[i]! * 0.7 - mica) * much!;
	});
}

export function stones(loom: Loom, row: StonesRow): Skin {
	const made = relief(loom, row);
	const { id, edge, on, flakes, moss, height } = made;
	const seed = loom.next();
	const own = Array.from({ length: made.count }, (_, n) => toneOf(row, n, seed));
	const other = Array.from({ length: made.count }, (_, n) => toneOf(row, n + 5000, seed));
	const clouds = loom.noise(row.clouds[0]!, { octaves: 5, gain: 0.62 });
	const veil = loom.noise(0.06, { octaves: 5, gain: 0.7, long: 0.6 });
	const wide = loom.noise(0.5, { octaves: 3 });
	const grain = minerals(loom, row.grains);
	const [sandy, dots] = [loom.grit(), loom.cells(0.005, { jitter: 1 })];
	const near = loom.hollow(height, 0.004);
	const far = loom.hollow(height, 0.012);
	const [mortar, filmed, mossy] = [row.mortar, row.filmed, row.mossy].map(colourOf) as [
		Colour,
		Colour,
		Colour
	];
	const deep = Math.max(0.001, row.proud, row.split[1]! * 0.7, row.shells[1]! * 0.5);
	const colour = painted(loom, (i, out) => {
		const n = id[i]!;
		over(out, own[n]!, 1);
		over(out, other[n]!, clamp((clouds[i]! * 0.6 + 0.35) * row.clouds[1]!));
		times(
			out,
			Math.exp(wide[i]! * 0.05 + clouds[i]! * 0.12 * row.clouds[1]! + (grain ? grain[i]! : 0))
		);
		const much = row.film * step(-0.1, 0.9, veil[i]! + wide[i]! * 0.5 + lean(n, 9, seed) * 0.8);
		over(out, filmed, clamp(much));
		times(out, 1 - 0.32 * flakes[i]!);
		// Mortar lies thin over the edge of a stone wherever the trowel slipped.
		const smear = row.smear * (0.4 + veil[i]! * 0.9);
		const bare = Math.min(on[i]!, smear > 0 ? step(-smear * 0.2, smear, edge[i]!) : 1);
		if (bare < 1) {
			const dot = dice(dots.id[i]!, 1, seed);
			const pebble =
				1 + row.sand * (sandy[i]! * 0.14 + (dot - 0.5) * 0.35 + (dot > 0.95 ? 0.5 : 0));
			const joint: Colour = [mortar[0] * pebble, mortar[1] * pebble, mortar[2] * pebble];
			over(out, joint, 1 - bare);
		}
		over(out, mossy, moss[i]! * (0.75 + sandy[i]! * 0.2));
		const hidden = Math.max(0, near[i]! / deep) * 1.6 + Math.max(0, far[i]! / deep) * 0.8;
		sunk(out, 1 / (1 + (hidden * row.shade) ** 1.3));
	});
	return { colour, height, rough: shone(loom, colour, row.shine) };
}
