// Marks that something moving leaves: a trowel's pull, a blade of grass, a crack that runs, water
// that ran down. Each is drawn texel by texel onto the loom and goes round its edges.
import { dice, type Field, lean, type Loom, step, wrap } from './field';

export type Stroke = {
	/** The middle in metres, the way it points (0 is right, a quarter turn is down), its sizes. */
	x: number;
	y: number;
	turn: number;
	long: number;
	wide: number;
	/** Metres its ends hang to one side. */
	bend?: number;
};

/** Visits every texel a stroke covers, with the place on it: -1 to 1 along and across. */
export function drawn(
	loom: Loom,
	{ x, y, turn, long, wide, bend = 0 }: Stroke,
	mark: (i: number, along: number, across: number) => void
): void {
	const { side, texel } = loom;
	const [c, s] = [Math.cos(turn), Math.sin(turn)];
	const half = Math.max(wide / 2, texel * 0.5);
	const away = half + Math.abs(bend);
	const [rx, ry] = [
		Math.abs(c) * (long / 2) + Math.abs(s) * away,
		Math.abs(s) * (long / 2) + Math.abs(c) * away
	];
	const [x0, x1] = [Math.floor((x - rx) / texel), Math.ceil((x + rx) / texel)];
	const [y0, y1] = [Math.floor((y - ry) / texel), Math.ceil((y + ry) / texel)];
	for (let py = y0; py <= y1; py++)
		for (let px = x0; px <= x1; px++) {
			const [dx, dy] = [(px + 0.5) * texel - x, (py + 0.5) * texel - y];
			const along = ((dx * c + dy * s) * 2) / long;
			if (along < -1 || along > 1) continue;
			const across = (dy * c - dx * s - bend * along * along) / half;
			if (across < -1 || across > 1) continue;
			mark(wrap(py, side) * side + wrap(px, side), along, across);
		}
}

/** Overlapping pulls of a trowel: each lies a hair over the last and pushed a small ridge aside.
 * About -1 to 1. */
export function troweled(loom: Loom, long: number, level = 0): Field {
	const { metres } = loom;
	const seed = loom.next();
	const out = new Float32Array(loom.side * loom.side);
	const wide = long * 0.32;
	const count = Math.min(4000, Math.round((metres * metres * 3.2) / (long * wide)));
	const comb = loom.noise(loom.texel * 3, { octaves: 2 });
	const teeth = Math.min(90, loom.side - 1);
	for (let n = 0; n < count; n++) {
		const own = lean(n, 5, seed) * 0.55;
		const at = {
			x: dice(n, 0, seed) * metres,
			y: dice(n, 1, seed) * metres,
			turn: lean(n, 2, seed) * (1.5 - level * 1.3),
			long: long * (0.6 + dice(n, 3, seed) * 0.8),
			wide: wide * (0.6 + dice(n, 4, seed) * 0.8),
			bend: lean(n, 6, seed) * long * 0.12
		};
		// Streaks along the pull come from grains the trowel drags with it.
		const line = Math.floor(dice(n, 7, seed) * loom.side) * loom.side;
		drawn(loom, at, (i, s, t) => {
			const ridge = step(0.78, 1, Math.abs(t)) * 0.45;
			const drag = comb[line + Math.floor((t * 0.5 + 0.5) * teeth)]! * 0.12;
			const much = step(1, 0.7, Math.abs(s)) * step(1, 0.9, Math.abs(t));
			out[i]! += (own + t * 0.3 + ridge + drag - out[i]!) * much;
		});
	}
	return out;
}

/** Cracks that wander, thin out and branch: 0 to 1, the deepest in their middle. `down` pulls them
 * towards the vertical. */
