// Makes the stone of a building ready beside the page: its small parts as sheets, and its bodies as
// whoever walks asks them, grid and all. It lives in the worker of all parts that stream.
import { type Arrays, load } from '../../../city/pack';
import { pixels } from '../../landmarks/kit/paint';
import { Solids } from '../../move/solids';
import { type Sheet, type Weight, weightOf } from '../contract';
import { blocksOf, type FarMeta, type Lot, type NearMeta, sheetsOf } from './data';
import { type PlainMeta, plainOf } from './plain';

export type Addresses = Readonly<Record<string, string>>;
/** What is there from the beginning: every building as it looks from afar. */
export type Opened = FarMeta & { sheets: Sheet[] };
/** The small parts of a building, and what stops people in them. */
export type Carved = { sheets: Sheet[]; pieces: NearMeta['pieces']; lots: Lot[]; solids?: Solids };
type File<M> = { arrays: Arrays; meta: M };

export const openedOf = ({ arrays, meta }: File<FarMeta>): Opened => ({
	...meta,
	sheets: sheetsOf(arrays, meta.pieces)
});
export function carvedOf({ arrays, meta }: File<NearMeta>): Carved {
	const blocks = blocksOf(arrays);
	return {
		...{ sheets: sheetsOf(arrays, meta.pieces), pieces: meta.pieces, lots: meta.lots },
		...(blocks.length && { solids: new Solids(blocks) })
	};
}

/** Bytes of all lists below a thing. */
function listed(it: unknown): number {
	if (ArrayBuffer.isView(it)) return it.byteLength;
	if (!it || typeof it !== 'object') return 0;
	return Object.values(it).reduce((sum: number, one) => sum + listed(one), 0);
}
/** What a building with its small parts holds on the card, and on the page. */
export function heldBy(file: File<NearMeta>): Weight {
	const { sheets, solids } = carvedOf(file);
	return { card: sheets.reduce((sum, it) => sum + weightOf(it), 0), page: listed(solids) };
}

export class Carver {
	private readonly files = new Map<string, Addresses>();

	/** `set`: which buildings; every part that is made of stone has its own. */
	async open(set: string, files: Addresses): Promise<Opened> {
		this.files.set(set, files);
		return openedOf(await load<FarMeta>(files.far!));
	}
	/** Shapes of the set that are not of stone. */
	async plain(set: string, file: string): Promise<Sheet[]> {
		return plainOf(await load<PlainMeta>(this.files.get(set)![file]!));
	}
	/** The pictures of all kinds of stone, which take a phone's page too long. */
	paint(): Uint8Array<ArrayBuffer> {
		return pixels();
	}
	async build(set: string, file: string): Promise<Carved> {
		return carvedOf(await load<NearMeta>(this.files.get(set)![file]!));
	}
}
