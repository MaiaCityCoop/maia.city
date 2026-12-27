// How the clothes of the measured crowd fold. A cloth that is pushed together gives way sideways: it
// lies in ridges across the push, as wide as it is stiff, which fork, run out and lean on each
// other. This solves that for an unrolled garment, a height at every place, from a list of what
// pushes: a joint that bends, a cuff that stops a sleeve, a shoulder the cloth hangs from.
import { FOLDS, type FoldName, spanOf } from '../../engine/people/look/folds';

/** The unrolled garment: turns from the front (0.25 is outside, 0.5 behind) and metres of height. */
type Place = readonly [round: number, y: number];
/** Something that pushes at a place: how much, and along which way (across the unrolled cloth, up). */
type Push = (x: number, y: number) => readonly [much: number, across: number, up: number];
type Garment = {
	girth: number;
	wide: number;
	tall: number;
	/** Metres from ridge to ridge, and how high the highest stand. */
	wave: number;
	high: number;
	pushes: Push[];
	seed: number;
};

const TAU = Math.PI * 2;
const soft = (a: number, b: number, v: number) => {
	const t = Math.min(Math.max((v - a) / (b - a), 0), 1);
	return t * t * (3 - 2 * t);
};
const dot = (x: number, y: number) => {
	const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
	return h - Math.floor(h);
};
function noise(x: number, y: number): number {
	const [i, j] = [Math.floor(x), Math.floor(y)];
	const [u, v] = [soft(0, 1, x - i), soft(0, 1, y - j)];
	const low = dot(i, j) + (dot(i + 1, j) - dot(i, j)) * u;
	const top = dot(i, j + 1) + (dot(i + 1, j + 1) - dot(i, j + 1)) * u;
	return low + (top - low) * v;
}

/** What pushes on cloth, for a garment this far around. */
const pushing = (girth: number, seed: number) => {
	const off = (x: number, at: number) => {
		const d = x - at * girth;
		return d - Math.round(d / girth) * girth;
	};
	return {
		/** Folds run out from a point like a fan: cloth is held there. */
		fan:
			(at: Place, reach: number, much: number, near = 0.02): Push =>
			(x, y) => {
				const [dx, dy] = [off(x, at[0]), y - at[1]];
				const far = Math.hypot(dx, dy) || 1e-6;
				const uneven = 0.65 + 0.7 * noise((Math.atan2(dy, dx) + 4) * 2.1 + seed, seed);
				const m = much * uneven * Math.exp(-((far / reach) ** 2)) * soft(near * 0.3, near, far);
				return [m, -dy / far, dx / far];
			},
		/** Folds along the way between two points, across which cloth is slack. */
		pull:
			(from: Place, to: Place, wide: number, much: number, sag = 0): Push =>
			(x, y) => {
				const [bx, by] = [off(to[0] * girth, from[0]), to[1] - from[1]];
				const long = Math.hypot(bx, by);
				const [cx, cy] = [bx / long, by / long];
				const [dx, dy] = [off(x, from[0]), y - from[1]];
				const t = (dx * cx + dy * cy) / long;
				const side = dx * -cy + dy * cx + sag * 4 * t * (1 - t) * Math.sign(cx || 1);
				const ends = soft(-0.08, 0.12, t) * soft(1.08, 0.75, t);
				const bent = Math.atan2(cy, cx) - ((sag * 4 * (1 - 2 * t)) / long) * Math.sign(cx || 1);
				return [much * ends * Math.exp(-((side / wide) ** 2)), -Math.sin(bent), Math.cos(bent)];
			},
		/** Rolls around the garment at a height, stronger towards one side, none quite level. */
		rolls:
			(y0: number, tall: number, much: number, to = 0, share = 0): Push =>
			(x, y) => {
				const facing = 1 - share + share * Math.cos(((x / girth - to) * TAU) as number);
				const tilt =
					0.55 * (noise(x * 9 + seed, y * 7) - 0.5) + 0.35 * Math.sin((x / girth) * TAU + seed);
				const m = much * Math.max(facing, 0) * Math.exp(-(((y - y0) / tall) ** 2));
				return [m, Math.sin(tilt), Math.cos(tilt)];
			},
		/** Slack all over, whose folds run in one slanting way: a sleeve that is turned. */
		slack:
			(much: number, angle: number, low: number, high: number): Push =>
			(x, y) => {
				const a = angle + 0.9 * (noise(x * 7 + seed * 3, y * 5) - 0.5);
				// In patches, or the garment looks like corrugated iron.
				const patch = soft(0.3, 0.75, noise(x * 9 + seed, y * 6.5 + seed * 1.7));
				const m = much * (0.25 + 1.1 * patch) * soft(low, low + 0.05, y);
				return [m * soft(high, high - 0.05, y), Math.cos(a), Math.sin(a)];
			}
	};
};

