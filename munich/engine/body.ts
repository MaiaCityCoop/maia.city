// The contract of everything that stands and lets nobody through. A body is a post, a box turned on
// the ground or a ring with a word for what it is; engine/solid/register.ts gathers them all and
// says how a new asset joins. No area is named here, so every area may ask for these shapes.
import type { Outline, Ring } from '../city/outlines';
import type { Season } from '../film/types';

/** Something round that stands upright, from the ground at `y` to `y + tall`. */
export type Post = { x: number; y: number; z: number; r: number; tall: number };
/** A house or a part of one, between two absolute heights. Courtyards are holes in it. */
export type Block = {
	rings: Ring[];
	/** Its walls alone, where its rings also run along lines that are none. */
	walls?: number[];
	low: number;
	high: number;
};

export const blockOf = (o: Outline & { holes?: Ring[] }): Block => ({
	rings: [o.ring, ...(o.holes ?? [])],
	walls: o.walls,
	// A house that stands on the ground also closes what is under it, as cellars do.
	low: o.bottom > 0 ? o.base + o.bottom : o.base - 3,
	high: o.base + o.top
});

/** Something fixed that lets nobody through, and a word for it: 'bench', 'trunk', 'wall'. */
export type Body = (Block | Post) & {
	what: string;
	/** When it stands there, if not all year: tables are taken in for the winter. */
	seasons?: readonly Season[];
	/** The thing that is drawn in its place. Once that is moulded (engine/mould) its own shape stops
	 * whoever stands there, and this body only from `loose` metres within its walls on; whoever flies
	 * is stopped at the wall as before, for a shape is cut up to the height of a tree. */
	until?: { name: string; loose: number };
};
/** The same with the part it belongs to, as the register hands it out. */
export type Named = Body & { of: string };

export const isPost = <T extends Block | Post>(b: T): b is Extract<T, Post> => !('rings' in b);

/** Something round, from the ground at `y` up to `y + tall`. */
export const post = (
	what: string,
	x: number,
	y: number,
	z: number,
	r: number,
	tall: number
): Body => ({ what, x, y, z, r, tall });

/** A box on the ground: `along` half its length on its own x, `deep` half its depth, and the way it
 * is turned, clockwise seen from above. A cellar's depth belongs to it, so no slope opens a gap. */
export function box(
	what: string,
	[x, y, z]: readonly [number, number, number],
	[along, deep, tall]: readonly [number, number, number],
	turn = 0,
	low = y - 0.5
): Body {
	const [c, s] = [Math.cos(turn), Math.sin(turn)];
	const at = (a: number, b: number): [number, number] => [x + a * c - b * s, z + a * s + b * c];
	const ring: Ring = [at(-along, -deep), at(along, -deep), at(along, deep), at(-along, deep)];
	return { what, rings: [ring], low, high: y + tall };
}

export const named = (what: string, blocks: readonly Block[]): Body[] =>
	blocks.map((b) => ({ ...b, what }));

/** The smallest circle around the box of a body that is good enough to ask what is near. */
export function around(b: Block | Post): { x: number; z: number; r: number } {
	if (isPost(b)) return { x: b.x, z: b.z, r: b.r };
	let [minX, minZ, maxX, maxZ] = [Infinity, Infinity, -Infinity, -Infinity];
	for (const ring of b.rings)
		for (const [x, z] of ring) {
			[minX, minZ] = [Math.min(minX, x), Math.min(minZ, z)];
			[maxX, maxZ] = [Math.max(maxX, x), Math.max(maxZ, z)];
		}
	return {
		x: (minX + maxX) / 2,
		z: (minZ + maxZ) / 2,
		r: Math.hypot(maxX - minX, maxZ - minZ) / 2
	};
}
