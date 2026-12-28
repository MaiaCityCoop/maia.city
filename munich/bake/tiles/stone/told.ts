// Writes moulded shapes and the bodies cut out of them in whole steps (engine/stream/stone/data.ts):
// a shape in pieces of a megabyte at most, each counted from its own middle, so that a statue is told
// finer than a bridge.
import type { BufferGeometry } from 'three';
import type { Arrays } from '../../../city/pack';
import { type Body, isPost } from '../../../engine/body';
import {
	BODY,
	LARGE,
	type Lot,
	MOST,
	PICTURE,
	type Piece
} from '../../../engine/stream/stone/data';
import { wound } from '../../../engine/stream/wire';

type Cut = { corners: number[]; index: number[] };
/** The triangles in their order, a new piece wherever the last one has corners enough. */
function pieces(index: ArrayLike<number>, most: number): Cut[] {
	const out: Cut[] = [];
	let own = new Map<number, number>();
	for (let i = 0; i < index.length; i += 3) {
		const three = [index[i]!, index[i + 1]!, index[i + 2]!];
		if (!out.length || own.size + three.filter((v) => !own.has(v)).length > most) {
			out.push({ corners: [], index: [] });
			own = new Map();
		}
		const { corners, index: words } = out.at(-1)!;
		for (const v of three) {
			if (!own.has(v)) own.set(v, corners.push(v) - 1);
			words.push(own.get(v)!);
		}
	}
	return out;
}

/** For every corner the first one of the face it belongs to: faces share no corners. */
function facesOf({ corners, index }: Cut): number[] {
	const up = corners.map((_, i) => i);
	const first = (i: number): number => {
		let at = i;
		while (up[at] !== at) at = up[at] = up[up[at]!]!;
		return at;
	};
	for (let i = 0; i < index.length; i += 3) {
		const [a, b, c] = [0, 1, 2].map((k) => first(index[i + k]!)) as [number, number, number];
		const least = Math.min(a, b, c);
		up[a] = up[b] = up[c] = least;
	}
	return corners.map((_, i) => first(i));
}

type Picture = { picture: number[]; step: number[] };
/** Where in the stone's picture each corner lies, and in how small steps that is told. A long wall
 * counts its repeats from its own middle: the picture is the same in every one of them. */
function pictured(cut: Cut, skin: ArrayLike<number>): Picture {
	const spans = new Map<number, [number, number, number, number]>();
	const faces = facesOf(cut);
	const at = (i: number, k: number) => skin[cut.corners[i]! * 3 + k]!;
	faces.forEach((face, i) => {
		const it = spans.get(face) ?? [Infinity, -Infinity, Infinity, -Infinity];
		for (const k of [0, 1]) {
			it[k * 2] = Math.min(it[k * 2]!, at(i, k));
			it[k * 2 + 1] = Math.max(it[k * 2 + 1]!, at(i, k));
		}
		spans.set(face, it);
	});
	const most = LARGE / 2 ** PICTURE;
	const how = new Map(
		[...spans].map(([face, it]) => {
			const off = [0, 1].map((k) => {
				const [low, high] = [it[k * 2]!, it[k * 2 + 1]!];
				return Math.max(-low, high) > most ? Math.round((low + high) / 2) : 0;
			});
			const wide = Math.max(...it.map((v, n) => Math.abs(v - off[n >> 1]!)));
			return [face, { off, step: Math.min(Math.floor(Math.log2(LARGE / wide)), PICTURE) }];
		})
	);
	const out: Picture = { picture: [], step: [] };
	faces.forEach((face, i) => {
		const { off, step } = how.get(face)!;
		if (step < 7) throw new Error('a face is too long for its picture');
		for (const k of [0, 1]) out.picture.push(Math.round((at(i, k) - off[k]!) * 2 ** step));
		out.step.push(step);
	});
	return out;
}

