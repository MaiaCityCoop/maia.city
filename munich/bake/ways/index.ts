// Finds a way into every closed yard and stores it with the houses. A yard gets one way: from the
// street if a wing is thin enough, else through the back of the yard before it, as the second and
// third yards of Haidhausen have them. The same map always gives the same ways.
//
//   bun munich/bake/ways/run.ts       adds them to the houses that are baked already
import { type Box, type Pt, WORLD } from '../../city/geo';
import type { Arrays } from '../../city/pack';
import { backDoorsOf } from '../../engine/yards/life/doors';
import {
	mouthsOf,
	onWay,
	packWays,
	type Stored,
	type WayKind,
	waysIn,
	type Yard
} from '../../engine/yards/plan';
import { Picture, STREET } from './picture';
import { type Guess, Seeker, type Sound, YARD } from './seek';
import { settled } from './sheds';
import { Bins, type Files, Town } from './town';

/** How many guesses between two places are looked at, and how many sound ones are kept. */
const [LOOKED, KEPT] = [90, 5];
/** What a second yard costs over a first, in metres of passage. */
const BEHIND = 5;

export type Found = {
	ways: Stored[];
	yards: Yard[];
	shut: { at: Pt; area: number; why: string }[];
};

export function findWays(files: Files, box: Box = WORLD, town = new Town(files)): Found {
	const picture = new Picture(box);
	for (const { rings, open } of town.bodies) picture.house(open ?? rings);
	picture.flood();
	const { places } = picture;
	const counts = new Uint8Array(65536);
	for (const { id, whole } of places) if (whole >= YARD) counts[id] = 1;
	const seeker = new Seeker(town, picture, counts);
	const pairs = pairsOf(seeker, town);
	const chosen = grow(pairs, seeker);
	const yards: Yard[] = [];
	const { height } = town;
	const ways = chosen.map(({ sound, parent, yard, depth }, way) => {
		const { area } = places[yard - STREET]!;
		yards.push({
			id: yard,
			...middleOf(picture, yard, places[yard - STREET]!.at),
			area,
			way,
			depth
		});
		const made = stored(sound, parent, yard, depth);
		return { ...made, low: height(...made.from), far: height(...made.to) };
	});
	const open = new Set(yards.map((y) => y.id));
	const shut = places.filter(({ id, whole }) => id !== STREET && whole >= YARD && !open.has(id));
	return { ways, yards, shut: shut.map((y) => ({ ...y, why: whyShut(y.id, pairs, seeker) })) };
}

/** What kept every guess at a yard from being built. */
function whyShut(id: number, pairs: Pair[], seeker: Seeker): string {
	seeker.why.clear();
	const own = pairs.filter(({ a, b }) => a === id || b === id);
	let guesses = 0;
	for (const pair of own) {
		guesses += pair.guesses.length;
		const n = pair.sound?.length ?? 0;
		pair.sound = undefined;
		const kept = soundOf(pair, seeker).length;
		if (n || kept) seeker.why.set(`sound to ${pair.a === id ? pair.b : pair.a}`, kept);
	}
	return `${guesses} guesses, ${[...seeker.why].map(([k, n]) => `${k} ${n}`).join(', ')}`;
}

type Pair = { a: number; b: number; guesses: Guess[]; sound?: Sound[] };

/** Every two open places with a wall between them that a way could lead through. */
function pairsOf(seeker: Seeker, town: Town): Pair[] {
	const pairs = new Map<number, Pair>();
	for (const body of town.bodies)
		for (const guess of seeker.from(body)) {
			const [a, b] = [Math.min(guess.near, guess.far), Math.max(guess.near, guess.far)];
			const pair = pairs.get(a * 65536 + b);
			if (pair) pair.guesses.push(guess);
			else pairs.set(a * 65536 + b, { a, b, guesses: [guess] });
		}
	const order = (g: Guess) => g.cost;
	for (const { guesses } of pairs.values())
		guesses.sort((p, q) => order(p) - order(q) || p.at[0] - q.at[0] || p.at[1] - q.at[1]);
	return [...pairs.values()].sort((p, q) => p.a - q.a || p.b - q.b);
}

