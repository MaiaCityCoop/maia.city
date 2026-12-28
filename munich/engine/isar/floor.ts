// The ground of the walk as one sees it. The city's ground is drawn in triangles up to thirty metres
// long, so between their corners it lies a hand over or under the land's true height; on the gravel
// the river's own bed is the ground. Whoever lies on a towel lies on what this says.
import type { HeightAt } from '../../city/height';
import type { Arrays } from '../../city/pack';
import { type Kind, kindOf, KINDS } from '../ground/kinds';
import type { Cells } from '../water/cells';
import { turfOf } from '../water/sheet';
import { onCourse } from './course';

const CELL = 16;
const WORDS = 9;
const NUMBERS = 10;
const RIVER = kindOf('river');
type Nine = [number, number, number, number, number, number, number, number, number];
/** Metres to both sides of the river's middle that belong to the walk. */
export const ASIDE = 275;
/** The z and the x at which it ends: north of the one and east of the other nobody asks. */
export const [NORTH, EAST] = [560, 960];

export class Floor {
	private readonly cells = new Map<number, number[]>();
	private readonly corners: number[] = [];
	/** The river, once its file is open. */
	sheet?: Cells;

	constructor(
		arrays: Arrays,
		private readonly height: HeightAt
	) {
		const pieces = arrays.pieces as Int32Array;
		const [xz, index] = [arrays.xz as Uint16Array, arrays.index as Uint32Array];
		const [lift, kinds] = [arrays.lift as Uint8Array, arrays.kinds as Uint8Array];
		for (let p = 0; p < pieces.length; p += WORDS) {
			const [, zone, x0, z0, size, v0, , i0, n] = pieces.subarray(p, p + WORDS) as unknown as Nine;
			if (zone === 1 || z0 + size < NORTH || x0 > EAST) continue;
			const mid = onCourse(x0 + size / 2, z0 + size / 2);
			if (size < 200 && (!mid || Math.abs(mid[1]) > ASIDE + size)) continue;
			for (let k = i0; k < i0 + n; k += 3) {
				const own: number[] = [];
				for (let c = 0; c < 3; c++) {
					const v = v0 + index[k + c]!;
					const x = x0 + (xz[v * 2]! / 65535) * size;
					const z = z0 + (xz[v * 2 + 1]! / 65535) * size;
					own.push(x, height(x, z) + (lift[v]! - 128) / 100, z);
				}
				this.keep(own, kinds[p / WORDS]!);
			}
		}
	}

	private keep(own: number[], kind: number): void {
		const [ax, , az, bx, , bz, cx, , cz] = own as Nine;
		const near = onCourse((ax + bx + cx) / 3, (az + bz + cz) / 3);
		if (!near || Math.abs(near[1]) > ASIDE + 30) return;
		const at = this.corners.length;
		this.corners.push(...own, kind);
		const cell = (v: number) => Math.floor(v / CELL);
		for (let i = cell(Math.min(ax, bx, cx)); i <= cell(Math.max(ax, bx, cx)); i++)
			for (let j = cell(Math.min(az, bz, cz)); j <= cell(Math.max(az, bz, cz)); j++) {
				const key = i * 10000 + j;
				const list = this.cells.get(key);
				if (list) list.push(at);
				else this.cells.set(key, [at]);
			}
	}

	/** What the map has here, or nothing where it draws no ground; `y` is the ground's height. */
	private readonly found = { y: 0, kind: -1 };
	private look(x: number, z: number): boolean {
		const list = this.cells.get(Math.floor(x / CELL) * 10000 + Math.floor(z / CELL));
		const c = this.corners;
		for (const i of list ?? []) {
			const [ax, az, bx, bz] = [c[i]!, c[i + 2]!, c[i + 3]!, c[i + 5]!];
			const [cx, cz] = [c[i + 6]!, c[i + 8]!];
			const all = (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
			if (Math.abs(all) < 1e-6) continue;
			const f = ((x - ax) * (cz - az) - (z - az) * (cx - ax)) / all;
			const g = ((bx - ax) * (z - az) - (bz - az) * (x - ax)) / all;
			if (f < -1e-4 || g < -1e-4 || f + g > 1.0002) continue;
			this.found.y = c[i + 1]! + (c[i + 4]! - c[i + 1]!) * f + (c[i + 7]! - c[i + 1]!) * g;
			this.found.kind = c[i + NUMBERS - 1]!;
			return true;
		}
		return false;
	}

	/** Whether the river's own ground lies here: gravel, a grown bank or the bed. */
	river(x: number, z: number): boolean {
		const { sheet } = this;
		if (!sheet?.read(x, z)) return false;
		return sheet.here.edge > -turfOf(sheet.bankOf(x, z), sheet.here.swing);
	}
	/** Metres the gravel or the bank stands over the water; below zero it is wet, null on land. */
	dry(x: number, z: number): number | null {
		return this.river(x, z) ? this.sheet!.here.bed : null;
	}
	/** Height of the ground as it is drawn. */
	readonly at: HeightAt = (x, z) => {
		if (this.river(x, z)) return this.sheet!.here.level + this.sheet!.here.bed;
		// The map's own water beside the river's outline is no ground anybody stands on.
		return this.look(x, z) && this.found.kind !== RIVER ? this.found.y : this.height(x, z);
	};
	kind(x: number, z: number): Kind | null {
		return this.look(x, z) ? (KINDS[this.found.kind]!.name as Kind) : null;
	}
}