export function cracked(loom: Loom, count: number, long: number, wide: number, down = 0): Field {
	const out = new Float32Array(loom.side * loom.side);
	const seed = loom.next();
	const pace = Math.max(loom.texel * 3, long / 400);
	const run = (n: number, x: number, y: number, turn: number, left: number, deep: number) => {
		const all = left;
		let way = turn;
		for (let k = 0; left > 0; k++, left -= pace) {
			way += lean(n, k, seed) * 0.5 + (down ? (Math.PI / 2 - way) * 0.04 * down : 0);
			const thick = wide * deep * (0.35 + 0.65 * (left / all)) * (0.6 + dice(n, k, seed + 1) * 0.8);
			drawn(loom, { x, y, turn: way, long: pace * 2.2, wide: thick * 2 }, (i, _, t) => {
				out[i] = Math.max(out[i]!, (1 - t * t) * Math.min(1, deep + 0.2));
			});
			[x, y] = [x + Math.cos(way) * pace, y + Math.sin(way) * pace];
			if (dice(n, k, seed + 2) < pace / (long * 0.3) && deep > 0.3)
				run(
					n * 7 + k + 3,
					x,
					y,
					way + (dice(n, k, seed + 3) < 0.5 ? 1 : -1),
					left * 0.5,
					deep * 0.6
				);
		}
	};
	for (let n = 0; n < count; n++) {
		const [x, y] = [0, 1].map((k) => dice(n, k, seed + 4) * loom.metres) as [number, number];
		const turn = down ? Math.PI / 2 + lean(n, 2, seed + 4) : dice(n, 2, seed + 4) * Math.PI * 2;
		run(n + 1, x, y, turn, long * (0.4 + dice(n, 3, seed + 4)), 1);
	}
	return out;
}

/** Water takes what lies there down with it: every spot grows a tail of about `far` metres. */
export function dragged(loom: Loom, from: Field, far: number): Field {
	const { side } = loom;
	const keep = Math.exp(-loom.texel / far);
	const out = new Float32Array(from.length);
	for (let x = 0; x < side; x++) {
		let carried = 0;
		// Twice round, so that a tail which leaves below comes in again above.
		for (let y = 0; y < side * 2; y++) {
			const i = (y % side) * side + x;
			carried = carried * keep + from[i]! * (1 - keep);
			out[i] = carried;
		}
	}
	return out;
}

/** Runs of water: narrow, long, each at its own strength, wandering a little. About -1 to 1. */
export function runs(loom: Loom, wide: number, long: number): Field {
	const lanes = loom.noise(wide, { octaves: 3, gain: 0.7, long: long / wide });
	const starts = loom.noise(wide * 2.5, { octaves: 3, gain: 0.6, long: 3 });
	const tails = dragged(
		loom,
		starts.map((s) => step(0.1, 0.8, s)),
		long * 0.4
	);
	const sway = loom.noise(long * 0.5, { octaves: 2 });
	return loom.moved(
		lanes.map((l, i) => l * 0.7 + (tails[i]! - 0.25) * 1.1),
		sway,
		0,
		wide * 0.6
	);
}

/** Where water ran down a sheet it left tongues, one over the other, each with its own tone: -1 to 1.
 * A tongue is broad above and thin where it dried. */
export function tongues(loom: Loom, wide: number, long: number, thick = 2.4): Field {
	const { metres } = loom;
	const seed = loom.next();
	const out = new Float32Array(loom.side * loom.side);
	const rag = loom.noise(wide * 0.8, { octaves: 4, gain: 0.7, long: 5 });
	const count = Math.min(6000, Math.round((metres * metres * thick) / (wide * long * 0.5)));
	for (let n = 0; n < count; n++) {
		const tone = lean(n, 5, seed) * 1.3;
		const at = {
			x: dice(n, 0, seed) * metres,
			y: dice(n, 1, seed) * metres,
			turn: Math.PI / 2,
			long: long * (0.25 + dice(n, 2, seed) ** 2 * 1.2),
			wide: wide * (0.3 + dice(n, 3, seed) ** 2 * 1.6),
			bend: lean(n, 4, seed) * wide * 0.5
		};
		drawn(loom, at, (i, s, t) => {
			const open = Math.sqrt(Math.max(0, 1 - s * s)) * (0.75 - s * 0.25);
			const edge = open - Math.abs(t) + rag[i]! * 0.28;
			const much = step(0, 0.3, edge) * (0.55 + 0.35 * step(1, -0.2, s));
			out[i]! += (tone - out[i]!) * much;
		});
	}
	return out;
}
