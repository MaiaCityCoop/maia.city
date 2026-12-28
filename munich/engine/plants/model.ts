// A grown tree as triangles: tubes for the wood, one card for every spray of leaves. One index
// holds both levels of detail: the coarse tubes and the first cards are the far tree, the fine
// tubes and all cards the near one. What the seasons change is rewritten in place by dress().
import type { Season } from '../../film/types';
import { made } from '../render/queue';
import { cross, unit, type Branch, type Skeleton, type Spray } from './grow';
import { chance, HABIT, SPECIES, type Species } from './species';
import { TILES } from './tiles';

export type V3 = [number, number, number];
/** Quarter of a species' leaf picture a card shows. */
export const CELLS = { grown: 0, young: 1, twig: 2, bloom: 3 } as const;
export const BARKS = ['furrowed', 'patched', 'white', 'scaly'] as const;
/** Layers of the leaf pictures: one per species, then the barks. */
export const layerOf = (species: Species) => SPECIES.indexOf(species);
export const barkLayer = (kind: (typeof BARKS)[number]) => SPECIES.length + BARKS.indexOf(kind);

export const tileLayer = (tile: (typeof TILES)[number]) =>
	SPECIES.length + BARKS.length + TILES.indexOf(tile);

/** Share of the cards the far tree keeps. */
export const KEEP = 0.36;

export type Model = {
	species: Species;
	/** Metres: half the height and the widest radius with all twigs, as the impostor is framed. */
	half: number;
	radius: number;
	arrays: {
		position: Float32Array;
		/** The point a card grows from; it shrinks into it when it is left out. */
		hub: Float32Array;
		normal: Int8Array;
		/** u, v and layer in the leaf pictures. */
		leaf: Float32Array;
		/** Square root of the linear colour, and 1 for leaves, 0 for wood. */
		tint: Uint8Array;
		/** Limb's phase, share of the limb's sway, rank, light. */
		sway: Uint8Array;
	};
	index: Uint16Array;
	/** Where the far tree ends and the near one begins and ends in the index. */
	far: { start: number; count: number };
	near: { start: number; count: number };
	/** First vertex of the cards, and the numbers dress() reads for each card. */
	cards: { first: number; dice: Float32Array };
};

class Builder {
	position: number[] = [];
	hub: number[] = [];
	normal: number[] = [];
	leaf: number[] = [];
	sway: number[] = [];
	get count(): number {
		return this.position.length / 3;
	}
	put(at: V3, hub: V3, normal: V3, leaf: V3, sway: [number, number, number, number]): void {
		this.position.push(...at);
		this.hub.push(...hub);
		this.normal.push(...normal, 0);
		this.leaf.push(...leaf);
		this.sway.push(...sway);
	}
}

/** The trunk with two more rings at its foot, where it spreads into the roots. */
function rooted(b: Branch): Branch {
	const [p, q] = [b.at[0]!, b.at[1]!];
	const [r, s] = [b.radius[0]!, b.radius[1]!];
	const more = [0.16, 0.46];
	const at = more.map((t) => [0, 1, 2].map((k) => p[k]! + (q[k]! - p[k]!) * t) as V3);
	const radius = more.map((t) => s + (r - s) * (1 - t) ** 2.2);
	return { ...b, at: [p, ...at, ...b.at.slice(1)], radius: [r, ...radius, ...b.radius.slice(1)] };
}

/** How far the roots swell out of the trunk at an angle: a few narrow ridges, one stronger than the
 * next, each leaving the trunk at its own height and running into the ground. */
function root(a: number, y: number, thick: number): [swell: number, slope: number] {
	if (thick <= 0.1) return [0, 0];
	const at = (turn: number) => {
		const [one, two] = [Math.cos(1.5 * turn + 0.7), Math.cos(2.5 * turn + 2.1)];
		const high = 2.7 + 1.2 * Math.cos(2 * turn + 1.3);
		return (0.08 + 0.6 * one ** 4 + 0.42 * two ** 4) * Math.exp(-Math.max(y, 0) * high);
	};
	// The trunk closes after a whole turn, and so must its roots.
	const round = (turn: number) => at(((turn % TURN) + TURN) % TURN);
	return [round(a), (round(a + 0.05) - round(a - 0.05)) / 0.1];
}
const TURN = Math.PI * 2;

