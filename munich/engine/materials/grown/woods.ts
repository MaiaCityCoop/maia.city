// Wood is a trunk that was cut lengthwise: rings of light spring wood and dark summer wood, pores
// that run with them, a knot where a branch began. Every board comes from its own place in a trunk.
import { clamp, dice, type Field, lean, type Loom, step, wrap } from './field';
import { type Colour, colourOf, over, painted, shone, type Skin, times } from './skin';

export type WoodRow = {
	seed: number;
	/** How it is laid: one sheet, long boards, or herringbone. */
	laid: 'sheet' | 'boards' | 'herringbone';
	/** A board's width and length in metres, and the gap between two. */
	board: number[];
	gap: number;
	/** Metres from ring to ring, how much they stray, and how dark summer wood is. */
	ring: number;
	stray: number;
	dark: number;
	/** Pores: length and width in metres, share, and how dark. */
	pore: number[];
	pores: number;
	black: number;
	/** Knots per square metre. */
	knots: number;
	/** Wood in spring and in summer, and what years of feet and wax left. */
	pale: string;
	deep: string;
	stain: string;
	stained: number;
	/** How much boards differ in lightness and in tint. */
	tone: number;
	/** How much its fibres differ, and metres of relief in the grain. */
	fibre: number;
	grit: number;
	shine: number[];
};

/** Which board a texel lies in, metres across it from the middle and along it, metres to its edge. */
type Laid = { id: Int32Array; across: Field; along: Field; edge: Field };
const blank = (n: number): Laid => ({
	id: new Int32Array(n),
	across: new Float32Array(n),
	along: new Float32Array(n),
	edge: new Float32Array(n).fill(1)
});

function boards(loom: Loom, row: WoodRow): Laid {
	const { side, metres, texel } = loom;
	const seed = loom.next();
	const lanes = loom.count(row.board[0]!);
	const wide = metres / lanes;
	const out = blank(side * side);
	/** Two or three boards to a lane, none meeting where its neighbours do. */
	const cuts = Array.from({ length: lanes }, (_, l) => {
		const count = Math.max(
			1,
			Math.round((metres / row.board[1]!) * (0.8 + dice(l, 1, seed) * 0.5))
		);
		const start = wrap(l * 0.618 + dice(l, 2, seed) * 0.2, 1) * metres;
		return Array.from({ length: count + 1 }, (_, n) => {
			const at = n / count + (n % count ? lean(l, n, seed) * 0.16 : 0);
			return start + at * metres;
		});
	});
	for (let y = 0, i = 0; y < side; y++)
		for (let x = 0; x < side; x++, i++) {
			const px = (x + 0.5) * texel;
			const lane = Math.min(lanes - 1, Math.floor(px / wide));
			const cut = cuts[lane]!;
			let py = (y + 0.5) * texel;
			if (py < cut[0]!) py += metres;
			let n = 0;
			while (cut[n + 1]! <= py) n++;
			out.id[i] = lane * 8 + n;
			out.across[i] = px - (lane + 0.5) * wide;
			out.along[i] = py - cut[n]!;
			out.edge[i] = Math.min(
				wide / 2 - Math.abs(out.across[i]!),
				Math.min(out.along[i]!, cut[n + 1]! - py)
			);
		}
	return out;
}

/** Strips at right angles, each ending against the side of the next, turned by an eighth. */
function herringbone(loom: Loom, row: WoodRow): Laid {
	const { side, metres, texel } = loom;
	// A strip is a whole number of widths long, and a repeat holds a whole number of zigzags.
	const per = Math.max(1, Math.round(row.board[1]! / row.board[0]!));
	const zigzag = 2 * per * row.board[0]! * Math.SQRT2;
	const strips = 2 * per * Math.max(1, Math.round(metres / zigzag));
	const wide = metres / strips / Math.SQRT2;
	const out = blank(side * side);
	const code = new Map<string, number>();
	for (let y = 0, i = 0; y < side; y++)
		for (let x = 0; x < side; x++, i++) {
			const [px, py] = [(x + 0.5) * texel, (y + 0.5) * texel];
			const [a, b] = [(px + py) / Math.SQRT2 / wide, (px - py) / Math.SQRT2 / wide];
			const [p, q] = [Math.floor(a), Math.floor(b)];
			const d = wrap(p + q, 2 * per);
			const lies = d < per;
			// Metres along the strip from its start, and across it from its middle line.
			const along = lies ? a - p + d : b - q + (d - per);
			const across = (lies ? b - q : a - p) - 0.5;
			const [ma, mb] = lies ? [p - d + per / 2, q + 0.5] : [p + 0.5, q - (d - per) + per / 2];
			const at = (v: number) => Math.round(wrap((v * wide) / Math.SQRT2, metres) / texel) % side;
			const key = `${at(ma + mb)},${at(ma - mb)}`;
			let n = code.get(key);
			if (n === undefined) code.set(key, (n = code.size));
			out.id[i] = n;
			out.across[i] = across * wide;
			out.along[i] = along * wide;
			out.edge[i] = Math.min(0.5 - Math.abs(across), along, per - along) * wide;
		}
	return out;
}