/** The least and the greatest of each axis among some corners. */
function boundsOf(at: ArrayLike<number>, corners: Iterable<number>) {
	const [low, high] = [
		[Infinity, Infinity, Infinity],
		[-Infinity, -Infinity, -Infinity]
	];
	for (const v of corners)
		for (let k = 0; k < 3; k++) {
			low[k] = Math.min(low[k]!, at[v * 3 + k]!);
			high[k] = Math.max(high[k]!, at[v * 3 + k]!);
		}
	return {
		mid: low.map((v, k) => (v + high[k]!) / 2) as [number, number, number],
		half: low.map((v, k) => (high[k]! - v) / 2)
	};
}

type Told = Record<'at' | 'picture' | 'step' | 'layer' | 'index', number[]>;
const append = (to: number[], more: Iterable<number>) => {
	for (const v of more) to.push(v);
};
type Lists = [at: ArrayLike<number>, normal: Int8Array, skin: Float32Array, tint: Uint8Array];
/** Shapes one after the other in the same lists. */
export class Row {
	readonly pieces: Piece[] = [];
	private readonly all: Told = { at: [], picture: [], step: [], layer: [], index: [] };
	private readonly tint: number[][] = [[], [], [], []];
	private readonly up: number[][] = [[], [], []];

	/** Adds a shape and answers how many pieces it has; `step` is the most metres its corners may be
	 * told apart. */
	add({ attributes, index }: BufferGeometry, step = Infinity, most = MOST): number {
		const [at, normal, skin, tint] = ['position', 'normal', 'aSkin', 'aTint'].map(
			(name) => attributes[name]!.array
		) as unknown as Lists;
		const cuts = pieces(index!.array, most);
		const { all } = this;
		const { mid: from, half } = boundsOf(at, new Set(index!.array));
		const grain = Math.min(Math.max(...half) / LARGE, step);
		const told = (v: number, k: number) => Math.round((v - from[k]!) / grain);
		for (const cut of cuts) {
			const { corners } = cut;
			const own = boundsOf(at, corners);
			const [x, y, z] = own.mid.map(told) as [number, number, number];
			const ball: Piece['ball'] = [x, y, z, Math.ceil(Math.hypot(...own.half) / grain) + 1];
			this.pieces.push({
				...{ corners: corners.length, words: cut.index.length, from, grain, ball }
			});
			for (const v of corners) for (let k = 0; k < 3; k++) all.at.push(told(at[v * 3 + k]!, k));
			const { picture, step: steps } = pictured(cut, skin);
			append(all.picture, picture);
			append(all.step, steps);
			for (const v of corners) all.layer.push(skin[v * 3 + 2]!);
			append(all.index, cut.index);
			this.up.forEach((to, k) => corners.forEach((v) => to.push(normal[v * 4 + k]!)));
			this.tint.forEach((to, k) => corners.forEach((v) => to.push(tint[v * 4 + k]!)));
		}
		return cuts.length;
	}

	arrays(): Arrays {
		const { at, picture, step, layer, index } = this.all;
		return {
			...{ at: wound(at, 3), picture: wound(picture, 2), layer: Uint8Array.from(layer) },
			step: Uint8Array.from(step),
			up: new Uint8Array(Int8Array.from(this.up.flat()).buffer),
			...{ tint: Uint8Array.from(this.tint.flat()), index: wound(index) }
		};
	}
}

/** Bodies cut out of a shape, in the order of their lots. */
export function bodiesTold(lots: ReadonlyMap<string, readonly Body[]>): {
	arrays: Arrays;
	lots: Lot[];
} {
	const [many, points, heights]: [number[], number[], number[]] = [[], [], []];
	const step = (v: number) => Math.round(v * BODY);
	for (const [name, bodies] of lots)
		for (const body of bodies) {
			if (isPost(body) || body.rings.length !== 1 || body.walls || body.seasons)
				throw new Error(`${name} has a body that was not cut`);
			const [ring] = body.rings;
			many.push(ring!.length);
			for (const [x, z] of ring!) points.push(step(x), step(z));
			heights.push(step(body.low), step(body.high));
		}
	if (many.some((n) => n > 255)) throw new Error('a body has too many corners');
	return {
		arrays: {
			cutMany: Uint8Array.from(many),
			...{ cut: wound(points, 2), cutHigh: wound(heights, 2) }
		},
		lots: [...lots].map(([name, bodies]) => ({ name, many: bodies.length }))
	};
}
