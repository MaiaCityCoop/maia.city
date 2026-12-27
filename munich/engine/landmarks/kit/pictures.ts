// The pictures on the landmarks' walls, drawn by arithmetic when the city opens. Each texel holds
// how light the skin is there (128 is untouched), how much of its second colour shows (mortar,
// soot, glass), and the slope of its relief.
import {
	DataArrayTexture,
	LinearFilter,
	LinearMipmapLinearFilter,
	RepeatWrapping,
	RGBAFormat,
	UnsignedByteType
} from 'three';
import { LAYERS, type LayerName } from './skins';
import { once } from '../../render/once';

export const SIZE = 512;
/** Lightness 0..1 with 0.5 untouched, share of the second colour, height in texels. */
type Dot = [light: number, second: number, height: number];
type Draw = (x: number, y: number, out: Dot) => void;

const hash = (x: number, y: number, k = 0) => {
	const s = Math.sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5453;
	return s - Math.floor(s);
};
const clamp = (v: number, a = 0, b = 1) => (v < a ? a : Math.min(v, b));
const step = (a: number, b: number, v: number) => {
	const t = clamp((v - a) / (b - a));
	return t * t * (3 - 2 * t);
};
const wrap = (v: number, n: number) => ((v % n) + n) % n;

/** Noise that repeats at the picture's edge, summed over halving sizes; 0..1 around 0.5. */
function cloud(cells: number, octaves: number, salt: number): Float32Array {
	const out = new Float32Array(SIZE * SIZE);
	let sum = 0;
	for (let o = 0, n = cells, k = 1; o < octaves; o++, n *= 2, k /= 2) {
		sum += k;
		const grid = Float32Array.from({ length: n * n }, (_, i) =>
			hash(i % n, Math.floor(i / n), salt + o)
		);
		for (let y = 0; y < SIZE; y++) {
			const v = (y / SIZE) * n;
			const j = Math.floor(v);
			const fv = step(0, 1, v - j);
			const [a, b] = [j * n, ((j + 1) % n) * n];
			for (let x = 0; x < SIZE; x++) {
				const u = (x / SIZE) * n;
				const i = Math.floor(u);
				const fu = step(0, 1, u - i);
				const q = (i + 1) % n;
				const low = grid[a + i]! * (1 - fu) + grid[a + q]! * fu;
				const high = grid[b + i]! * (1 - fu) + grid[b + q]! * fu;
				out[y * SIZE + x] = out[y * SIZE + x]! + (low * (1 - fv) + high * fv) * k;
			}
		}
	}
	return out.map((v) => v / sum);
}

/** What the pictures are drawn with: two clouds of noise, and stones laid in rows. */
function tools() {
	const [broad, fine] = [cloud(4, 5, 1), cloud(32, 4, 9)];
	const at = (n: Float32Array, x: number, y: number) =>
		n[wrap(Math.floor(y), SIZE) * SIZE + wrap(Math.floor(x), SIZE)]!;
	const both = (x: number, y: number) =>
		(at(broad, x, y) - 0.5) * 0.7 + (at(fine, x, y) - 0.5) * 0.5;
	/** Stones in rows: distance to the joint in texels, and a number for each stone. */
	const course = (x: number, y: number, w: number, h: number, shift: number) => {
		const row = Math.floor(y / h);
		const u = x + row * shift;
		const i = Math.floor(u / w);
		const [fx, fy] = [u - i * w, y - row * h];
		const across = Math.min(fx, w - fx, fy, h - fy);
		return { across, id: hash(wrap(i, SIZE / w), row, w) };
	};
	return { broad, fine, at, both, course };
}
type Tools = ReturnType<typeof tools>;

