// The map's own ground, put together again out of tiles, for whoever builds a place of his own on it:
// the floor of the walks along the Isar, the paving of a courtyard, the rails in Giesing. It has the
// lists and the numbers of ground.bin, but only for the tiles somebody asks for, so nobody has to
// fetch and unpack the whole city for a yard.
import type { Arrays } from '../../../city/pack';
import { AGAIN, cellOf, FLAT, type GroundTile, PIECE } from './data';

type Lists = Record<
	'pieces' | 'kinds' | 'xz' | 'index' | 'lift' | 'turn' | 'stepCells' | 'stepXZ' | 'stepLift',
	number[]
>;
type Four = [number, number, number, number];

/** The map's zone of a piece: 1 is the centre with its kerbs, 0 everything without. */
function piecesOf(tile: GroundTile, zone: number, out: Lists): void {
	const { meta, piece, xz, lift, turn, index, flat, flatIndex } = tile;
	let [corner, at, other, whole] = [0, 0, 0, 0];
	for (let p = 0; p < piece.length; p += PIECE) {
		const [cell, corners, triangles, what] = piece.subarray(p, p + PIECE) as unknown as Four;
		// A piece that is drawn finer than the map has it: its own triangles lie beside the others.
		const bent = flat[other] === p / PIECE && other < flat.length;
		const [many, own] = bent ? [flat[other + 1]!, flat[other + 2]! * 3] : [corners, triangles * 3];
		if (!(what & AGAIN)) {
			const [column, row, size] = cellOf(cell);
			const [x, z] = [meta.from[0] + column * 32, meta.from[2] + row * 32];
			const [first, start] = [out.lift.length, out.index.length];
			out.pieces.push((what & (AGAIN - 1)) >> 8, zone, x, z, size, first, many, start, own);
			out.kinds.push(what & 255);
			for (let v = corner; v < corner + many; v++) {
				out.xz.push(xz[v * 2]!, xz[v * 2 + 1]!);
				out.lift.push(lift[v]!);
			}
			const [list, from] = bent ? [flatIndex, whole] : [index, at];
			for (let i = from; i < from + own; i++) out.index.push(list[i]!);
			// Out there all paving of a piece runs one way.
			for (let i = 0; i < own / 3; i++) out.turn.push(turn[at / 3 + (bent ? 0 : i)]!);
		}
		corner += corners;
		at += triangles * 3;
		if (!bent) continue;
		other += FLAT;
		whole += own;
	}
}

function stepsOf({ meta, stepCell, stepXZ, stepLift }: GroundTile, out: Lists): void {
	let at = 0;
	for (let c = 0; c < stepCell.length; c += 2) {
		const [cell, faces] = [stepCell[c]!, stepCell[c + 1]! & (AGAIN - 1)];
		if (!(stepCell[c + 1]! & AGAIN)) {
			const [column, row, size] = cellOf(cell);
			const [x, z] = [meta.from[0] + column * 32, meta.from[2] + row * 32];
			out.stepCells.push(x, z, size, out.stepXZ.length / 4, faces);
			for (let k = at * 4; k < (at + faces) * 4; k++) {
				out.stepXZ.push(stepXZ[k]!);
				out.stepLift.push(stepLift[k]!);
			}
		}
		at += faces;
	}
}

/** `fine`: quarters with kerbs; `plain`: whole tiles. Together they are the map there, each piece
 * once and in the order in which the tiles are given. */
export function asMap(tiles: readonly { tile: GroundTile; fine: boolean }[]): Arrays {
	const out: Lists = {
		...{ pieces: [], kinds: [], xz: [], index: [], lift: [], turn: [] },
		...{ stepCells: [], stepXZ: [], stepLift: [] }
	};
	for (const { tile, fine } of tiles) {
		piecesOf(tile, Number(fine), out);
		stepsOf(tile, out);
	}
	return {
		pieces: Int32Array.from(out.pieces),
		kinds: Uint8Array.from(out.kinds),
		xz: Uint16Array.from(out.xz),
		index: Uint32Array.from(out.index),
		lift: Uint8Array.from(out.lift),
		turn: Uint8Array.from(out.turn),
		stepCells: Int32Array.from(out.stepCells),
		stepXZ: Uint16Array.from(out.stepXZ),
		stepLift: Uint8Array.from(out.stepLift)
	};
}
