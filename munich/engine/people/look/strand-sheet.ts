// The sheet one lock of hair is painted on (strand-paint.ts), and how a single hair is drawn on it.

/** Points across a lock and along it. */
export const WIDE = 128;
export const TALL = 256;

export type Sheet = {
	cover: Float32Array;
	tone: Float32Array;
	high: Float32Array;
	shift: Float32Array;
};

/** One hair: which point of the lock it follows, and what it brings along. */
export type Hair = {
	/** Where across it lies at a height from 0 to 1. */
	at: (v: number) => number;
	from: number;
	to: number;
	/** Half its breadth in points. */
	half: number;
	tone: number;
	high: number;
	shift: number;
	/** The ground goes round: what leaves on one side comes in on the other. */
	round?: boolean;
};

export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const soft = (t: number) => {
	const c = Math.min(Math.max(t, 0), 1);
	return c * c * (3 - 2 * c);
};

/** Lays a bit of hair over what is there. */
export function lay(
	s: Sheet,
	i: number,
	much: number,
	tone: number,
	high: number,
	shift: number
): void {
	const before = s.cover[i]!;
	const after = before + much * (1 - before);
	const own = much / Math.max(after, 1e-6);
	s.tone[i]! += (tone - s.tone[i]!) * own;
	s.high[i]! += (high - s.high[i]!) * own;
	s.shift[i]! += (shift - s.shift[i]!) * own;
	s.cover[i] = after;
}

/** A hair that runs down the lock, row by row. */
export function draw(s: Sheet, h: Hair): void {
	const [first, last] = [Math.floor(h.from * TALL), Math.ceil(h.to * TALL)];
	let before = h.at(h.from) * WIDE;
	let [low, next] = [before, before];
	for (let y = first; y < last; y++) {
		// Asked for its place in every fourth row: a hair bends no faster.
		const part = (y - first) & 3;
		if (!part) [low, next] = [h.at((y + 0.5) / TALL) * WIDE, h.at((y + 4.5) / TALL) * WIDE];
		const v = (y + 0.5) / TALL;
		const x = low + ((next - low) * part) / 4;
		// Where it runs aside, a row cuts it at a slant.
		const slant = Math.min(Math.sqrt(1 + (x - before) ** 2), 4);
		before = x;
		const along = (v - h.from) / (h.to - h.from);
		// It comes up out of others, and gets thin towards its tip.
		const half = h.half * slant * (1 - 0.75 * soft((along - 0.65) / 0.35));
		const much = soft(along / 0.06);
		const row = h.round ? ((y % TALL) + TALL) % TALL : y;
		if (row < 0 || row >= TALL) continue;
		for (let i = Math.floor(x - half - 0.5); i <= x + half + 0.5; i++) {
			const cover = Math.min(half + 0.5 - Math.abs(i + 0.5 - x), 1, 2 * half) * much;
			if (cover <= 0 || (!h.round && (i < 1 || i >= WIDE - 1))) continue;
			lay(
				s,
				row * WIDE + (h.round ? ((i % WIDE) + WIDE) % WIDE : i),
				cover,
				h.tone,
				h.high,
				h.shift
			);
		}
	}
}
