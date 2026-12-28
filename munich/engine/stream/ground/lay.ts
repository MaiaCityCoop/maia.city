// Lays a tile of ground beside the page: from the pieces in its file to the corners the card gets.
// It is what engine/ground/mesh.ts does for the whole map, with half the bytes to a corner.
import type { Sheet } from '../contract';
import { AGAIN, cellOf, type GroundTile, PIECE } from './data';

/** The triangles of a quarter among all of its tile. */
export type Stretch = { first: number; many: number };

/** A corner: along its cell, millimetres over the tile's lowest, along its cell again, the cell; and
 * what it is paved with (128 more on an upright face), which way that runs, where it looks. */
class Corners {
	readonly at: Uint16Array;
	readonly how: Uint8Array;
	many = 0;
	constructor(most: number) {
		this.at = new Uint16Array(most * 4);
		this.how = new Uint8Array(most * 4);
	}
	add(x: number, y: number, z: number, cell: number, kind: number, way: number): number {
		const k = this.many * 4;
		this.at[k] = x;
		this.at[k + 1] = y;
		this.at[k + 2] = z;
		this.at[k + 3] = cell;
		this.how[k] = kind;
		this.how[k + 1] = way;
		return this.many++;
	}
	looks(corner: number, east: number, south: number): void {
		this.how[corner * 4 + 2] = east;
		this.how[corner * 4 + 3] = south;
	}
}

export const UPRIGHT = 128;

/** Where each quarter's own begin in the lists of a tile. */
type Heads = { piece: number; corner: number; index: number; cell: number; step: number };

function flatPieces(
	tile: GroundTile,
	many: number,
	head: Heads,
	out: Corners,
	list: number[]
): void {
	const { piece, xz, y, lean, turn, index } = tile;
	const known = new Map<number, number>();
	for (let p = head.piece; p < head.piece + many; p++) {
		const [cell, corners, triangles, what] = [0, 1, 2, 3].map((k) => piece[p * PIECE + k]!) as Four;
		known.clear();
		for (let i = 0; i < triangles * 3; i++) {
			const v = index[head.index + i]!;
			// A corner is shared only by triangles whose paving runs the same way.
			const way = turn[((head.index + i) / 3) | 0]!;
			let at = known.get(v * 256 + way);
			if (at === undefined) {
				const from = head.corner + v;
				at = out.add(xz[from * 2]!, y[from]!, xz[from * 2 + 1]!, cell, what & 255, way);
				out.looks(at, lean[from * 2]!, lean[from * 2 + 1]!);
				known.set(v * 256 + way, at);
			}
			list.push(at);
		}
		head.corner += corners;
		head.index += triangles * 3;
	}
	head.piece += many;
}
type Four = [number, number, number, number];

/** The upright faces where the ground steps down: kerbs, the rims of ponds, the river's banks. */
function upright(tile: GroundTile, many: number, head: Heads, out: Corners, list: number[]): void {
	const { stepCell, stepXZ, stepLift, stepY } = tile;
	for (let c = head.cell; c < head.cell + many; c++) {
		const [cell, faces] = [stepCell[c * 2]!, stepCell[c * 2 + 1]! & (AGAIN - 1)];
		const size = cellOf(cell)[2];
		for (let n = 0; n < faces; n++, head.step++) {
			const s = head.step * 4;
			const [ax, az, bx, bz] = [0, 1, 2, 3].map((k) => stepXZ[s + k]!) as Four;
			const [dx, dz] = [((bx - ax) / 65535) * size, ((bz - az) / 65535) * size];
			const long = Math.hypot(dx, dz) || 1;
			// The low side lies to the left of the edge, and that is where one looks at it from.
			const [ox, oz] = [-dz / long, dx / long];
			const way = Math.round((Math.atan2(dz, dx) / (Math.PI * 2) + 1) * 256) % 256;
			const over = (k: number, end: number) =>
				stepY[head.step * 2 + end]! + (stepLift[s + k]! - 128) * 10;
			const kind = stepLift[s + 3]! + UPRIGHT;
			const at = out.add(ax, over(0, 0), az, cell, kind, way);
			out.add(bx, over(0, 1), bz, cell, kind, way);
			out.add(bx, over(2, 1), bz, cell, kind, way);
			out.add(ax, over(1, 0), az, cell, kind, way);
			for (let k = 0; k < 4; k++)
				out.looks(at + k, Math.trunc(ox * 127) + 128, Math.trunc(oz * 127) + 128);
			// A face whose high side is the lower one looks the other way round.
			const y = (k: number) => out.at[(at + k) * 4 + 1]!;
			list.push(at, ...(y(2) < y(1) ? [at + 2, at + 1] : [at + 1, at + 2]));
			list.push(at, ...(y(3) < y(0) ? [at + 3, at + 2] : [at + 2, at + 3]));
		}
	}
	head.cell += many;
}

/** One draw call of a tile, and where in it each of its quarters lies. */
export function layGround(tile: GroundTile): { sheet: Sheet; stretches: Stretch[] } | undefined {
	const { meta, index, stepLift } = tile;
	const all = index.length + (stepLift.length / 4) * 6;
	if (!all) return undefined;
	const out = new Corners(index.length + stepLift.length);
	const list: number[] = [];
	const head: Heads = { piece: 0, corner: 0, index: 0, cell: 0, step: 0 };
	const stretches = meta.quarters.map(({ pieces, steps }) => {
		const first = list.length;
		flatPieces(tile, pieces, head, out, list);
		upright(tile, steps, head, out, list);
		return { first, many: list.length - first };
	});
	const { box, from, tall } = meta;
	const half = [(box.maxX - box.minX) / 2, tall / 2, (box.maxZ - box.minZ) / 2] as const;
	const sheet: Sheet = {
		rows: [
			{ name: 'aAt', array: out.at.slice(0, out.many * 4), size: 4 },
			{ name: 'aHow', array: out.how.slice(0, out.many * 4), size: 4 }
		],
		index: out.many > 65535 ? Uint32Array.from(list) : Uint16Array.from(list),
		ball: [from[0] + half[0], from[1] + half[1], from[2] + half[2], Math.hypot(...half)]
	};
	return { sheet, stretches };
}
