// Rain on the front of the lens. Some drops stay where they hit and dry away, others gather water
// until they are too heavy, and then run down in fits and starts and leave a row of beads. Each has
// a life of its own that follows from the second alone; it begins and ends too small to be seen.

/** Numbers for each drop: right and down from the upper left corner, radius, how long it is drawn. */
export const WORDS = 4;
const RUNNERS = 5;
const BEADS = 7;
const RESTING = 26;
/** How many times larger the largest resting drop is than the smallest. */
const SPREAD = 6;
export const MOST_DROPS = RUNNERS * (1 + BEADS) + RESTING;

const TURN = Math.PI * 2;
/** Share of a runner's life in which it only gathers water. */
const WAITS = 0.36;
/** Fits and starts on the way down, and how nearly it stands still between them. */
const STARTS = 5;
const STICKS = 0.9;

function chance(a: number, b: number, c: number): number {
	let h = Math.imul(a + 1, 374761393) ^ Math.imul(b + 1, 668265263) ^ Math.imul(c + 1, 1013904223);
	h = Math.imul(h ^ (h >>> 13), 1274126177);
	h = Math.imul(h ^ (h >>> 16), 2246822519);
	return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}
const smooth = (a: number, b: number, v: number) => {
	const t = Math.min(Math.max((v - a) / (b - a), 0), 1);
	return t * t * (3 - 2 * t);
};

type Life = { n: number; u: number };
/** Which life of a drop is lived at a second, and how far it has come. */
function lifeOf(i: number, second: number, seed: number, least: number, more: number): Life {
	const lasts = least + more * chance(i, seed, 1);
	const at = second / lasts + chance(i, seed, 2) + 100;
	const n = Math.floor(at);
	return { n, u: at - n };
}

/** Share of the way down at a share of the running time: never back, sometimes hardly on. */
const fallen = (w: number, turn: number) =>
	w - (STICKS * (Math.sin(TURN * (STARTS * w + turn)) - Math.sin(TURN * turn))) / (TURN * STARTS);

/** A runner wanders a little to both sides, always over the same places of its way. */
const strays = (down: number, turn: number) =>
	0.011 * Math.sin(down * 9 + turn * TURN) + 0.005 * Math.sin(down * 23 + turn * 40);

type Out = Float32Array;
function put(out: Out, k: number, x: number, y: number, r: number, long: number): void {
	const at = k * WORDS;
	out[at] = x;
	out[at + 1] = y;
	out[at + 2] = r;
	out[at + 3] = long;
}

/** One runner and the beads it leaves behind. */
function runner(i: number, k: number, second: number, seed: number, aspect: number, out: Out) {
	const { n, u } = lifeOf(i, second, seed, 7, 9);
	const own = seed + n * 31;
	const [x, y, turn] = [chance(i, own, 3) * aspect, chance(i, own, 4) * 0.7, chance(i, own, 5)];
	const size = 0.015 + 0.021 * chance(i, own, 6);
	const way = 1.3 - y;
	const w = Math.max((u - WAITS) / (1 - WAITS), 0);
	const down = way * fallen(w, turn);
	const ends = 1 - smooth(0.93, 1, u);
	const r = size * smooth(0, 0.02, u) * (0.55 + 0.45 * smooth(0, WAITS, u)) * ends;
	put(out, k, x + strays(down, turn), y + down, r, 1.12 + 0.35 * smooth(0, 0.1, w));
	for (let j = 0; j < BEADS; j++) {
		const at = (way * (j + 0.2 + 0.7 * chance(i * 40 + j, own, 7))) / BEADS;
		// A bead is born small under the runner and dries from then on.
		const left = smooth(0, 0.05, down - at) * (1 - 0.6 * smooth(0, 1, down - at));
		const bead = size * (0.16 + 0.3 * chance(i * 40 + j, own, 8)) * left * ends;
		const aside = (chance(i * 40 + j, own, 9) - 0.5) * size * 0.7;
		put(out, k + 1 + j, x + strays(at, turn) + aside, y + at, bead, 1.05);
	}
}

/**
 * Every drop on the glass at a second, in heights of the picture. `much` runs from 0 to 1. Returns
 * how many there are; the drop with a number keeps it, however hard it rains.
 */
export function dropsAt(
	second: number,
	much: number,
	seed: number,
	aspect: number,
	out: Float32Array
): number {
	const share = Math.min(Math.max(much, 0), 1);
	let k = 0;
	const running = Math.round(RUNNERS * share);
	for (let i = 0; i < running; i++, k += 1 + BEADS) runner(i, k, second, seed, aspect, out);
	const resting = Math.round(RESTING * share);
	for (let i = 0; i < resting; i++, k++) {
		// Every third one has run into the drop before it and lives and dries with that.
		const with_ = i % 3 === 2 ? i - 1 : i;
		const { n, u } = lifeOf(with_ + 200, second, seed, 6, 14);
		const own = seed + n * 31;
		const size = (of: number) => 0.0052 * SPREAD ** chance(of, own, 6);
		const grown = smooth(0, 0.03, u) * (1 - 0.35 * u) * (1 - smooth(0.85, 1, u));
		let [x, y] = [chance(with_, own, 3) * aspect, chance(with_, own, 4)];
		if (with_ !== i) {
			const away = 0.6 * (size(i) + size(with_));
			const way = chance(i, own, 5) * TURN;
			x += Math.cos(way) * away;
			y += Math.sin(way) * away;
		}
		put(out, k, x, y, size(i) * grown, 1.03);
	}
	return k;
}
