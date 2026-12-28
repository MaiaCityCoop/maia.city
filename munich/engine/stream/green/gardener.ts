// Grows beside the page: the models of all trees, their leaves for a season, and the hedges and beds
// of a tile. It lives in the worker of all that streams (builders.ts); where none may run it does the
// same on the page. Everything comes from the very code that plants the whole city (engine/plants).
import { load } from '../../../city/pack';
import { awayFrom, type TileId } from '../../../city/tile';
import type { Season } from '../../../film/types';
import { growAll } from '../../plants/grown';
import { dress, meanOf, type Model, type V3 } from '../../plants/model';
import type { Shape } from '../../plants/living';
import type { Tuft } from '../../plants/plots';
import { chance } from '../../plants/species';
import type { Sheet, TileNote } from '../contract';
import { ballOf } from '../houses/slim';
import { bodiesIn, type Hedge, type Plots, type PlotsFile, readPlotsOf, tuftsIn } from './plots';
import { readTrees, type Trees, type TreesFile } from './trees';

/** Where the files lie: 'trees', and every tile that has hedges or beds by its name. */
export type Addresses = Readonly<Record<string, string>>;

/** A season's leaves on a model: which picture each card shows, its colour, and the middle one. */
export type Dress = { leaf: Float32Array; tint: Uint8Array; mean: V3 };
/** A model as the page draws it. Its numbers go to the card and nowhere else. */
export type Sapling = Shape &
	Dress & {
		position: Float32Array;
		hub: Float32Array;
		normal: Int8Array;
		sway: Uint8Array;
		index: Uint16Array;
	};
export type Opened = { trees: Trees; saplings: Sapling[]; first: number[]; tiles: TileNote[] };
export type NotesMeta = { tiles: TileNote[] };

/** Hedges with their leaves, and beds: both lie flat on the ground, or stand on it for good. */
export const KINDS = ['hedges', 'beds'] as const;
export type GreenKind = (typeof KINDS)[number];
/** Metres around the eye in which twigs and flowers stand on them: where they have shrunk into
 * their bed (plants/bedding.ts), and the way the eye goes before the next ones are there. */
export const AROUND = 34 + 14;
/** Numbers of a tuft as its shader reads them. */
export const TUFT = 8;
/** Tufts there may be around the eye at once; those farthest off are left out. */
export const TUFTS = 9000;
/** Tiles kept read, for the tufts around the eye. */
const KEPT = 4;

const dressed = (model: Model, season: Season): Dress => {
	dress(model, season);
	const { leaf, tint } = model.arrays;
	return { leaf, tint, mean: meanOf(model) };
};

export class Gardener {
	private files: Addresses = {};
	private notes: TileNote[] = [];
	private readonly tiles = new Map<TileId, Promise<Plots>>();
	/** The tufts of the plots around the last place somebody asked for. */
	private tufts = new Map<string, Float32Array>();

	/** All trees of the city with their models in the leaves of a season, and a list of the tiles. */
	async open(files: Addresses, season: Season): Promise<Opened> {
		this.files = files;
		const [trees, plots] = await Promise.all([
			load<TreesFile['meta']>(files.trees!),
			load<NotesMeta>(files.plots!)
		]);
		this.notes = plots.meta.tiles;
		const { models, first } = growAll();
		const saplings = models.map((model): Sapling => {
			const { species, half, radius, near, far, index, arrays } = model;
			const { position, hub, normal, sway } = arrays;
			return {
				...{ species, half, radius, near, far, index, position, hub, normal, sway },
				...dressed(model, season)
			};
		});
		return { trees: readTrees(trees), saplings, first, tiles: this.notes };
	}

	/** Another season's leaves, model by model. Nobody keeps the models for the few times a year, so
	 * they are grown again: a second of work beside the page. */
	wear(season: Season): Dress[] {
		return growAll().models.map((model) => dressed(model, season));
	}

