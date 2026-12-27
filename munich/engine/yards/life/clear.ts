// Where in a yard there is room for somebody: not in a wall, a shed or a garage, nor at the trunk
// of a tree or at what stands on the pavement before the gateway.
import { type Outline, type Walls, within } from '../../../city/outlines';
import { shedsOf } from '../../facades/roofscape';
import type { Baked } from '../../parts';
import { type Floor, WALL } from '../../people/floor';
import { stemsIn } from '../court/trees';

/** Squares in which trees and sheds, and houses, are looked up. */
const [CELL, WIDE] = [8, 24] as const;
/** Metres around the middle of a tree that its trunk and roots take. */
const TRUNK = 0.45;
type Test = (x: number, z: number, r: number) => boolean;
export type Clear = Test;

const key = (x: number, z: number) => Math.floor(x / CELL) * 65536 + Math.floor(z / CELL);

/** Everything that stands, by the squares it touches. */
class Standing {
	private readonly cells = new Map<number, Test[]>();
	put(x: number, z: number, wide: number, hit: Test): void {
		for (let i = Math.floor((x - wide) / CELL); i <= Math.floor((x + wide) / CELL); i++)
			for (let j = Math.floor((z - wide) / CELL); j <= Math.floor((z + wide) / CELL); j++) {
				const cell = this.cells.get(i * 65536 + j);
				if (cell) cell.push(hit);
				else this.cells.set(i * 65536 + j, [hit]);
			}
	}
	hit: Test = (x, z, r) => !!this.cells.get(key(x, z))?.some((test) => test(x, z, r));
}

type Box = { ring: Outline['ring']; x0: number; x1: number; z0: number; z1: number };
/** The houses by small squares and with their borders, because a load asks a hundred thousand times. */
class Houses {
	private readonly cells = new Map<number, Box[]>();
	constructor(list: readonly Outline[]) {
		for (const { ring, bottom } of list) {
			if (bottom >= 2 || ring.length < 3) continue;
			const box = { ring, x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity };
			for (const [x, z] of ring) {
				if (x < box.x0) box.x0 = x;
				if (x > box.x1) box.x1 = x;
				if (z < box.z0) box.z0 = z;
				if (z > box.z1) box.z1 = z;
			}
			for (let i = Math.floor(box.x0 / WIDE); i <= Math.floor(box.x1 / WIDE); i++)
				for (let j = Math.floor(box.z0 / WIDE); j <= Math.floor(box.z1 / WIDE); j++) {
					const cell = this.cells.get(i * 65536 + j);
					if (cell) cell.push(box);
					else this.cells.set(i * 65536 + j, [box]);
				}
		}
	}
	in(x: number, z: number): boolean {
		const cell = this.cells.get(Math.floor(x / WIDE) * 65536 + Math.floor(z / WIDE));
		if (!cell) return false;
		for (const b of cell)
			if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && within(b.ring, x, z)) return true;
		return false;
	}
	hit = (x: number, z: number, r: number) =>
		this.in(x, z) ||
		this.in(x + r, z) ||
		this.in(x - r, z) ||
		this.in(x, z + r) ||
		this.in(x, z - r);
}

/** Tells whether somebody of this breadth has room here. */
export function clearIn(baked: Baked, walls: Walls, floor?: Floor): Clear {
	const [standing, houses] = [new Standing(), new Houses(walls.list)];
	const { at, trees } = baked.props.arrays as { at: Int32Array; trees: Uint8Array };
	const stems = Array.from({ length: trees.length / 3 }, (_, i) => ({
		x: at[i * 3 + 1]! / 100,
		z: at[i * 3 + 2]! / 100
	}));
	for (const s of [...stems, ...stemsIn(baked.buildings.arrays)])
		standing.put(s.x, s.z, 1, (x, z, r) => Math.hypot(x - s.x, z - s.z) < r + TRUNK);
	const sheds = baked.buildings.arrays.sheds as ArrayLike<number> | undefined;
	for (const {
		at: [sx, , sz],
		along,
		half
	} of sheds ? shedsOf(sheds) : [])
		standing.put(sx, sz, Math.hypot(half[0], half[1]) + 0.6, (x, z, r) => {
			const [dx, dz] = [x - sx, z - sz];
			const u = Math.abs(dx * along[0] + dz * along[2]);
			const v = Math.abs(dz * along[0] - dx * along[2]);
			return u < half[0] + r && v < half[1] + r;
		});
	return (x, z, r) =>
		!standing.hit(x, z, r) && !houses.hit(x, z, r) && !(floor && taken(floor, x, z));
}

/** What street furniture has taken; the plan of the ground knows the centre only. */
const taken = (floor: Floor, x: number, z: number) =>
	floor.at(x, z) !== WALL && (floor.taken(x, z) || floor.driven(x, z));
