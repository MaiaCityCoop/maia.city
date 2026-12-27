// One wall of a house seen from outside: metres along it from left to right, metres out of it, and
// height. Everything on a wall is built in this frame and lands in the city's own.
import type { V3 } from './mould';
import type { Block } from './site';

export type Way = 'west' | 'south' | 'east' | 'north';
export type Side = {
	way: Way;
	long: number;
	deep: number;
	at(u: number, out: number, y: number): V3;
};

type Box = Pick<Block, 'x0' | 'z0' | 'x1' | 'z1'>;
export function sideOf({ x0, z0, x1, z1 }: Box, way: Way): Side {
	const [w, d] = [x1 - x0, z1 - z0];
	const upright = way === 'west' || way === 'east';
	const at: Record<Way, Side['at']> = {
		west: (u, out, y) => [x0 - out, y, z0 + u],
		south: (u, out, y) => [x0 + u, y, z1 + out],
		east: (u, out, y) => [x1 + out, y, z1 - u],
		north: (u, out, y) => [x1 - u, y, z0 - out]
	};
	return { way, long: upright ? d : w, deep: upright ? w : d, at: at[way] };
}
export const WAYS: readonly Way[] = ['west', 'south', 'east', 'north'];
