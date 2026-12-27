// The roof of the Ludwigskirche: glazed tiles in ochre, rust, brown and cream, laid anew in 2009
// after Gärtner's drawing. The pattern is small and no two tiles were fired alike, so that from
// anywhere but close by it is one brownish speckle.
import type { Clay, V2 } from '../kit/clay';
import { colour, type RGB, skin } from '../kit/skins';
import { plane } from './kit-ludwig';

/** The glazes and how many tiles in a hundred have each: in the lines of the pattern, and between. */
const GLAZE: readonly (readonly [hex: number, lines: number, between: number])[] = [
	[0x5f4f46, 36, 12],
	[0x7f5d4e, 34, 16],
	[0x907963, 14, 34],
	[0x9e9084, 8, 26],
	[0x6e675d, 8, 12]
];
const TILES = GLAZE.map(([hex]) => skin('tiles', hex));
/** What all of them come to when the eye no longer parts them. */
const MEAN = {
	...TILES[0]!,
	tint: [0, 1, 2].map((k) =>
		GLAZE.reduce((sum, [hex, a, b]) => sum + (colour(hex)[k]! * (a * 0.45 + b * 0.55)) / 100, 0)
	) as unknown as RGB
};
/** Metres one patch of like tiles measures. */
const PATCH = 0.52;

type Nave = { half: number; eaves: number; ridge: number; back: number };
type Arm = { from: number; to: number; half: number };

const dice = (i: number, j: number) => {
	const v = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
	return v - Math.floor(v);
};

/** Which glaze lies in column i of row j. */
function glaze(i: number, j: number): number {
	const line = (i + j) % 4 === 0 || (i - j + 400) % 4 === 0;
	let at = dice(i, j) * 100;
	return Math.max(
		GLAZE.findIndex(([, a, b]) => {
			at -= line ? a : b;
			return at < 0;
		}),
		0
	);
}

/** One plane of the roof, `w` along the eaves and `h` up the slope; `from` is where a row begins. */
function laid(c: Clay, w: number, h: number, from: (up: number) => V2 = () => [0, w]): void {
	const field = (x0: number, x1: number, y0: number, y1: number, z: number, s = MEAN) =>
		c.flat(
			[
				[x0, y0, z],
				[x1, y0, z],
				[x1, y1, z],
				[x0, y1, z]
			],
			s
		);
	field(0, w, 0, h, c.detail ? -0.03 : 0);
	if (!c.detail) return;
	const rows = Math.round(h / PATCH);
	const step = h / rows;
	for (let j = 0; j < rows; j++) {
		const [a, b] = from(j / rows);
		// Every second row begins half a patch further back, as tiles are laid.
		const first = a - (j % 2) * PATCH * 0.5;
		const n = Math.ceil((b - first) / PATCH);
		for (let i = 0, start = 0; i < n; i++) {
			const own = glaze(i, j);
			if (i + 1 < n && glaze(i + 1, j) === own) continue;
			const x = (k: number) => Math.min(Math.max(first + k * PATCH, a), b);
			field(x(start), x(i + 1), j * step, (j + 1) * step, 0, TILES[own]!);
			start = i + 1;
		}
	}
}

export function mosaic(c: Clay, nave: Nave, arm: Arm): void {
	const over = 0.7;
	const drop = (over * (nave.ridge - nave.eaves)) / nave.half;
	const [low, out] = [nave.eaves - drop, nave.half + over];
	const all = (w: number, h: number) => laid(c, w, h);
	plane(c, [out, low, 0], [out, low, nave.back], [0, nave.ridge, 0], all);
	plane(c, [-out, low, nave.back], [-out, low, 0], [0, nave.ridge, nave.back], all);
	const mid = (arm.from + arm.to) / 2;
	const wide = (arm.to - arm.from) / 2 + over;
	// The arms run into the nave; what lies under its roof is not laid.
	const free = (left: boolean) => (w: number, h: number) =>
		laid(c, w, h, (up) => (left ? [out * (1 - up) - 0.6, w] : [0, w - out * (1 - up) + 0.6]));
	for (const s of [1, -1]) {
		const [a, b] = s > 0 ? [0, arm.half] : [-arm.half, 0];
		plane(c, [a, low, mid + wide], [b, low, mid + wide], [a, nave.ridge, mid], free(s > 0));
		plane(c, [b, low, mid - wide], [a, low, mid - wide], [b, nave.ridge, mid], free(s < 0));
	}
}