/** A tube around a branch with a given number of sides, using every `skip`th point. */
function tube(b: Builder, branch: Branch, sides: number, skip: number, layer: number): number[] {
	const index: number[] = [];
	const last = branch.at.length - 1;
	const rings: number[] = [];
	for (let i = 0; i < last; i += skip) rings.push(i);
	rings.push(last);
	let along = 0;
	let side: V3 = [1, 0, 0];
	rings.forEach((r, n) => {
		const p = branch.at[r]!;
		const q = branch.at[rings[Math.min(n + 1, rings.length - 1)]!]!;
		const o = branch.at[rings[Math.max(n - 1, 0)]!]!;
		const dir = unit([q[0] - o[0], q[1] - o[1], q[2] - o[2]]);
		const other = unit(cross(dir, side));
		side = cross(other, dir);
		if (n) along += Math.hypot(p[0] - o[0], p[1] - o[1], p[2] - o[2]);
		const radius = branch.radius[r]!;
		const first = b.count;
		const free =
			branch.level === 0 ? 0 : (branch.level === 2 ? 0.45 : 0) + (0.55 * n) / rings.length;
		for (let s = 0; s <= sides; s++) {
			const a = (s / sides) * Math.PI * 2;
			const [swell, slope] = branch.level ? [0, 0] : root(a, p[1], branch.radius[0]!);
			const ring = (x: number, y: number) =>
				[0, 1, 2].map((k) => side[k]! * x + other[k]! * y) as V3;
			const [c0, s0] = [Math.cos(a), Math.sin(a)];
			const n3 = unit(ring(c0 + slope * s0, s0 - slope * c0));
			const out = ring(c0, s0);
			const wide = radius * (1 + swell);
			const at: V3 = [p[0] + out[0] * wide, p[1] + out[1] * wide, p[2] + out[2] * wide];
			// The picture of the bark is a metre and a quarter wide; thin wood shows a strip of it.
			const u = (s / sides) * Math.max(Math.round((branch.radius[0]! * 6.28) / 1.25), 0.25);
			const light = branch.level === 0 ? 0.8 : 0.6;
			b.put(at, at, n3, [u, along / 1.25, layer], [branch.phase, free, 0, light]);
			if (n && s < sides) {
				const [c, d] = [first + s, first + s - sides - 1];
				index.push(d, c, c + 1, d, c + 1, d + 1);
			}
		}
	});
	return index;
}

/** Evenly spread along the ranks, so a share of the cards is that share at any distance. */
const luckOf = (i: number) => (i * 0.618034 + 0.31) % 1;

/** The chestnut's flowers stand up like candles, whichever way their branch grows. */
function upright(species: Species, s: Spray, i: number): Spray {
	const { grown, young, bloom } = HABIT[species].dress.spring;
	const luck = luckOf(i) - grown - young;
	if (species !== 'chestnut' || luck < 0 || luck >= bloom) return s;
	const face = unit([s.open[0] + 0.01, 0, s.open[2]]);
	const lean = 0.18 * Math.max(1 - s.open[1], 0);
	return { ...s, face, along: unit([face[0] * lean, 1, face[2] * lean]) };
}

/** Cards after which a picture that is running may go on. */
const LOT = 700;

