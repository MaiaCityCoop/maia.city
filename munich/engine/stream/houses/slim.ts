// Corners at half their size. A corner of the houses says 48 bytes, and most of them say the same
// 28 as the three beside it: how long the wall is, how many windows it has, its colour. That is
// written down once, as a skin, in one picture all houses share, and the corner keeps its number.
import type { Soup } from '../../facades/soup';
import type { Sheet } from '../contract';

/** Rows of the skins' picture. */
export const ROOM = 384;
/** Words of four bytes per skin, skins in one row of the picture, and dots of 16 bytes per skin. */
export const WORDS = 8;
export const WIDE = 512;
export const DOTS = WORDS / 4;

/** Gives out rows of the skins' picture. */
export interface Room {
	take(rows: number): number;
}

/** The skins met so far, each by its words. */
class Skins {
	private readonly known = new Map<string, number>();
	private readonly words: number[] = [];
	private last = new Uint32Array(WORDS);
	private at = -1;

	of(own: Uint32Array): number {
		if (this.at >= 0 && own.every((v, k) => v === this.last[k])) return this.at;
		const key = own.join();
		let at = this.known.get(key);
		if (at === undefined) {
			this.known.set(key, (at = this.known.size));
			this.words.push(...own);
		}
		this.last.set(own);
		return (this.at = at);
	}

	/** Whole rows of the picture, the end of the last one empty. */
	rows(): { many: number; words: Uint32Array } {
		const many = Math.ceil(this.known.size / WIDE);
		const words = new Uint32Array(many * WIDE * WORDS);
		words.set(this.words);
		return { many, words };
	}
}

const MOST = 65535;
/** Corners of a sheet, more or less: with its triangles a megabyte, which is what one frame sends. */
const SHEET = 34_000;

/** Bytes of a pile once it is packed, without its skins. */
export const bytesOf = ({ corners, triangles }: Soup): number => corners * 24 + triangles * 6;

/** A few sheets of many small piles. */
export function slim(piles: readonly Soup[], room: Room): Sheet[] {
	const lots: Soup[][] = [];
	let corners = Infinity;
	for (const pile of piles) {
		if (!pile.corners) continue;
		if (corners + pile.corners > SHEET) {
			lots.push([]);
			corners = 0;
		}
		lots.at(-1)!.push(pile);
		corners += pile.corners;
	}
	return lots.map((lot) => sheetOf(lot, room));
}

function sheetOf(piles: readonly Soup[], room: Room): Sheet {
	const all = piles.map((s) => s.geometry());
	const corners = all.reduce((sum, g) => sum + g.attributes.position!.count, 0);
	const position = new Float32Array(corners * 3);
	const normal = new Int8Array(corners * 4);
	const at = new Uint16Array(corners * 2);
	const skin = new Uint32Array(corners);
	const index = new (corners > MOST ? Uint32Array : Uint16Array)(
		all.reduce((sum, g) => sum + g.index!.count, 0)
	);
	const skins = new Skins();
	const own = new Uint32Array(WORDS);
	let [first, from] = [0, 0];
	for (const g of all) {
		const list = (name: string) => g.attributes[name]!.array as Uint8Array;
		const words = (name: string) => new Uint32Array(list(name).slice().buffer);
		position.set(list('position'), first * 3);
		normal.set(list('normal'), first * 4);
		at.set(list('aAt'), first * 2);
		const [size, rows, pane] = [words('aSize'), words('aRows'), words('aPane')];
		const [kind, color] = [words('aKind'), words('color')];
		for (let i = 0; i < pane.length; i++) {
			own[0] = size[i * 2]!;
			own[1] = size[i * 2 + 1]!;
			own[2] = rows[i * 2]!;
			own[3] = rows[i * 2 + 1]!;
			own[4] = pane[i]!;
			own[5] = kind[i]!;
			own[6] = color[i]!;
			skin[first + i] = skins.of(own);
		}
		const { array } = g.index!;
		for (let k = 0; k < array.length; k++) index[from + k] = array[k]! + first;
		first += pane.length;
		from += array.length;
	}
	const { many, words } = skins.rows();
	const row = room.take(many);
	for (let i = 0; i < corners; i++) skin[i]! += row * WIDE;
	return {
		rows: [
			{ name: 'position', array: position, size: 3 },
			{ name: 'normal', array: normal, size: 4, unit: true },
			{ name: 'aAt', array: at, size: 2 },
			{ name: 'aSkin', array: skin, size: 1 }
		],
		index,
		ball: ballOf(position),
		skins: { first: row, many, words }
	};
}

/** A ball around some places: around the middle of their box, as three.js does it. */
export function ballOf(position: Float32Array): Sheet['ball'] {
	const [low, high] = [
		[1e9, 1e9, 1e9],
		[-1e9, -1e9, -1e9]
	];
	for (let i = 0; i < position.length; i++) {
		low[i % 3] = Math.min(low[i % 3]!, position[i]!);
		high[i % 3] = Math.max(high[i % 3]!, position[i]!);
	}
	const [x, y, z] = low.map((v, k) => (v + high[k]!) / 2) as [number, number, number];
	let far = 0;
	for (let i = 0; i < position.length; i += 3)
		far = Math.max(far, Math.hypot(position[i]! - x, position[i + 1]! - y, position[i + 2]! - z));
	return [x, y, z, far];
}