	private tile(id: TileId): Promise<Plots> {
		const known = this.tiles.get(id);
		if (known) {
			this.tiles.delete(id);
			this.tiles.set(id, known);
			return known;
		}
		const made = load<PlotsFile['meta']>(this.files[id]!).then(readPlotsOf);
		this.tiles.set(id, made);
		made.catch(() => this.tiles.delete(id));
		for (const old of this.tiles.keys()) if (this.tiles.size > KEPT) this.tiles.delete(old);
		return made;
	}

	async build(id: TileId, kind: GreenKind): Promise<Sheet[]> {
		return sheetsOf(await this.tile(id), kind);
	}

	/** What stops whoever walks. */
	async hedges(id: TileId): Promise<Hedge[]> {
		return (await this.tile(id)).hedges;
	}

	/** Every twig and flower around a place, in one sheet. */
	async around(x: number, z: number): Promise<Sheet[]> {
		const before = this.tufts;
		this.tufts = new Map();
		const near = this.notes.filter(({ box }) => awayFrom(box, x, z) < AROUND);
		for (const { id } of near) {
			const plots = await this.tile(id);
			plots.list.forEach(({ rings }, i) => {
				if (!beside(rings[0]!, x, z)) return;
				const key = `${id} ${i}`;
				this.tufts.set(key, before.get(key) ?? wordsOf(tuftsIn(plots, i)));
			});
		}
		return tuftSheet([...this.tufts.values()], x, z);
	}
}

/** Whether a ring has a point near a place, or its box holds the place. */
function beside(ring: readonly (readonly [number, number])[], x: number, z: number): boolean {
	const [xs, zs] = [ring.map(([a]) => a), ring.map(([, b]) => b)];
	const box = { minX: Math.min(...xs), maxX: Math.max(...xs) };
	return awayFrom({ ...box, minZ: Math.min(...zs), maxZ: Math.max(...zs) }, x, z) < AROUND;
}

/** Hedges or beds of a tile as one sheet; nothing where it has none. */
export function sheetsOf(plots: Plots, kind: GreenKind): Sheet[] {
	const { pos, normal, leaf, index } = bodiesIn(plots, kind === 'hedges');
	if (!index.length) return [];
	const [position, many] = [Float32Array.from(pos), pos.length / 3];
	const short = new Int8Array(many * 4);
	for (let v = 0; v < many; v++) {
		const n = [normal[v * 3]!, normal[v * 3 + 1]!, normal[v * 3 + 2]!];
		const long = Math.hypot(...n) || 1;
		short.set(
			n.map((c) => Math.round((c / long) * 127)),
			v * 4
		);
	}
	const Index = many > 65535 ? Uint32Array : Uint16Array;
	const rows = [
		{ name: 'position', array: position, size: 3 },
		{ name: 'normal', array: short, size: 4, unit: true },
		{ name: 'leaf', array: Float32Array.from(leaf), size: 3 }
	];
	return [{ rows, index: Index.from(index), ball: ballOf(position) }];
}

/** Its place and size, below zero for a twig; its lean, its patch and its luck. */
function wordsOf(tufts: readonly Tuft[]): Float32Array {
	const out = new Float32Array(tufts.length * TUFT);
	tufts.forEach(({ x, y, z, kind, size, lean, patch }, i) =>
		out.set([x, y, z, kind ? size : -size, ...lean, patch, chance(x, z)], i * TUFT)
	);
	return out;
}

/** The tufts within reach of a place, copied into one list. */
export function tuftSheet(lists: readonly Float32Array[], x: number, z: number): Sheet[] {
	const near: { list: Float32Array; at: number; far: number }[] = [];
	for (const list of lists)
		for (let at = 0; at < list.length; at += TUFT) {
			const far = Math.hypot(list[at]! - x, list[at + 2]! - z);
			if (far < AROUND) near.push({ list, at, far });
		}
	if (near.length > TUFTS) {
		near.sort((a, b) => a.far - b.far);
		near.length = TUFTS;
	}
	if (!near.length) return [];
	const array = new Float32Array(near.length * TUFT);
	near.forEach(({ list, at }, i) => array.set(list.subarray(at, at + TUFT), i * TUFT));
	const rows = [{ name: 'tuft', array, size: TUFT }];
	return [{ rows, index: new Uint16Array(0), ball: [x, 0, z, AROUND], copies: near.length }];
}