function* cards(b: Builder, species: Species, { sprays }: Skeleton): Generator<void, number[]> {
	const index: number[] = [];
	const layer = layerOf(species);
	for (const [i, spray] of sprays.entries()) {
		if (i % LOT === LOT - 1) yield;
		const s = upright(species, spray, i);
		const side = cross(s.along, s.face);
		const first = b.count;
		for (const [u, v] of [
			[0, 0],
			[1, 0],
			[1, 1],
			[0, 1]
		] as const) {
			// The twig starts at the foot of the card and grows along it, a little cupped.
			const x = (u - 0.5) * s.size;
			const y = (v - 0.12) * s.size;
			const at = [0, 1, 2].map(
				(k) =>
					s.at[k]! + side[k]! * x + s.along[k]! * y - s.face[k]! * s.size * 0.12 * Math.abs(v - 0.3)
			) as V3;
			const toward = s.face[0] * s.open[0] + s.face[1] * s.open[1] + s.face[2] * s.open[2];
			const flip = toward < 0 ? -1 : 1;
			const normal = unit(
				[0, 1, 2].map(
					(k) =>
						s.open[k]! * 1.1 +
						s.face[k]! * flip * 0.24 +
						(side[k]! * (u - 0.5) + s.along[k]! * (v - 0.5)) * 0.6
				) as V3
			);
			// The foot of a spray lies deeper in the crown than its tip, so every spray has its own shade.
			const light = s.light * (v ? 1.12 : 0.62);
			b.put(at, s.at, normal, [u, v, layer], [s.phase, 0.45 + 0.55 * s.out, s.rank, light]);
		}
		index.push(first, first + 1, first + 2, first, first + 2, first + 3);
	}
	return index;
}

export const buildModel = (species: Species, skeleton: Skeleton): Model =>
	made(modelling(species, skeleton));

/** The same in pieces, for whoever grows a tree beside a running picture. */
export function* modelling(species: Species, skeleton: Skeleton): Generator<void, Model> {
	const h = HABIT[species];
	const b = new Builder();
	const bark = barkLayer(h.bark);
	const coarse: number[] = [];
	const fine: number[] = [];
	const slim = h.model.trunk < 0.1;
	for (const branch of skeleton.branches) {
		if (branch.level === 0) {
			coarse.push(...tube(b, branch, 5, 3, bark));
			fine.push(...tube(b, slim ? branch : rooted(branch), slim ? 5 : 14, 1, bark));
		} else if (branch.level === 1) {
			coarse.push(...tube(b, branch, 3, 3, bark));
			fine.push(...tube(b, branch, h.limbs > 40 ? 3 : 5, 1, bark));
		} else fine.push(...tube(b, branch, 3, 1, bark));
	}
	const first = b.count;
	yield;
	const leaves = yield* cards(b, species, skeleton);
	yield;
	const kept = Math.ceil(skeleton.sprays.length * KEEP) * 6;
	const index = new Uint16Array([...coarse, ...leaves, ...fine]);
	let top = 0;
	let radius = 0;
	for (let i = 0; i < b.position.length; i += 3) {
		top = Math.max(top, b.position[i + 1]!);
		radius = Math.max(radius, Math.hypot(b.position[i]!, b.position[i + 2]!));
	}
	yield;
	const byte = (n: number) => Math.round(Math.min(Math.max(n, 0), 1) * 255);
	return {
		species,
		half: top / 2,
		radius,
		arrays: {
			position: new Float32Array(b.position),
			hub: new Float32Array(b.hub),
			normal: new Int8Array(b.normal.map((n) => Math.round(n * 127))),
			leaf: new Float32Array(b.leaf),
			tint: new Uint8Array(b.count * 4),
			sway: new Uint8Array(b.sway.map(byte))
		},
		index,
		far: { start: 0, count: coarse.length + kept },
		near: { start: coarse.length, count: index.length - coarse.length },
		cards: { first, dice: diceOf(skeleton) }
	};
}

/** Four numbers a card keeps for life: its luck, its limb's, its shade and its light. */
function diceOf({ sprays }: Skeleton): Float32Array {
	const out = new Float32Array(sprays.length * 4);
	sprays.forEach((s, i) => out.set([luckOf(i), chance(s.phase, 5), chance(i, 3), s.light], i * 4));
	return out;
}

const linear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
/** A colour as written (sRGB) to the square root of its linear value, which is what is stored. */
export const stored = (hex: number): V3 =>
	[16, 8, 0].map((s) => Math.sqrt(linear(((hex >> s) & 255) / 255))) as V3;
const between = (a: V3, b: V3, t: number): V3 =>
	[0, 1, 2].map((k) => a[k]! + (b[k]! - a[k]!) * t) as V3;
function along(colours: V3[], t: number): V3 {
	const u = Math.min(Math.max(t, 0), 0.999) * (colours.length - 1);
	const i = Math.floor(u);
	return between(colours[i]!, colours[Math.min(i + 1, colours.length - 1)]!, u - i);
}