/** One sheet has no edges, so its rings are laid out to meet themselves again. */
function sheet(loom: Loom): Laid {
	const out = blank(loom.side * loom.side);
	for (let y = 0, i = 0; y < loom.side; y++)
		for (let x = 0; x < loom.side; x++, i++) {
			out.across[i] = (x + 0.5) * loom.texel;
			out.along[i] = (y + 0.5) * loom.texel;
		}
	return out;
}

/** How many rings lie between the pith and a texel, whole and broken. */
function ringsOf(loom: Loom, row: WoodRow, lies: Laid): Field {
	const seed = loom.next();
	const sway = loom.noise(0.4, { octaves: 4, gain: 0.45, long: 5 });
	const wide = loom.noise(0.09, { octaves: 2, long: 6 });
	if (row.laid === 'sheet') {
		const all = Math.round(loom.metres / row.ring);
		return lies.across.map(
			(x, i) =>
				(x / loom.metres) * all + (sway[i]! * 0.03 + wide[i]! * 0.012) * (row.stray / row.ring)
		);
	}
	const { side } = loom;
	return lies.across.map((x, i) => {
		const n = lies.id[i]!;
		// Another piece of the same slow waves for each board, or neighbours would grow alike.
		const j = Math.floor(dice(n, 1, seed) * side * side);
		const s = sway[(i + j) % (side * side)]!;
		const from = lean(n, 2, seed) * 0.12;
		const deep = 0.012 + dice(n, 3, seed) * 0.09;
		const slant = lean(n, 4, seed) * 0.05 * lies.along[i]!;
		const r = Math.hypot(x - from + slant + s * 0.012 * row.stray, deep + s * 0.02 * row.stray);
		return r / (row.ring * (0.75 + dice(n, 5, seed) * 0.7));
	});
}

/** Short dark strokes along the grain: every one is a vessel cut open. Boards that lie aslant take
 * the direction of their own length. */
function poresOf(loom: Loom, row: WoodRow, lies: Laid): Field {
	const whole = row.laid === 'sheet';
	// On a sheet a whole number of vessels has to fit side by side and end to end.
	const [long, wide] = row.pore.map((size) => (whole ? loom.metres / loom.count(size) : size)) as [
		number,
		number
	];
	const seed = loom.next();
	// Vessels stand close in some years and thin in others.
	const crowd = loom.noise(wide * 28, { octaves: 4, gain: 0.6, long: 9 });
	const shift = (n: number, k: number) => dice(n, k, seed) * 3;
	const at = (v: number, size: number) => Math.floor(v / size);
	return lies.across.map((x, i) => {
		const n = lies.id[i]!;
		const lane = at(x + shift(n, 1), wide);
		const lanes = row.laid === 'sheet' ? Math.round(loom.metres / wide) : 1e6;
		const lots = row.laid === 'sheet' ? Math.round(loom.metres / long) : 1e6;
		const own = row.laid === 'sheet' ? wrap(lane - at(shift(n, 1), wide), lanes) : lane;
		const v =
			lies.along[i]! / long + dice(own, 3, seed) + (row.laid === 'sheet' ? 0 : shift(n, 2) / long);
		const lot = Math.floor(v);
		const t = dice(own, wrap(lot, lots), seed + n);
		const often = row.pores * (row.laid === 'sheet' ? clamp(0.75 + crowd[i]! * 1.1, 0.1, 1.6) : 1);
		if (t > often) return 0;
		const half = 0.16 + dice(own, wrap(lot, lots), seed + n + 1) * 0.3;
		const from = lean(own, wrap(lot, lots), seed + n + 2) * (0.5 - half);
		return (
			step(half, half * 0.6, Math.abs(v - lot - 0.5 - from)) * (0.4 + (0.6 * (often - t)) / often)
		);
	});
}

