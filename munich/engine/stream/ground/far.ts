// The ground of the whole city seen from afar. It is there before anything else and stays for good:
// squares of 32 metres on the land, painted from a picture that knows for every four metres what
// lies there. Rivers and lakes are on it too. A tile whose own ground has come sinks and serves as
// the dark floor under it, so that no hairline between two pieces lets the sky shine up; and it
// rises again in the frame in which that ground goes.
import { WORLD } from '../../../city/geo';
import type { Sheet } from '../contract';

/** Metres of a square, and squares and corners along the city. */
export const SQUARE = 32;
export const [WIDE, HIGH] = [
	(WORLD.maxX - WORLD.minX) / SQUARE,
	(WORLD.maxZ - WORLD.minZ) / SQUARE
];
/** Metres of a dot of the picture, and how often it is there, each time half as fine. */
export const DOT = 4;
export const LEVELS = 4;
export const DOTS = [(WORLD.maxX - WORLD.minX) / DOT, (WORLD.maxZ - WORLD.minZ) / DOT] as const;
/** The most tiles there can be: each has a number on the card that says whether its ground is there. */
export const MOST = 160;
/** Metres a tile's edge reaches down, where its neighbour may have sunk or lie lower. */
const SKIRT = 3;
/** Metres the land goes on past the map's edge (the eye sees nine kilometres), and lies lower there. */
const [BEYOND, LOWER] = [7000, 0.4];
/** Numbers in the file per corner of a square: centimetres over `LOW`. */
export const LOW = -100;

/** What the file of the far ground holds: heights by corner, as it lies and sunk; where the land looks
 * there; the tile of every square; the picture, level by level; the coarse field. */
export type FarGround = {
	high: Uint16Array;
	deep: Uint16Array;
	lean: Uint8Array;
	tile: Uint8Array;
	/** The picture as fine as it is; the coarser ones are made of it on the way (`levelsOf`). */
	kinds: Uint8Array;
	field: Uint8Array;
};
/** What most of a square of dots is. */
export function halved(from: Uint8Array, wide: number, high: number, by = 2): Uint8Array {
	const [across, down] = [wide / by, high / by];
	const out = new Uint8Array(across * down);
	const many = new Uint16Array(256);
	for (let k = 0; k < out.length; k++) {
		const [x, z] = [(k % across) * by, Math.floor(k / across) * by];
		let best = from[z * wide + x]!;
		for (let j = 0; j < by; j++)
			for (let i = 0; i < by; i++) {
				const kind = from[(z + j) * wide + x + i]!;
				if (++many[kind]! > many[best]!) best = kind;
			}
		out[k] = best;
		for (let j = 0; j < by; j++)
			for (let i = 0; i < by; i++) many[from[(z + j) * wide + x + i]!] = 0;
	}
	return out;
}

/** The picture at every size, the finest first. */
export function levelsOf(kinds: Uint8Array): Uint8Array[] {
	const out = [kinds];
	while (out.length < LEVELS) {
		const by = 2 ** (out.length - 1);
		out.push(halved(out.at(-1)!, DOTS[0] / by, DOTS[1] / by));
	}
	return out;
}

type Lists = { at: number[]; how: number[]; index: number[] };