/** Grows the folds: rows from the lowest up, column 0 is the front. Metres. */
function grown({ girth, wide, tall, wave, high, pushes, seed }: Garment, low: number, top: number) {
	const n = wide * tall;
	const q = TAU / wave;
	// Lengths are counted in waves, so that a ridge is as wide as the cloth is stiff.
	const dx = (girth / wide) * q;
	const dy = ((top - low) / tall) * q;
	const [xx, xy, yy, bare] = [0, 1, 2, 3].map(() => new Float32Array(n)) as Float32Array[];
	for (let k = 0; k < n; k++) {
		const x = ((k % wide) / wide) * girth;
		const y = low + ((Math.floor(k / wide) + 0.5) / tall) * (top - low);
		let all = 0;
		for (const push of pushes) {
			const [m, a, b] = push(x, y);
			all += m;
			xx![k]! += m * a * a;
			xy![k]! += m * a * b;
			yy![k]! += m * b * b;
		}
		// Along its folds a pushed cloth is taut: that keeps them long.
		const taut = 0.4 * Math.min(all, 1.2);
		xx![k]! -= taut * 0.5;
		yy![k]! -= taut * 0.5;
		bare![k] = all;
	}
	const h = Float32Array.from(
		{ length: n },
		(_, k) => 0.12 * (noise((k % wide) * dx * 0.5 + seed, Math.floor(k / wide) * dy * 0.5) - 0.5)
	);
	const [ix, iy] = [1 / (dx * dx), 1 / (dy * dy)];
	const steep = (4 * ix + 4 * iy) ** 2;
	const step = Math.min(1.6 / (steep + 6 * (ix + iy)), 0.05);
	const rounds = Math.min(Math.ceil(16 / step), 2600);
	const [lap, next] = [new Float32Array(n), new Float32Array(n)];
	const side = (k: number, d: number) => {
		const i = k % wide;
		return k - i + ((i + d + wide) % wide);
	};
	const left = Int32Array.from({ length: n }, (_, k) => side(k, -1));
	const right = Int32Array.from({ length: n }, (_, k) => side(k, 1));
	const down = Int32Array.from({ length: n }, (_, k) => (k < wide ? k : k - wide));
	const up = Int32Array.from({ length: n }, (_, k) => (k >= n - wide ? k : k + wide));
	for (let round = 0; round < rounds; round++) {
		for (let k = 0; k < n; k++)
			lap[k] =
				(h[left[k]!]! + h[right[k]!]! - 2 * h[k]!) * ix +
				(h[up[k]!]! + h[down[k]!]! - 2 * h[k]!) * iy;
		for (let k = 0; k < n; k++) {
			const [l, r, u, d] = [left[k]!, right[k]!, up[k]!, down[k]!];
			const v = h[k]!;
			const hxx = (h[l]! + h[r]! - 2 * v) * ix;
			const hyy = (h[u]! + h[d]! - 2 * v) * iy;
			const hxy = (h[right[u]!]! + h[left[d]!]! - h[left[u]!]! - h[right[d]!]!) / (4 * dx * dy);
			const bend = (lap[l]! + lap[r]! - 2 * lap[k]!) * ix + (lap[u]! + lap[d]! - 2 * lap[k]!) * iy;
			const push = 2 * (xx![k]! * hxx + 2 * xy![k]! * hxy + yy![k]! * hyy);
			// It lies on a body: valleys are broad and shallow, ridges narrow and high.
			next[k] = v + step * (-push - bend - 0.22 * v + 0.55 * v * v - v * v * v);
		}
		h.set(next);
	}
	// Where nothing pushes, what is left of the beginning fades.
	return h.map((v, k) => high * v * soft(0.02, 0.4, bare![k]!));
}