/** The first sound ones among the cheapest, a few metres apart from each other. */
function soundOf(pair: Pair, seeker: Seeker): Sound[] {
	if (pair.sound) return pair.sound;
	const out: Sound[] = [];
	for (const [n, guess] of pair.guesses.entries()) {
		if (out.length >= KEPT || (n > LOOKED && out.length) || n > LOOKED * 12) break;
		if (out.some((s) => Math.hypot(s.at[0] - guess.at[0], s.at[1] - guess.at[1]) < 2)) continue;
		const sound = seeker.hold(guess);
		if (sound) out.push(sound);
	}
	return (pair.sound = out.sort((p, q) => p.cost - q.cost));
}

type Chosen = { sound: Sound; parent: number; yard: number; depth: number };

/** From the street inwards: always the cheapest way into a yard that is still shut. */
function grow(pairs: Pair[], seeker: Seeker): Chosen[] {
	const by = new Map<number, Pair[]>();
	for (const pair of pairs)
		for (const id of [pair.a, pair.b]) {
			const list = by.get(id);
			if (list) list.push(pair);
			else by.set(id, [pair]);
		}
	const depth = new Map([[STREET, 0]]);
	const dug = new Bins<Sound>();
	const chosen: Chosen[] = [];
	const heap = new Heap();
	const offer = (id: number) => {
		for (const pair of by.get(id) ?? []) {
			const yard = pair.a === id ? pair.b : pair.a;
			if (depth.has(yard)) continue;
			for (const sound of soundOf(pair, seeker))
				heap.push({ sound, parent: id, yard, cost: sound.cost + depth.get(id)! * BEHIND });
		}
	};
	offer(STREET);
	for (let next = heap.pop(); next; next = heap.pop()) {
		const { sound, parent, yard } = next;
		if (depth.has(yard) || crowded(dug, sound)) continue;
		const own = depth.get(parent)! + 1;
		depth.set(yard, own);
		const { from, to } = sound;
		const [xs, zs] = [0, 1].map((k) => [from[k]!, to[k]!]) as [number[], number[]];
		dug.put(sound, Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs));
		chosen.push({ sound, parent, yard, depth: own });
		offer(yard);
	}
	return chosen;
}

type Offer = { sound: Sound; parent: number; yard: number; cost: number };
class Heap {
	private readonly list: Offer[] = [];
	push(offer: Offer): void {
		const { list } = this;
		let i = list.push(offer) - 1;
		for (let up = (i - 1) >> 1; i && list[up]!.cost > offer.cost; up = (i - 1) >> 1) {
			list[i] = list[up]!;
			list[(i = up)] = offer;
		}
	}
	pop(): Offer | undefined {
		const { list } = this;
		const [top, last] = [list[0], list.pop()];
		if (!top || !last || !list.length) return top;
		list[0] = last;
		for (let i = 0; ; ) {
			let least = i;
			for (const k of [2 * i + 1, 2 * i + 2])
				if (k < list.length && list[k]!.cost < list[least]!.cost) least = k;
			if (least === i) return top;
			[list[i], list[least]] = [list[least]!, list[i]!];
			i = least;
		}
	}
}

