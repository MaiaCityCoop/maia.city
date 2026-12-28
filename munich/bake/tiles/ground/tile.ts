// One tile of ground as it lies in its file: the map's own pieces, with the height of every corner.
import type { Box } from '../../../city/geo';
import type { HeightAt } from '../../../city/height';
import type { Arrays } from '../../../city/pack';
import type { TileId } from '../../../city/tile';
import { isOutside } from '../../../engine/ground/mesh';
import { bends, bent, type Corner } from '../../../engine/ground/bend';
import { AGAIN, CELL, codeOf, type GroundMeta, WOUND } from '../../../engine/stream/ground/data';
import { wound } from '../../../engine/stream/wire';
import { type Lot, STEPS, WORDS } from './cells';

/** Millimetres under the lowest corner from which heights are told: steps lie a kerb lower. */
const SPARE = 1.5;
const byte = (metres: number) => Math.min(Math.max(Math.round(metres * 100 + 128), 0), 255);

type Pile = Record<
	'piece' | 'xz' | 'y' | 'lift' | 'lean' | 'turn' | 'index' | 'flat' | 'flatIndex',
	number[]
> &
	Record<'stepCell' | 'stepXZ' | 'stepLift' | 'stepY', number[]>;
const pile = (): Pile => ({
	...{ piece: [], xz: [], y: [], lift: [], lean: [], turn: [], index: [], flat: [], flatIndex: [] },
	...{ stepCell: [], stepXZ: [], stepLift: [], stepY: [] }
});

/** Which way the land looks at a place, 127 long, as engine/ground/mesh.ts has it. */
function leanAt(land: HeightAt, x: number, z: number): [x: number, y: number, z: number] {
	const y = land(x, z);
	const n = [(y - land(x + 4, z)) / 4, 1, (y - land(x, z + 4)) / 4] as const;
	const long = 127 / Math.hypot(...n);
	return [n[0] * long, n[1] * long, n[2] * long];
}

