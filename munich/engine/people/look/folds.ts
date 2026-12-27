// Fold maps: how far cloth stands off a smooth garment, for shirts, jackets, sleeves and trouser
// legs, each straight and bent. The creases of creases.ts are pressed into them one by one, and the
// shader leans the light by what came out.
import {
	ClampToEdgeWrapping,
	DataArrayTexture,
	LinearFilter,
	LinearMipmapLinearFilter,
	RepeatWrapping,
	RGBAFormat,
	UnsignedByteType
} from 'three';
import { isMeasured, measuredFolds } from '../measured';
import { noise } from '../models/grow/wrap';
import { type Crease, LAYS } from './creases';

/** The order of the layers. */
export const FOLDS = [
	...(['shirtA', 'shirtB', 'shirtBent', 'jacketA', 'jacketBent'] as const),
	...(['sleeveA', 'sleeveB', 'sleeveBentA', 'sleeveBentB'] as const),
	...(['legA', 'legB', 'legBentA', 'legBentB'] as const)
] as const;
export type FoldName = (typeof FOLDS)[number];
/** Lowest and highest point of a map on the standing body, metres. */
export const SPAN = { trunk: [0.8, 1.49], arm: [0.875, 1.44], leg: [0.045, 0.9] } as const;
const partOf = (name: FoldName) =>
	name.startsWith('leg') ? 'leg' : name.startsWith('sleeve') ? 'arm' : 'trunk';
export const spanOf = (name: FoldName) => SPAN[partOf(name)];
/** Metres once around, and the most a fold may stand out. */
const GIRTH = { trunk: 0.98, arm: 0.31, leg: 0.44 } as const;
const MOST = { trunk: 0.016, arm: 0.0125, leg: 0.0145 } as const;
/** Metres the picture's darkest and brightest value stand for, on either side of smooth. */
export const DEEP = 0.02;
/** The steepest a map says, metres of height for a whole turn around and for the whole way up. */
export const TURN = 0.9;
export const CLIMB = 0.8;

type Map = {
	h: Float32Array;
	wide: number;
	tall: number;
	girth: number;
	low: number;
	high: number;
};

/**
 * Presses one crease in: a round ridge and beside it, on the side it falls to, a narrow valley. It
 * begins sharp where the cloth is held and runs out wide and flat.
 */
function press(m: Map, c: Crease): void {
	const { h, wide, tall, girth, low, high } = m;
	const N = 7;
	const [ax, ay, bx, by] = [c.from[0] * girth, c.from[1], c.to[0] * girth, c.to[1]];
	const sag = c.sag ?? 0;
	const xs = new Float64Array(N + 1);
	const ys = new Float64Array(N + 1);
	for (let k = 0; k <= N; k++) {
		const t = k / N;
		xs[k] = ax + (bx - ax) * t;
		ys[k] = ay + (by - ay) * t - 4 * sag * t * (1 - t);
	}
	// What runs downwards falls to the side, everything else down.
	const down = Math.abs(bx - ax) > 0.3 * Math.abs(by - ay) ? Math.sign(bx - ax) : 1;
	const reach = c.wide * 3.4;
	const wider = reach + Math.abs(sag);
	const span = Math.hypot(bx - ax, by - ay) || 1e-6;
	const [cx, cy] = [(bx - ax) / span, (by - ay) / span];
	const row = (y: number) => ((y - low) / (high - low)) * tall - 0.5;
	const first = Math.max(Math.ceil(row(Math.min(ay, by) - wider)), 0);
	const last = Math.min(row(Math.max(ay, by) + wider), tall - 1);
	const [left, right] = [Math.min(ax, bx) - reach, Math.max(ax, bx) + reach];
	const most = reach * reach;
	for (let r = first; r <= last; r++) {
		const y = low + ((r + 0.5) / tall) * (high - low);
		for (let i = Math.ceil((left / girth) * wide); i <= (right / girth) * wide; i++) {
			const x = (i / wide) * girth;
			// Most of the square around a slanting crease is far from it.
			if (Math.abs((x - ax) * cy - (y - ay) * cx) > wider) continue;
			let best = most;
			let off = 0;
			let at = 0;
			for (let k = 0; k < N; k++) {
				const px = xs[k]!;
				const py = ys[k]!;
				const dx = xs[k + 1]! - px;
				const dy = ys[k + 1]! - py;
				let t = ((x - px) * dx + (y - py) * dy) / (dx * dx + dy * dy || 1e-9);
				t = t < 0 ? 0 : Math.min(t, 1);
				const ox = x - px - dx * t;
				const oy = y - py - dy * t;
				const far = ox * ox + oy * oy;
				if (far >= best) continue;
				best = far;
				off = ox * dy - oy * dx < 0 ? -down : down;
				at = (k + t) / N;
			}
			if (!off || at <= 0 || at >= 1) continue;
			const v = (off * Math.sqrt(best)) / (c.wide * (0.62 + 0.85 * at));
			const w = (v - 1.5) / 0.62;
			const shape = Math.exp(-v * v * (v > 0 ? 1.7 : 0.8)) - 0.62 * Math.exp(-w * w);
			const share = Math.min(at / 0.12, 1) * (1 - at) ** 0.7 * 1.15;
			h[r * wide + (((i % wide) + wide) % wide)]! += c.high * share * shape;
		}
	}
}

/** Dents a hand wide, which run a little downwards, and smaller ones in them: found on a coarse
 * grid, because nobody sees where they end. */