/** Whether another way already runs here, or so near that no wall would stand between them. */
function crowded(dug: Bins<Sound>, { from, to, wide, dir }: Sound): boolean {
	const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
	for (const other of dug.near((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, long / 2 + 8)) {
		const room = (wide + other.wide) / 2 + 0.5;
		const far = Math.hypot(other.to[0] - other.from[0], other.to[1] - other.from[1]);
		for (let t = 0; t <= long; t += 0.5) {
			const [along, across] = onWay(other, from[0] + dir[0] * t, from[1] + dir[1] * t);
			if (along > -2 && along < far + 2 && Math.abs(across) < room) return true;
		}
	}
	return false;
}

/** The kind of gateway a house of this make would have. */
function kindOf({ body, houses, high, wide, at }: Sound, depth: number): WayKind {
	const dice = Math.abs(Math.sin(at[0] * 4.1 + at[1] * 7.7) * 9301.7) % 1;
	const { style, modern } = body.h;
	if (houses.some(({ h }) => h.style === 'shed')) return dice < 0.7 ? 'grille' : 'drive';
	const old = (style === 'rich' || style === 'plain') && !modern;
	if (old && high > 3.05) return dice < 0.66 ? 'vault' : dice < 0.9 ? 'flat' : 'grille';
	if (old) return dice < 0.75 ? 'flat' : 'grille';
	if (wide > 3.2 && depth === 1 && dice < 0.4) return 'drive';
	return dice < 0.6 ? 'steel' : dice < 0.82 ? 'flat' : 'grille';
}

function stored(sound: Sound, parent: number, yard: number, depth: number) {
	const { from, to, wide, high, outer, inner, houses, near } = sound;
	const turned = near !== parent;
	return {
		...(turned ? { from: to, to: from } : { from, to }),
		...(turned ? { outer: inner.mouth, inner: outer } : { outer, inner: inner.mouth }),
		...{ wide, high, parent, yard, depth },
		houses: houses.map(({ h }) => h.i),
		kind: kindOf(sound, depth)
	};
}

/** The place in a yard that is farthest from every wall. */
function middleOf(picture: Picture, id: number, start: Pt): { at: Pt; room: number } {
	const spread = picture.insideOf(id, start);
	let best = { at: start, room: 0 };
	const step = Math.max(1, Math.floor(spread.length / 400));
	for (let i = 0; i < spread.length; i += step) {
		const room = picture.roomAt(...spread[i]!, best.room);
		if (room > best.room) best = { at: spread[i]!, room };
	}
	return best;
}

/** The same houses with their ways, without the trees that would stand before a gate, and with every
 * shed at its wall. */
export function withWays(files: Files): { arrays: Arrays; found: Found } {
	const town = new Town(files);
	const found = findWays(files, WORLD, town);
	const arrays = { ...files.buildings, ...packWays(found.ways, found.yards) };
	return { arrays: cleared(arrays, found.ways, town), found };
}

/** Metres kept free before both mouths. */
const BEFORE = 3.5;
function cleared(arrays: Arrays, ways: readonly Stored[], town: Town): Arrays {
	const bins = new Bins<{ from: Pt; dir: Pt; long: number; wide: number }>();
	for (const { from, to, wide } of ways) {
		const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
		const dir: Pt = [(to[0] - from[0]) / long, (to[1] - from[1]) / long];
		for (const at of [from, to]) bins.put({ from, dir, long, wide }, ...at);
	}
	const blocked = (x: number, z: number, r: number) =>
		bins.near(x, z, BEFORE + r + 2).some((w) => {
			const [t, s] = onWay(w, x, z);
			return t > -BEFORE - r && t < w.long + BEFORE + r && Math.abs(s) < w.wide / 2 + r;
		});
	const list = arrays.yardTrees as Int32Array;
	const kept: number[] = [];
	for (let at = 0; at < list.length; at += 2)
		if (!blocked(list[at]! / 100, list[at + 1]! / 100, 0.6)) kept.push(list[at]!, list[at + 1]!);
	const yardTrees = new Int32Array(kept);
	// The place before every back door, where a shed would shut people in.
	const mouths = mouthsOf(waysIn(arrays));
	const doors = town.bodies.flatMap(({ h }) =>
		[...backDoorsOf(h, mouths)].map(
			({ at, out }): Pt => [at[0] + out[0] * 0.7, at[1] + out[1] * 0.7]
		)
	);
	const sheds = settled(arrays.sheds as Int32Array, yardTrees, town, doors, blocked);
	return { ...arrays, yardTrees, sheds };
}
