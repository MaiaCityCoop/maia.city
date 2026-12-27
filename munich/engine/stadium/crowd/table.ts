// The table with one row per spectator that the shaders read, what everybody is made of, and the
// last lines of 256 rows for those who walk: only those go to the graphics card in every frame.
import type { DataTexture } from 'three';
import type { Season } from '../../../film/types';
import { table } from '../../people/library';
import type { Wardrobe } from '../../people/wardrobe';
import { type Dressed, dressed, rowOf } from './clothes';
import { FAN_ROW, PER_FAN } from './fan.glsl';
import type { Folk } from './folk';

const LINE = FAN_ROW * PER_FAN * 4;
/** Lines for those who walk: so many at most, times 256. */
export const WALKING = 7;
/** Pieces one person may wear at most. */
const PIECES = 12;
/** People dressed before others may have a turn. */
const PORTION = 128;

export class Table {
	readonly rows: Float32Array;
	readonly texture: DataTexture;
	/** The number of the first who walks. */
	readonly walkers: number;
	/** Per person: which pieces of the library, and how many. */
	readonly pieces: Uint16Array;
	readonly count: Uint8Array;
	/** Whose clothes somebody wears: a walker borrows those of the place they belong to. */
	readonly wearer: Uint32Array;
	private uploaded = false;

	constructor(readonly folk: Folk) {
		const lines = Math.ceil(folk.list.length / FAN_ROW) + WALKING;
		this.walkers = (lines - WALKING) * FAN_ROW;
		this.rows = new Float32Array(lines * LINE);
		this.texture = table(this.rows, FAN_ROW * PER_FAN, lines);
		this.texture.onUpdate = () => {
			this.uploaded = true;
		};
		this.pieces = new Uint16Array(this.walkers * PIECES);
		this.count = new Uint8Array(this.walkers);
		this.wearer = Uint32Array.from({ length: this.walkers + WALKING * FAN_ROW }, (_, i) => i);
	}

	static at = (i: number): number => i * PER_FAN * 4;

	/** Everybody changes: the season is another, or it begins to rain. */
	*dress(wardrobe: Wardrobe, season: Season, wet: boolean): Generator<void> {
		const { list } = this.folk;
		for (let i = 0; i < list.length; i++) {
			const all: Dressed = dressed(list[i]!, season, wet);
			rowOf(list[i]!, all, this.rows, Table.at(i));
			const worn = all.look.pieces.slice(0, PIECES);
			this.count[i] = worn.length;
			worn.forEach((name, k) => {
				this.pieces[i * PIECES + k] = wardrobe.worn(all.look, name);
			});
			if (i % PORTION === PORTION - 1) yield;
		}
		this.whole();
	}
	/** The whole table goes to the card again. */
	whole(): void {
		this.uploaded = false;
		this.texture.clearUpdateRanges();
		this.texture.needsUpdate = true;
	}
	/** Only the lines of the first so many who walk. */
	line(many: number): void {
		const from = this.walkers * PER_FAN * 4;
		if (this.uploaded)
			for (let i = 0; i < many; i += FAN_ROW)
				this.texture.addUpdateRange(from + (i / FAN_ROW) * LINE, LINE);
		this.texture.needsUpdate = true;
	}
	pieceOf(i: number, k: number): number {
		return this.pieces[this.wearer[i]! * PIECES + k]!;
	}
	countOf(i: number): number {
		return this.count[this.wearer[i]!]!;
	}
	dispose(): void {
		this.texture.dispose();
	}
}