const stones = ({ broad, fine, at, both, course }: Tools) =>
	({
		plain: (x, y, out) => {
			out[0] = 0.5 + both(x, y) * 0.16;
			out[1] = 0;
			out[2] = at(fine, x, y) * 0.8;
		},
		// Long and short bricks in turn, 34 cm long and 8.5 cm high with the joint, as in the 1400s.
		brick: (x, y, out) => {
			const short = Math.floor(y / 16) % 2;
			const { across, id } = course(x + (short ? 8 : 0), y, short ? 32 : 64, 16, 0);
			const wobble = (at(fine, x, y) - 0.5) * 2;
			const stone = step(0.6, 2.2, across + wobble);
			out[0] = 0.5 + (id - 0.5) * 0.34 + (id > 0.9 ? -0.14 : 0) + both(x, y) * 0.34;
			out[1] = (1 - stone) * 0.75;
			out[2] = stone * 2.2 + at(fine, x, y) * 1.2;
		},
		ashlar: (x, y, out) => {
			const { across, id } = course(x, y, 128, 64, 57);
			const stone = step(0.4, 2.4, across);
			out[0] = 0.5 + (id - 0.5) * 0.16 + both(x, y) * 0.26 - (1 - stone) * 0.17;
			out[1] = clamp((at(broad, x * 2, y) - 0.58) * 1.1);
			out[2] = stone * 1.8 + at(fine, x, y) * 1.6;
		},
		plaster: (x, y, out) => {
			const run = at(broad, x * 3, y * 0.5) - 0.5;
			out[0] = 0.5 + both(x, y) * 0.13 + run * 0.06;
			out[1] = clamp((at(broad, x * 2 + 90, y * 0.5) - 0.62) * 0.9);
			out[2] = at(fine, x, y) * 1.1;
		},
		// Beaver tails: flat tiles 18 cm wide with a round lower end, each row half a tile along.
		tiles: (x, y, out) => {
			const row = Math.floor(y / 32);
			const u = x + (row % 2) * 16;
			const i = Math.floor(u / 32);
			const [fx, fy] = [u - i * 32 - 16, y - row * 32];
			const curve = 9 - Math.sqrt(Math.max(1 - (fx / 17) ** 2, 0)) * 9;
			const under = fy < curve;
			const id = hash(
				wrap(under ? i + (row % 2 ? 0 : 1) * (fx > 0 ? 1 : 0) : i, 16),
				row - (under ? 1 : 0),
				3
			);
			const gap = step(0, 1.6, 16 - Math.abs(fx));
			// One roof is one colour: the depth comes from the shade under each row, not from the tiles.
			out[0] = 0.5 + (id - 0.5) * 0.09 + both(x, y) * 0.2 - (under ? 0.24 : 0) - (1 - gap) * 0.14;
			out[1] = clamp((at(broad, x, y) - 0.6) * 1.4);
			out[2] = under ? 0 : 3.4 - fy * 0.08 + gap;
		}
	}) satisfies Partial<Record<LayerName, Draw>>;

const crafts = ({ broad, fine, at, both }: Tools) =>
	({
		copper: (x, y, out) => {
			const seam = Math.abs(wrap(x, 128) - 64);
			const lap = Math.abs(wrap(y + (Math.floor(x / 128) % 2) * 128, 256) - 128);
			const rib = 1 - step(1, 4, seam);
			const run = at(broad, x * 2, y * 0.25);
			out[0] = 0.5 + both(x, y) * 0.3 + rib * 0.05 - (1 - step(0, 2, lap)) * 0.12;
			out[1] = clamp((run - 0.5) * 1.8 + (at(fine, x, y) - 0.5) * 0.5);
			out[2] = rib * 5 + step(0, 2, lap) * 0.8;
		},
		carved: (x, y, out) => {
			const [u, v] = [(x / SIZE - 0.5) * 2, (y / SIZE - 0.5) * 2];
			const r = Math.hypot(u, v);
			const leaf = Math.min(
				...[
					[0.36, 0],
					[-0.36, 0],
					[0, 0.36],
					[0, -0.36]
				].map(([a, b]) => Math.hypot(u - a!, v - b!))
			);
			const spike = Math.min(Math.hypot(Math.abs(u) - 0.86, Math.abs(v) - 0.86), 1);
			const hole = Math.max(1 - step(0.29, 0.34, leaf), 1 - step(0.13, 0.18, spike));
			const ring = 1 - step(0.02, 0.07, Math.abs(r - 0.82));
			out[0] = 0.5 + both(x, y) * 0.24 - hole * 0.37 + ring * 0.05;
			out[1] = hole * 0.35;
			out[2] = (1 - hole) * 7 + ring * 4;
		},
		lead: (x, y, out) => {
			const n = SIZE / 8;
			const [a, b] = [wrap(x + y, n), wrap(x - y, n)];
			const line = Math.min(a, n - a, b, n - b);
			const id = hash(wrap(Math.floor((x + y) / n), 8), wrap(Math.floor((x - y) / n), 8), 5);
			const pane = step(1.6, 3.4, line);
			out[0] = 0.32 + id * 0.36;
			out[1] = pane;
			out[2] = (1 - pane) * 2.4 + id * line * 0.02;
		}
	}) satisfies Partial<Record<LayerName, Draw>>;