type Worn = { cell: number; colour: V3; leaf: number };

function wearing(species: Species, season: Season): (dice: ArrayLike<number>, at: number) => Worn {
	const h = HABIT[species];
	const { grown, young, bloom } = h.dress[season];
	const summer = h.summer.map(stored);
	const autumn = h.autumn.map(stored);
	const light = stored(h.young);
	const flower = stored(h.bloom);
	const wood = stored(h.barkColour).map((c) => c * (h.bark === 'white' ? 0.42 : 0.66)) as V3;
	const flowers = Object.values(h.dress).some((d) => d.bloom > 0);
	return (dice, at) => {
		const [luck, limb, shade, open] = [dice[at]!, dice[at + 1]!, dice[at + 2]!, dice[at + 3]!];
		if (luck >= grown + young + bloom) return { cell: CELLS.twig, colour: wood, leaf: 0 };
		if (luck >= grown + young) return { cell: CELLS.bloom, colour: flower, leaf: 0.8 };
		const small = luck >= grown;
		// Trees without blossom have a second picture of grown leaves in its place.
		const cell = small ? CELLS.young : !flowers && shade > 0.5 ? CELLS.bloom : CELLS.grown;
		if (season === 'autumn' && h.autumn.length > 2)
			return {
				cell,
				colour: along(autumn, limb * 0.56 + open * 0.44 + shade * 0.34 - 0.16),
				leaf: 1
			};
		const colour = along(summer, shade * 0.3 + limb * 0.3 + open * 0.4);
		return season === 'spring' && h.autumn.length > 2
			? { cell, colour: between(light, colour, small ? shade * 0.2 : 0.45), leaf: 1 }
			: { cell, colour, leaf: 1 };
	};
}

/** Puts a season's leaves on a model: picture and colour of every card. */
export function dress(model: Model, season: Season): void {
	const { tint, leaf } = model.arrays;
	const bark = stored(HABIT[model.species].barkColour).map((c) => Math.round(c * 255));
	const { first, dice } = model.cards;
	for (let v = 0; v < first; v++) tint.set(bark, v * 4);
	const wear = wearing(model.species, season);
	for (let c = 0; c < dice.length / 4; c++) {
		const worn = wear(dice, c * 4);
		const [col, row] = [worn.cell % 2, worn.cell >> 1];
		for (let k = 0; k < 4; k++) {
			const v = first + c * 4 + k;
			for (let i = 0; i < 3; i++) tint[v * 4 + i] = Math.round(worn.colour[i]! * 255);
			tint[v * 4 + 3] = Math.round(worn.leaf * 255);
			// Half a texel in, so a card never shows its neighbour's picture.
			leaf[v * 3] = (col + (k === 1 || k === 2 ? 0.995 : 0.005)) / 2;
			// The picture's first row is its top; a twig's foot is at the bottom.
			leaf[v * 3 + 1] = (row + (k > 1 ? 0.005 : 0.995)) / 2;
		}
	}
}

/** Square metres of leaves a model carries now, twigs and flowers not counted. */
export function leafArea(model: Model): number {
	const { tint, position } = model.arrays;
	let sum = 0;
	for (let v = model.cards.first; v < tint.length / 4; v += 4) {
		if (tint[v * 4 + 3]! < 250) continue;
		const side = Math.hypot(
			...[0, 1, 2].map((k) => position[v * 3 + k]! - position[v * 3 + 3 + k]!)
		);
		sum += side * side;
	}
	return sum;
}

/** The middle colour of a model's cards. */
export function meanOf({
	arrays: { tint },
	cards: { first }
}: {
	arrays: Pick<Model['arrays'], 'tint'>;
	cards: Pick<Model['cards'], 'first'>;
}): V3 {
	const sum: V3 = [0, 0, 0];
	const n = tint.length / 4 - first || 1;
	for (let v = first; v < tint.length / 4; v++)
		for (let k = 0; k < 3; k++) sum[k]! += tint[v * 4 + k]!;
	return sum.map((c) => (c / n / 255) * 0.8) as V3;
}