type Point = readonly [x: number, y: number, z: number];
/** Whether a triangle looks away from where its first corner says it should. */
function wrong(a: Point, b: Point, c: Point, n: Point): boolean {
	const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
	const [wx, wy, wz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
	return (uy * wz - uz * wy) * n[0] + (uz * wx - ux * wz) * n[1] + (ux * wy - uy * wx) * n[2] < 0;
}

export type From = readonly [x: number, y: number, z: number];

class Tile {
	readonly all = pile();
	tall = 0;

	constructor(
		private readonly map: Arrays,
		private readonly land: HeightAt,
		private readonly from: From
	) {}

	private cell(x0: number, z0: number, size: number): number {
		return codeOf((x0 - this.from[0]) / CELL, (z0 - this.from[2]) / CELL, size);
	}
	private high(y: number): number {
		const mm = Math.round((y - this.from[1]) * 1000);
		if (mm < 0 || mm > 65535) throw new Error(`${y} lies too far from ${this.from[1]}`);
		this.tall = Math.max(this.tall, mm / 1000);
		return mm;
	}

	/** One piece as it is drawn, its triangles looking up; says how many corners the card needs. */
	piece(p: number, again = false): void {
		const { pieces, xz, index, lift, turn, kinds } = this.map as Record<string, Uint32Array>;
		const { all, land } = this;
		const [surface, zone, x0, z0, size, v0, , i0, n] = pieces!.subarray(
			p,
			p + WORDS
		) as unknown as Nine;
		const own = [...index!.subarray(i0, i0 + n)];
		const many = Math.max(...own) + 1;
		const corners = Array.from({ length: many }, (_, v): Corner => {
			const at = (v0 + v) * 2;
			return {
				x: x0 + (xz![at]! / 65535) * size,
				z: z0 + (xz![at + 1]! / 65535) * size,
				lift: (lift![v0 + v]! - 128) / 100
			};
		});
		let list = own;
		const divides = isOutside(zone, x0 + size / 2, z0 + size / 2) && bends(x0, z0, size, land);
		if (divides) {
			list = bent(corners, own, land);
			all.flat.push(all.piece.length / 4, many, own.length / 3);
			all.flatIndex.push(...own);
		}
		all.piece.push(this.cell(x0, z0, size), corners.length, list.length / 3);
		all.piece.push(kinds![p / WORDS]! | (surface << 8) | (again ? AGAIN : 0));
		const [at, looks]: [Point[], Point[]] = [[], []];
		for (const c of corners) {
			const y = land(c.x, c.z) + c.lift;
			const lean = leanAt(land, c.x, c.z);
			at.push([c.x, y, c.z]);
			looks.push(lean);
			all.xz.push(Math.round(((c.x - x0) / size) * 65535), Math.round(((c.z - z0) / size) * 65535));
			all.y.push(this.high(y));
			all.lift.push(byte(c.lift));
			all.lean.push(Math.trunc(lean[0]) + 128, Math.trunc(lean[2]) + 128);
		}
		for (let i = 0; i < list.length; i += 3) {
			const [a, b, c] = [list[i]!, list[i + 1]!, list[i + 2]!];
			all.index.push(a, ...(wrong(at[a]!, at[b]!, at[c]!, looks[a]!) ? [c, b] : [b, c]));
			// Out there all paving of a piece runs one way.
			all.turn.push(turn![divides ? i0 / 3 : (i0 + i) / 3]!);
		}
	}

	/** The upright faces of a cell. */
	steps(c: number, again = false): void {
		const { stepCells, stepXZ, stepLift } = this.map as Record<string, Int32Array>;
		const { all, land } = this;
		const [x0, z0, size, first, many] = stepCells!.subarray(c, c + STEPS) as unknown as Nine;
		all.stepCell.push(this.cell(x0, z0, size), many | (again ? AGAIN : 0));
		for (let s = first * 4; s < (first + many) * 4; s++) {
			all.stepXZ.push(stepXZ![s]!);
			all.stepLift.push(stepLift![s]!);
			if (s % 2) continue;
			const at = (k: number, zero: number) => zero + (stepXZ![s + k]! / 65535) * size;
			all.stepY.push(this.high(land(at(0, x0), at(1, z0))));
		}
	}
}
type Nine = [number, number, number, number, number, number, number, number, number];

/** The box of all cells of some lots, and the lowest point a corner of them may have. */
export function frameOf(
	{ pieces, stepCells }: Arrays,
	lots: readonly Lot[],
	land: HeightAt
): { box: Box; from: From } {
	const cells = lots.flatMap(({ pieces: own, steps }) => [
		...own.map((p) => [pieces![p + 2]!, pieces![p + 3]!, pieces![p + 4]!] as const),
		...steps.map((c) => [stepCells![c]!, stepCells![c + 1]!, stepCells![c + 2]!] as const)
	]);
	const box = { minX: Infinity, minZ: Infinity, maxX: -Infinity, maxZ: -Infinity };
	let low = Infinity;
	for (const [x, z, size] of cells) {
		[box.minX, box.minZ] = [Math.min(box.minX, x), Math.min(box.minZ, z)];
		[box.maxX, box.maxZ] = [Math.max(box.maxX, x + size), Math.max(box.maxZ, z + size)];
		for (let i = 0; i <= size; i += 4)
			for (let j = 0; j <= size; j += 4) low = Math.min(low, land(x + i, z + j));
	}
	return { box, from: [box.minX, Math.floor(low - SPARE), box.minZ] };
}

const short = (list: readonly number[], apart: number) => wound(list, apart);

/** The file of some quarters that go together. */
export function tileFile(
	map: Arrays,
	land: HeightAt,
	quarters: readonly (readonly [TileId, Lot])[]
): { arrays: Arrays; meta: GroundMeta } {
	const lots = quarters.map(([, lot]) => lot);
	const { box, from } = frameOf(map, lots, land);
	const tile = new Tile(map, land, from);
	const { all } = tile;
	const own = quarters.map(([id, lot]) => {
		const { pieces, steps } = lot.own ?? { pieces: Infinity, steps: Infinity };
		lot.pieces.forEach((p, k) => void tile.piece(p, k >= pieces));
		lot.steps.forEach((c, k) => void tile.steps(c, k >= steps));
		return { id, pieces: lot.pieces.length, steps: lot.steps.length };
	});
	const arrays: Arrays = {
		piece: Uint16Array.from(all.piece),
		lift: Uint8Array.from(all.lift),
		lean: Uint8Array.from(all.lean),
		turn: Uint8Array.from(all.turn),
		flat: Uint16Array.from(all.flat),
		stepCell: Uint16Array.from(all.stepCell),
		stepLift: Uint8Array.from(all.stepLift)
	};
	for (const [name, apart] of Object.entries(WOUND))
		arrays[name] = short(all[name as keyof typeof WOUND], apart);
	return { arrays, meta: { from, box, quarters: own, tall: tile.tall } };
}