const soft = ({ broad, fine, at, both, course }: Tools) =>
	({
		planks: (x, y, out) => {
			const f = wrap(x, 64);
			const joint = step(0.5, 3, Math.min(f, 64 - f));
			const grain = at(fine, x * 3, y * 0.2) - 0.5;
			out[0] = 0.5 + (hash(Math.floor(x / 64), 0, 8) - 0.5) * 0.2 + grain * 0.4 - (1 - joint) * 0.3;
			out[1] = 0;
			out[2] = joint * 3 + grain * 2;
		},
		flowers: (x, y, out) => {
			const [a, b] = [at(fine, x, y), at(fine, x + 200, y + 90)];
			out[0] = 0.3 + b * 0.6;
			out[1] = step(0.48, 0.56, a);
			out[2] = b * 16;
		},
		// A procession, read as one from the street: upright shapes in ochre, red and blue.
		fresco: (x, y, out) => {
			const i = Math.floor(x / 32 + (at(broad, x, y) - 0.5) * 2);
			const id = hash(wrap(i, 16), 0, 4);
			const f = wrap(x, 32) / 32 - 0.5;
			const body = y < SIZE * (0.45 + id * 0.3) * (1 - f * f) && y > SIZE * 0.08;
			out[0] = body ? 0.25 + hash(wrap(i, 16), Math.floor(y / 90), 6) * 0.5 : 0.72;
			out[0] += both(x, y) * 0.25;
			out[1] = body ? hash(wrap(i, 16), Math.floor(y / 120), 7) : 0.15;
			out[2] = 0;
		},
		rustic: (x, y, out) => {
			const { across, id } = course(x, y, 256, 128, 128);
			out[0] = 0.5 + (id - 0.5) * 0.14 + both(x, y) * 0.3 - (1 - step(0, 6, across)) * 0.16;
			out[1] = clamp((at(broad, x * 2, y) - 0.56) * 1.2);
			out[2] = step(0, 14, across) * 9 + at(fine, x, y) * 3;
		}
	}) satisfies Partial<Record<LayerName, Draw>>;

function draws(): Record<LayerName, Draw> {
	const t = tools();
	return { ...stones(t), ...crafts(t), ...soft(t), panes, clock: dial };
}

/** A house window seen whole: two casements under a crossbar, with the edge of a curtain. */
const panes: Draw = (x, y, out) => {
	const [u, v] = [x / SIZE, y / SIZE];
	const bars = [
		Math.min(u, 1 - u) - 0.05,
		Math.abs(u - 0.5) - 0.045,
		Math.min(v, 1 - v) - 0.03,
		Math.abs(v - 0.7) - 0.025,
		Math.abs(v - 0.36) - 0.01
	];
	const edge = Math.min(...bars);
	const glass = step(0, 0.008, edge);
	const curtain = step(0.3, 0.36, Math.abs(u - 0.5) + 0.02 * Math.sin(v * 9));
	out[0] = glass ? 0.4 + curtain * 0.3 : 0.5;
	out[1] = glass;
	out[2] = (1 - glass) * 6;
};