const [ARM, LEG, TOP] = [0.31, 0.44, 0.98];
const arm = (bend: number, turn: number, seed: number): Garment => {
	const { fan, pull, rolls, slack } = pushing(ARM, seed);
	return {
		...{ girth: ARM, wide: 60, tall: 112, wave: 0.037, high: 0.0044, seed },
		pushes: [
			// The crook of the elbow, and what is pushed up around it.
			fan([0.97, 1.142], 0.085 + 0.03 * bend, 1.0 + 0.8 * bend),
			rolls(1.15, 0.08, 0.4 + 0.4 * bend, 0, 0.6),
			// From the armpit outwards over the upper arm.
			fan([0.75, 1.36], 0.115, 1.0),
			pull([0.72, 1.35], [0.22, 1.2], 0.05, 0.9, 0.01),
			// Above the cuff the sleeve is too long.
			rolls(0.97, 0.05, 1.15),
			slack(0.66, turn, 0.9, 1.4)
		]
	};
};
const leg = (bend: number, turn: number, seed: number): Garment => {
	const { fan, pull, rolls, slack } = pushing(LEG, seed);
	return {
		...{ girth: LEG, wide: 72, tall: 136, wave: 0.047, high: 0.0052, seed },
		pushes: [
			// Behind the knee, and from its sides upwards.
			fan([0.5, 0.483], 0.11 + 0.05 * bend, 1.1 + 0.8 * bend),
			pull([0.47, 0.47], [0.12, 0.58], 0.04, 0.8 + 0.5 * bend, 0.01),
			pull([0.55, 0.5], [0.86, 0.6], 0.04, 0.75 + 0.5 * bend, 0.01),
			// From the crotch over the thigh to the hip.
			fan([0.82, 0.82], 0.115, 1.05 + 0.4 * bend),
			pull([0.78, 0.8], [0.2, 0.87], 0.035, 0.6 + 0.6 * bend, 0.012),
			pull([0.72, 0.78], [0.45, 0.6], 0.04, 0.6 + 0.3 * bend, 0.01),
			// On the shoe it breaks.
			rolls(0.1, 0.075, 1.7, 0, 0.3),
			rolls(0.22, 0.08, 0.55, 0.5, 0.5),
			slack(0.56, turn, 0.1, 0.84)
		]
	};
};
const top = (kind: typeof COTTON, seed: number): Garment => {
	const { fan, pull, rolls, slack } = pushing(TOP, seed);
	const { wave, high, waist } = kind;
	return {
		...{ girth: TOP, wide: 132, tall: 96, wave, high, seed },
		pushes: [
			// From both armpits over chest and back.
			...[0.19, 0.81, 0.31, 0.69].map((at, i) => fan([at, 1.35], 0.15, 1.05 + 0.25 * (i % 2))),
			pull([0.2, 1.34], [0.06, 1.1], 0.05, 0.9, 0.02),
			pull([0.8, 1.35], [0.95, 1.05], 0.05, 0.85, 0.02),
			pull([0.3, 1.35], [0.45, 1.06], 0.055, 0.9, 0.02),
			pull([0.7, 1.34], [0.56, 1.02], 0.055, 0.9, 0.02),
			// It hangs over the hollow of the waist and is pushed together on the hip.
			rolls(1.03, 0.09, waist, 0.25, 0),
			fan([0.25, 1.06], 0.17, 0.6 + waist * 0.5),
			fan([0.75, 1.05], 0.17, 0.6 + waist * 0.5),
			// From the chest it falls to the hem.
			pull([0.09, 1.2], [0.12, 0.86], 0.05, 0.7, 0),
			pull([0.92, 1.18], [0.86, 0.84], 0.05, 0.7, 0),
			slack(kind.slack, 0.35, 0.8, 1.42)
		].map(
			(push): Push =>
				(x, y) => {
					const [m, a, b] = push(x, y);
					return [m * kind.much, a, b];
				}
		)
	};
};
const COTTON = { wave: 0.056, high: 0.0062, waist: 0.6, slack: 0.7, much: 0.9 };
const WOOL = { wave: 0.075, high: 0.0085, waist: 0.6, slack: 0.7, much: 0.88 };
const GARMENTS: Record<FoldName, Garment> = {
	shirtA: top(COTTON, 3),
	shirtB: top({ ...COTTON, waist: 0.45 }, 17),
	shirtBent: top({ ...COTTON, waist: 1.1 }, 29),
	jacketA: top(WOOL, 41),
	jacketBent: top({ ...WOOL, waist: 0.95 }, 53),
	sleeveA: arm(0, 0.5, 61),
	sleeveB: arm(0.15, 2.65, 74),
	sleeveBentA: arm(0.75, 0.65, 87),
	sleeveBentB: arm(1, 2.5, 92),
	legA: leg(0, 0.42, 101),
	legB: leg(0.1, 2.72, 114),
	legBentA: leg(0.75, 0.6, 127),
	legBentB: leg(1, 2.55, 140)
};