/** Every square on its own tile's corners: where two tiles meet there are two, with an edge down. */
export function layFar({
	high,
	deep,
	lean,
	tile
}: Pick<FarGround, 'high' | 'deep' | 'lean' | 'tile'>): Sheet {
	const out: Lists = { at: [], how: [], index: [] };
	const known = new Map<string, number>();
	const across = WIDE + 1;
	const corner: Place = (i, j, own, off = 0, aside = 0, along = 0) => {
		const key = [i, j, own, off, aside, along].join();
		const old = known.get(key);
		if (old !== undefined) return old;
		const k = j * across + i;
		const [x, z] = [WORLD.minX + i * SQUARE + aside, WORLD.minZ + j * SQUARE + along];
		out.at.push(x, high[k]! / 100 + LOW - off, z, deep[k]! / 100 + LOW - off);
		out.how.push(own, 0, lean[k * 2]!, lean[k * 2 + 1]!);
		const n = out.at.length / 4 - 1;
		known.set(key, n);
		return n;
	};
	const ownerOf = (i: number, j: number) =>
		i < 0 || j < 0 || i >= WIDE || j >= HIGH ? -1 : tile[j * WIDE + i]!;
	for (let j = 0; j < HIGH; j++)
		for (let i = 0; i < WIDE; i++) {
			const own = tile[j * WIDE + i]!;
			const ring = [
				[i, j],
				[i, j + 1],
				[i + 1, j + 1],
				[i + 1, j]
			] as const;
			const [a, b, c, d] = ring.map(([u, v]) => corner(u, v, own)) as [
				number,
				number,
				number,
				number
			];
			out.index.push(a, b, c, a, c, d);
			// West, south, east, north: the next square over each side of this one.
			const next = [ownerOf(i - 1, j), ownerOf(i, j + 1), ownerOf(i + 1, j), ownerOf(i, j - 1)];
			next.forEach((other, side) => {
				if (other === own) return;
				const [from, to] = [ring[side]!, ring[(side + 1) % 4]!];
				const [p, q] = [corner(...from, own), corner(...to, own)];
				const [r, s] = [corner(...from, own, SKIRT), corner(...to, own, SKIRT)];
				out.index.push(p, r, s, p, s, q);
			});
		}
	beyond(corner, out);
	const many = out.at.length / 4;
	return {
		rows: [
			// The one who draws the map of all heights reads `position` and nothing else of it.
			{ name: 'position', array: Float32Array.from(three(out.at)), size: 3 },
			{
				name: 'aDeep',
				array: Float32Array.from({ length: many }, (_, k) => out.at[k * 4 + 3]!),
				size: 1
			},
			{ name: 'aHow', array: Uint8Array.from(out.how), size: 4 }
		],
		index: many > 65535 ? Uint32Array.from(out.index) : Uint16Array.from(out.index),
		ball: [
			(WORLD.minX + WORLD.maxX) / 2,
			0,
			(WORLD.minZ + WORLD.maxZ) / 2,
			Math.hypot(WORLD.maxX - WORLD.minX, WORLD.maxZ - WORLD.minZ) / 2 + BEYOND * 1.5
		]
	};
}
type Place = (i: number, j: number, own: number, off?: number, x?: number, z?: number) => number;

/** The land goes on past the map's edge as high as it is there, so that at the horizon the ground
 * meets the sky without a gap. */
function beyond(corner: Place, { index }: Lists): void {
	const own = MOST - 1;
	const side = (n: number, size: number) => [
		-1,
		...Array.from({ length: n / 4 + 1 }, (_, k) => k * 4),
		size
	];
	const [xs, zs] = [side(WIDE, WIDE + 1), side(HIGH, HIGH + 1)];
	const at = (i: number, j: number) => {
		const [u, v] = [Math.min(Math.max(i, 0), WIDE), Math.min(Math.max(j, 0), HIGH)];
		return corner(u, v, own, LOWER, (i - u) * BEYOND, (j - v) * BEYOND);
	};
	for (let b = 1; b < zs.length; b++)
		for (let a = 1; a < xs.length; a++) {
			if (a > 1 && b > 1 && a < xs.length - 1 && b < zs.length - 1) continue;
			const [i0, i1, j0, j1] = [xs[a - 1]!, xs[a]!, zs[b - 1]!, zs[b]!];
			const [p, q, r, s] = [at(i0, j0), at(i0, j1), at(i1, j1), at(i1, j0)];
			index.push(p, q, r, p, r, s);
		}
}
const three = (at: readonly number[]) => at.filter((_, k) => k % 4 !== 3);