/** Knots push the rings aside and are dark themselves: 0 to 1. */
function knotsOf(loom: Loom, much: number): Field {
	const size = 0.12;
	const cells = loom.cells(size, { jitter: 0.8, long: 1.5 });
	const seed = loom.next();
	const lumps = loom.noise(0.012, { octaves: 3 });
	return loom.field((i) => {
		const n = cells.id[i]!;
		if (dice(n, 1, seed) > much * size * size * 1.5) return 0;
		const r = 0.004 + dice(n, 2, seed) * 0.006;
		return step(
			r * 1.7,
			r * 0.5,
			Math.hypot(cells.right[i]!, cells.down[i]! * 0.9) + lumps[i]! * r * 0.5
		);
	});
}

export function wood(loom: Loom, row: WoodRow): Skin {
	const seed = loom.next();
	const lies =
		row.laid === 'boards'
			? boards(loom, row)
			: row.laid === 'sheet'
				? sheet(loom)
				: herringbone(loom, row);
	const rings = ringsOf(loom, row, lies);
	const pores = poresOf(loom, row, lies);
	const knots = knotsOf(loom, row.knots);
	const clouds = loom.noise(0.1, {
		octaves: 6,
		gain: 0.65,
		long: row.laid === 'herringbone' ? 1 : 3
	});
	const fine = loom.noise(loom.texel * 5, {
		octaves: 2,
		gain: 0.8,
		long: row.laid === 'herringbone' ? 1 : row.laid === 'boards' ? 2 : 7
	});
	// Wax and feet darken a floor in long streaks; a floor of strips has no one direction.
	const along = row.laid === 'herringbone' ? 1 : row.laid === 'boards' ? 2 : 4;
	const grit = loom.grit();
	const worn = loom.noise(0.06, { octaves: 6, gain: 0.72, long: along });
	const wide = loom.noise(0.5, { octaves: 4, long: along });
	const [pale, deep, stain] = [row.pale, row.deep, row.stain].map(colourOf) as [
		Colour,
		Colour,
		Colour
	];
	// A sheet goes round, so its last ring is followed by its first.
	const years = row.laid === 'sheet' ? Math.round(loom.metres / row.ring) : 1e6;
	const summer = rings.map((r) => {
		const t = r - Math.floor(r);
		// No two years are alike: a wet one leaves a broad dark band, a dry one hardly any.
		const year = 0.35 + dice(wrap(Math.floor(r), years), 1, seed) * 0.65;
		return step(0.35, 0.85, t) * step(1, 0.92, t) * year;
	});
	const slit = lies.edge.map((e) => step(row.gap + loom.texel * 0.7, row.gap * 0.3, e));
	// A gap narrower than a texel darkens only its share of it.
	const narrow = 0.75 * Math.min(1, row.gap / loom.texel);
	const colour = painted(loom, (i, out) => {
		const n = lies.id[i]!;
		over(out, pale, 1);
		over(
			out,
			deep,
			clamp(summer[i]! * row.dark + clouds[i]! * 0.22 + lean(n, 6, seed) * row.tone * 1.5)
		);
		times(
			out,
			Math.exp(lean(n, 7, seed) * row.tone + (fine[i]! + clouds[i]! + grit[i]! * 0.6) * row.fibre)
		);
		times(out, 1 - pores[i]! * row.black * (1.1 - summer[i]! * 0.6));
		over(out, stain, row.stained * step(-0.1, 1.3, worn[i]! + wide[i]! * 0.3 + knots[i]! * 2));
		times(out, 1 - 0.6 * knots[i]!);
		times(out, 1 - narrow * slit[i]!);
	});
	const height = loom.field(
		(i) => (summer[i]! * 0.5 - pores[i]! + fine[i]! * 0.3) * row.grit - slit[i]! * row.grit * 3
	);
	return { colour, height, rough: shone(loom, colour, row.shine) };
}