/** Points of a stored map, and the metres its largest byte stands for on either side of smooth. */
export const FOLD_GRID = { wide: 96, tall: 128, deep: 0.02 } as const;

/** A place between the points of a map, smoothly: across it closes, up and down it ends. */
function sampled(h: Float32Array, wide: number, tall: number, across: number, up: number): number {
	const [u, v] = [across * wide, up * tall - 0.5];
	const [i, r] = [Math.floor(u), Math.floor(v)];
	const weights = (t: number) => [
		(1 - t) ** 3 / 6,
		(3 * t ** 3 - 6 * t * t + 4) / 6,
		(-3 * t ** 3 + 3 * t * t + 3 * t + 1) / 6,
		t ** 3 / 6
	];
	const [a, b] = [weights(u - i), weights(v - r)];
	let sum = 0;
	for (let d = 0; d < 4; d++) {
		const row = Math.min(Math.max(r + d - 1, 0), tall - 1) * wide;
		for (let c = 0; c < 4; c++) sum += b[d]! * a[c]! * h[row + ((i + c - 1 + wide) % wide)]!;
	}
	return sum;
}

/** One map on the grid of the file: folds as wide as the cloth is stiff, on swells twice as wide. */
export function foldMap(name: FoldName): Float32Array {
	const own = GARMENTS[name];
	const [low, high] = spanOf(name);
	const fine = grown(own, low, high);
	const swell: Garment = {
		...own,
		...{ wide: own.wide / 2, tall: own.tall / 2, wave: own.wave * 2.1 },
		...{ high: own.high * 0.9, seed: own.seed + 7 }
	};
	const broad = grown(swell, low, high);
	const { wide, tall } = FOLD_GRID;
	return Float32Array.from({ length: wide * tall }, (_, k) => {
		const [u, v] = [(k % wide) / wide, (Math.floor(k / wide) + 0.5) / tall];
		const swells = sampled(broad, swell.wide, swell.tall, u, v);
		// On top of a swell cloth is stretched; small folds keep to its slopes and valleys.
		const small = sampled(fine, own.wide, own.tall, u, v);
		return 0.8 * small * (1 - 0.35 * soft(0, own.high, swells)) + swells;
	});
}

/** All maps in the order of FOLDS, as bytes around 128. */
export const foldBytes = (): Uint8Array =>
	Uint8Array.from(
		FOLDS.flatMap((name) => [...foldMap(name)]),
		(v) => Math.round(Math.min(Math.max(128 + (v / FOLD_GRID.deep) * 127, 0), 255))
	);