const NUMBERS = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
type Line = [number, number, number, number];
const STROKES: Record<string, { wide: number; lines: Line[] }> = {
	I: { wide: 0.05, lines: [[0, -0.09, 0, 0.09]] },
	V: {
		wide: 0.1,
		lines: [
			[-0.035, 0.09, 0, -0.09],
			[0.035, 0.09, 0, -0.09]
		]
	},
	X: {
		wide: 0.1,
		lines: [
			[-0.035, 0.09, 0.035, -0.09],
			[0.035, 0.09, -0.035, -0.09]
		]
	}
};
const numbers: Line[][] = NUMBERS.map((text) => {
	const wide = [...text].reduce((s, k) => s + STROKES[k]!.wide, 0);
	let x = -wide / 2;
	return [...text].flatMap((k) => {
		const { wide: w, lines } = STROKES[k]!;
		x += w;
		return lines.map(([a, b, p, q]): Line => [a + x - w / 2, b, p + x - w / 2, q]);
	});
});
const near = (x: number, y: number, [a, b, p, q]: Line) => {
	const [u, v] = [p - a, q - b];
	const t = clamp(((x - a) * u + (y - b) * v) / (u * u + v * v));
	return Math.hypot(x - a - u * t, y - b - v * t);
};

/** A dial with Roman numerals standing on the rim, four strokes for the four as on every tower. */
const dial: Draw = (x, y, out) => {
	const [u, v] = [(x / SIZE - 0.5) * 2, (y / SIZE - 0.5) * 2];
	const r = Math.hypot(u, v);
	const turn = wrap(Math.atan2(u, v) / (Math.PI / 6), 12);
	const hour = Math.round(turn) % 12;
	const a = (hour * Math.PI) / 6;
	const [p, q] = [u * Math.cos(a) - v * Math.sin(a), u * Math.sin(a) + v * Math.cos(a) - 0.76];
	const stroke = Math.min(...numbers[hour]!.map((l) => near(p, q, l)));
	const minute = Math.abs(wrap(turn * 5 + 0.5, 1) - 0.5) / 5;
	const gold = Math.max(
		1 - step(0.011, 0.02, stroke),
		1 - step(0.012, 0.018, Math.abs(r - 0.94)),
		1 - step(0.008, 0.014, Math.abs(r - 0.58)),
		r > 0.88 && r < 0.93 ? 1 - step(0.02, 0.05, minute) : 0
	);
	out[0] = 0.5;
	out[1] = gold;
	out[2] = gold * 2;
};

/** All pictures as bytes: light, second colour, slope along x, slope along y. */
export function pixels(): Uint8Array {
	const data = new Uint8Array(SIZE * SIZE * 4 * LAYERS.length);
	const heights = new Float32Array(SIZE * SIZE);
	const all = draws();
	const dot: Dot = [0, 0, 0];
	LAYERS.forEach((name, layer) => {
		const draw = all[name];
		const base = layer * SIZE * SIZE * 4;
		for (let i = 0; i < SIZE * SIZE; i++) {
			draw(i % SIZE, Math.floor(i / SIZE), dot);
			data[base + i * 4] = clamp(dot[0]) * 255;
			data[base + i * 4 + 1] = clamp(dot[1]) * 255;
			heights[i] = dot[2];
		}
		for (let y = 0; y < SIZE; y++)
			for (let x = 0; x < SIZE; x++) {
				const i = y * SIZE + x;
				const [r, u] = [(x + 1) % SIZE, (y + 1) % SIZE];
				const [l, d] = [(x + SIZE - 1) % SIZE, (y + SIZE - 1) % SIZE];
				const dx = heights[y * SIZE + r]! - heights[y * SIZE + l]!;
				const dy = heights[u * SIZE + x]! - heights[d * SIZE + x]!;
				data[base + i * 4 + 2] = 128 + clamp(dx * 0.125, -1, 1) * 127;
				data[base + i * 4 + 3] = 128 + clamp(dy * 0.125, -1, 1) * 127;
			}
	});
	return data;
}

export function pictures(anisotropy: number): DataArrayTexture {
	const texture = new DataArrayTexture(pixels(), SIZE, SIZE, LAYERS.length);
	texture.format = RGBAFormat;
	texture.type = UnsignedByteType;
	texture.wrapS = texture.wrapT = RepeatWrapping;
	texture.magFilter = LinearFilter;
	texture.minFilter = LinearMipmapLinearFilter;
	texture.generateMipmaps = true;
	texture.anisotropy = anisotropy;
	texture.needsUpdate = true;
	return once(texture);
}
