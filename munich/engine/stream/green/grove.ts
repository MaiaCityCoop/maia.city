// All trees and shrubs of the city, twelve bytes each: where each one stands to the centimetre, how
// tall and wide it is and of which kind. Everything else about a tree follows from its place, as it
// always did. So this one small list is both: from it the page takes the living trees around the eye
// (plants/living.ts), and every tree there is lies on the card as a picture for good (cards.ts). No
// tree has to come or go, and none can be missing. Pure numbers but for the vector it is asked with.
import type { Vector3 } from 'three';
import type { Box } from '../../../city/geo';
import { awayFrom, boxOf } from '../../../city/tile';
import type { Season } from '../../../film/types';
import type { Shape, Wood } from '../../plants/living';
import { chance, HABIT, SPECIES, type Species } from '../../plants/species';
import { hueWide, type Standing, wordsOf } from '../../plants/stand';
import { ACROSS, BEHIND, BRINGS, cellOf, cornerOf, DOWN, SIDE, type Trees } from './trees';

const CELLS = ACROSS * DOWN;
type Tile = { box: Box; left: number; top: number; from: number; to: number };

export class Grove implements Wood {
	readonly count: number;
	readonly tiles: Tile[] = [];
	readonly takers: readonly string[];
	/** Where the trees of each square begin. */
	private readonly begins: Uint32Array;
	readonly whose: Uint8Array;
	private there = 0;
	private wideHue = hueWide('summer');
	private last = 0;

	/** `first` is where the models of each species begin among `shapes`. */
	constructor(
		private readonly trees: Trees,
		private readonly shapes: readonly Pick<Shape, 'half' | 'radius'>[],
		private readonly first: readonly number[]
	) {
		const { meta, x, z, kind, whose } = trees;
		[this.count, this.whose, this.takers] = [kind.length, whose, meta.takers];
		this.begins = new Uint32Array(meta.tiles.length * CELLS + 1);
		let from = 0;
		meta.tiles.forEach(({ id, many }, t) => {
			const box = boxOf(id);
			const [left, top] = cornerOf(box);
			this.tiles.push({ box, left, top, from, to: from + many });
			for (let i = from; i < from + many; i++) this.begins[t * CELLS + cellOf(x[i]!, z[i]!) + 1]!++;
			from += many;
		});
		for (let c = 1; c < this.begins.length; c++) this.begins[c]! += this.begins[c - 1]!;
	}

	/** Bytes the page keeps for all of them. */
	get weight(): number {
		const { x, z, y, tall, wide, kind, whose } = this.trees;
		const all = [x, z, y, tall, wide, kind, whose, this.begins];
		return all.reduce((n, { byteLength }) => n + byteLength, 0);
	}

	/** A part of the city stands in its place now and plants it itself, or it has gone. */
	replace(name: string, there: boolean): void {
		const bit = 1 << this.takers.indexOf(name);
		if (this.takers.includes(name)) this.there = there ? this.there | bit : this.there & ~bit;
	}
	/** Whether trees with these bits stand right now. */
	stands(whose: number): boolean {
		if (!whose) return true;
		const brings = whose >> BRINGS;
		return !(whose & this.there) && (!brings || !!(brings & this.there));
	}

	season(season: Season): void {
		this.wideHue = hueWide(season);
	}

	private tileOf(i: number): Tile {
		const { tiles } = this;
		const known = tiles[this.last]!;
		if (i >= known.from && i < known.to) return known;
		let [low, high] = [0, tiles.length - 1];
		while (low < high) {
			const middle = (low + high) >> 1;
			if (i < tiles[middle]!.to) high = middle;
			else low = middle + 1;
		}
		return tiles[(this.last = low)]!;
	}

	around(x: number, z: number, reach: number, out: Uint32Array): number {
		let n = 0;
		const row = (v: number, most: number) => Math.min(Math.max(Math.floor(v / SIDE), 0), most - 1);
		this.tiles.forEach(({ box, left, top, from, to }, t) => {
			if (from === to || awayFrom(box, x, z) > reach) return;
			const [u, v, r] = [x * 100 - left, z * 100 - top, reach * 100];
			const [a, b] = [row(u - r, ACROSS), row(u + r, ACROSS)];
			for (let j = row(v - r, DOWN); j <= row(v + r, DOWN); j++) {
				const at = t * CELLS + j * ACROSS;
				for (let i = this.begins[at + a]!; i < this.begins[at + b + 1]! && n < out.length; i++)
					if (this.stands(this.whose[i]!)) out[n++] = i;
			}
		});
		return n;
	}

	foot(i: number, to: Vector3): void {
		const [{ left, top }, { x, y, z }] = [this.tileOf(i), this.trees];
		to.set((left + x[i]!) / 100, y[i]! / 100, (top + z[i]!) / 100);
	}

	model = (i: number): number => this.tree(i).model;

	species = (i: number): Species => SPECIES[this.trees.kind[i]! & ~BEHIND]!;
	/** Whether it stands behind the houses. */
	behind = (i: number): boolean => !!(this.trees.kind[i]! & BEHIND);

	/** A tree as whoever draws all of them at once knows it. */
	tree(i: number): Standing {
		const [{ left, top }, { trees }] = [this.tileOf(i), this];
		const [x, z] = [(left + trees.x[i]!) / 100, (top + trees.z[i]!) / 100];
		const kind = trees.kind[i]! & ~BEHIND;
		return {
			...{ x, y: trees.y[i]! / 100, z, turn: chance(x, z + 1) * Math.PI * 2 },
			model: this.first[kind]! + Math.floor(chance(z, x) * HABIT[SPECIES[kind]!].models),
			...{ tall: trees.tall[i]! / 100, wide: trees.wide[i]! / 100 }
		};
	}

	write(i: number, to: Float32Array, at: number): void {
		const tree = this.tree(i);
		wordsOf(tree, this.shapes[tree.model]!, this.wideHue, to, at);
	}
}