function loosened(m: Map, seed: number): Float32Array {
	const { wide, tall, girth, low, high } = m;
	const [across, up] = [wide >> 2, tall >> 2];
	const few = new Float32Array(across * (up + 1));
	for (let r = 0; r <= up; r++)
		for (let i = 0; i < across; i++) {
			const a = (i / across) * Math.PI * 2;
			const [c, s, y] = [Math.cos(a) * girth, Math.sin(a) * girth, (r / up) * (high - low)];
			few[r * across + i] =
				noise(c * 2.6 + y * 3 + seed, s * 2.6 + y * 8) -
				0.5 +
				0.45 * (noise(c * 6 - y * 9 + seed, s * 6 + y * 15) - 0.5);
		}
	const out = new Float32Array(wide * tall);
	for (let r = 0; r < tall; r++)
		for (let i = 0; i < wide; i++) {
			const [q, p] = [r >> 2, i >> 2];
			const [v, u] = [(r & 3) / 4, (i & 3) / 4];
			const next = (p + 1) % across;
			const lower = few[q * across + p]! * (1 - u) + few[q * across + next]! * u;
			const upper = few[(q + 1) * across + p]! * (1 - u) + few[(q + 1) * across + next]! * u;
			out[r * wide + i] = lower * (1 - v) + upper * v;
		}
	return out;
}

/** The heights of a map in metres, row above row from the hem; column 0 is the front. */
export function heightsOf(name: FoldName, wide: number, tall: number): Float32Array {
	if (isMeasured()) {
		const [at, map] = [measuredFolds(), FOLDS.indexOf(name)];
		return Float32Array.from({ length: wide * tall }, (_, k) =>
			at(map, (k % wide) / wide, (Math.floor(k / wide) + 0.5) / tall)
		);
	}
	const part = partOf(name);
	const [low, high] = SPAN[part];
	const m: Map = { h: new Float32Array(wide * tall), wide, tall, girth: GIRTH[part], low, high };
	const heavy = name.startsWith('jacket');
	const bent = name.includes('Bent');
	const kind = part === 'arm' ? 'sleeve' : part === 'leg' ? 'leg' : 'shirt';
	const seed = 3 + FOLDS.indexOf(name) * 131;
	// Thick cloth folds seldom, wide and high.
	for (const [i, lay] of LAYS[bent ? (`${kind}Bent` as const) : kind].entries())
		for (const c of lay(seed + i * 29))
			if (!heavy || (Math.abs(Math.sin(c.wide * 9e4)) < 0.72 && c.wide > 0.006))
				press(m, heavy ? { ...c, wide: c.wide * 1.7, high: c.high * 1.25 } : c);
	const most = MOST[part];
	// Nothing that is worn lies quite smooth between its folds.
	const loose = loosened(m, seed);
	const deep = heavy ? 0.007 : 0.0055;
	for (let k = 0; k < m.h.length; k++)
		m.h[k] = most * Math.tanh((m.h[k]! + deep * loose[k]!) / most);
	return m.h;
}

const kin = new Map<FoldName, Float32Array>();
const [FEW, ROWS] = [64, 80];
/** Metres a fold stands out at an angle from the front (right is positive) and a height. */
export function heightAt(name: FoldName, round: number, y: number): number {
	let map = kin.get(name);
	if (!map) {
		map = heightsOf(name, FEW, ROWS);
		kin.set(name, map);
	}
	const [low, high] = spanOf(name);
	const v = Math.min(Math.max(((y - low) / (high - low)) * ROWS - 0.5, 0), ROWS - 1.001);
	const u = ((round / Math.PI / 2 + 2) % 1) * FEW;
	const [r, i] = [Math.floor(v), Math.floor(u)];
	const at = (a: number, b: number) => map[(r + a) * FEW + ((i + b) % FEW)]!;
	const across = (a: number) => at(a, 0) + (at(a, 1) - at(a, 0)) * (u - i);
	return across(0) + (across(1) - across(0)) * (v - r);
}

const [WIDE, TALL] = [128, 128];
let made: DataArrayTexture | undefined;
/** All maps as layers: height, change around per turn, change up per map, and how hollow it is. */
export function foldMaps(): DataArrayTexture {
	if (made) return made;
	const data = new Uint8Array(WIDE * TALL * 4 * FOLDS.length);
	FOLDS.forEach((name, layer) => {
		const h = heightsOf(name, WIDE, TALL);
		const at = (r: number, i: number) =>
			h[Math.min(Math.max(r, 0), TALL - 1) * WIDE + ((i + WIDE) % WIDE)]!;
		for (let r = 0; r < TALL; r++)
			for (let i = 0; i < WIDE; i++) {
				let round = 0;
				for (const d of [3, 6]) round += at(r - d, i) + at(r + d, i) + at(r, i - d) + at(r, i + d);
				const o = (layer * TALL * WIDE + r * WIDE + i) * 4;
				const byte = (v: number) => Math.min(Math.max(Math.round(128 + v * 127), 0), 255);
				data[o] = byte(at(r, i) / DEEP);
				data[o + 1] = byte(((at(r, i + 1) - at(r, i - 1)) * WIDE) / 2 / TURN);
				data[o + 2] = byte(((at(r + 1, i) - at(r - 1, i)) * TALL) / 2 / CLIMB);
				data[o + 3] = byte((at(r, i) - round / 8) / 0.005);
			}
	});
	const t = new DataArrayTexture(data, WIDE, TALL, FOLDS.length);
	t.format = RGBAFormat;
	t.type = UnsignedByteType;
	t.wrapS = RepeatWrapping;
	t.wrapT = ClampToEdgeWrapping;
	t.minFilter = LinearMipmapLinearFilter;
	t.magFilter = LinearFilter;
	t.generateMipmaps = true;
	t.anisotropy = 4;
	t.name = 'folds';
	t.needsUpdate = true;
	made = t;
	return t;
}
