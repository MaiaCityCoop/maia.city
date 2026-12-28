// All street furniture of the city, with its names; what of it is drawn is decided in drawn.ts.
import type { DataTexture, Group, IUniform } from 'three';
import type { HeightAt } from '../../city/height';
import type { Frame } from '../part';
import { made } from '../render/queue';
import { KINDS, type Thing } from './catalog';
import type { ChunkMesh } from './chunks';
import { CELL, type Cell, Furnishing, moulding, type Spot, type Stock } from './drawn';
import type { Floor } from './floor';
import { type Library, table } from './library';
import { chanceAt } from './random';
import { PER_THING, THING_ROW } from './thing-glsl';

export class Things implements Stock {
	readonly object: Group;
	readonly drawn: ChunkMesh;
	readonly shadows: ChunkMesh;
	readonly list: Thing[];
	readonly kinds: Uint8Array;
	readonly cells: Cell[];
	/** x, y, z, heading; long, tint, trim, extra; seed, whether it is taken in for the winter. */
	readonly rows: Float32Array;
	private readonly texture: DataTexture;
	private readonly own: Furnishing;

	constructor(
		things: Thing[],
		library: Library,
		floor: Pick<Floor, 'lift'>,
		height: HeightAt,
		uniforms: Record<string, IUniform>
	) {
		this.list = [...things].sort((a, b) => cellOf(a) - cellOf(b));
		this.kinds = Uint8Array.from(this.list, (t) => KINDS.indexOf(t.kind));
		this.cells = cellsOf(this.list);
		const width = THING_ROW * PER_THING;
		const high = Math.max(Math.ceil(this.list.length / THING_ROW), 1);
		this.rows = new Float32Array(width * high * 4);
		this.list.forEach((t, i) => {
			writeRow(t, height(t.x, t.z) + floor.lift(t.x, t.z) + t.y, this.rows, i);
		});
		this.texture = table(this.rows, width, high);
		this.own = new Furnishing(this, made(moulding(this.kinds, library)), this.texture, uniforms);
		({ object: this.object, drawn: this.drawn, shadows: this.shadows } = this.own);
	}

	stands(i: number, winter: boolean, to: Spot): boolean {
		const [{ rows }, at] = [this, i * PER_THING * 4];
		if (winter && rows[at + 9]! > 0) return false;
		[to.x, to.y, to.z, to.long] = [rows[at]!, rows[at + 1]!, rows[at + 2]!, rows[at + 4]!];
		return true;
	}

	update(frame: Frame): void {
		this.own.update(frame);
	}

	dispose(): void {
		this.own.dispose();
		this.texture.dispose();
	}
}

type At = { x: number; z: number };
export const cellOf = ({ x, z }: At): number => Math.floor(x / CELL) * 4096 + Math.floor(z / CELL);
const middle = (v: number) => (Math.floor(v / CELL) + 0.5) * CELL;

/** The squares of a list that lies in their order. */
export function cellsOf(list: readonly At[]): Cell[] {
	const cells: Cell[] = [];
	list.forEach((t, i) => {
		const last = cells[cells.length - 1];
		if (last && cellOf(list[last.from]!) === cellOf(t)) last.to = i + 1;
		else cells.push({ x: middle(t.x), z: middle(t.z), from: i, to: i + 1 });
	});
	return cells;
}

/** What the shader reads of a thing whose foot is at height `y`. */
export function writeRow(t: Omit<Thing, 'kind' | 'y'>, y: number, to: Float32Array, i: number) {
	const seed = chanceAt(t.x, t.z, 11);
	const row = [t.x, y, t.z, t.heading, t.long, t.tint, t.trim, t.extra, seed, Number(t.summer)];
	to.set(row, i * PER_THING * 4);
}
