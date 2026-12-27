// Trials for whoever moves: somebody who hammers on the keys, and a judge who knows only the map.
// The gate uses both, and so can whoever adds a way of moving.
import { type Outline, within } from '../../../city/outlines';
import { wallsOf } from '../solids';
import { newWish, type Wish } from '../wish';

/** Repeatable dice, so a failure can be looked at again. */
export function dice(seed: number): () => number {
	let s = seed;
	return () => {
		s = (s * 1664525 + 1013904223) >>> 0;
		return s / 4294967296;
	};
}

/** Somebody who hammers on the keys: every half second something else. */
export function wild(roll: () => number, i: number, wish: Wish): Wish {
	if (i % 15 === 0) {
		const key = () => Math.round(roll() * 2 - 1);
		Object.assign(wish, { ahead: roll() < 0.7 ? 1 : key(), side: key(), up: key(), spin: key() });
		wish.fast = roll() < 0.5 ? 1 : 0;
		wish.hold = roll() < 0.08;
	}
	wish.turn = (roll() - 0.5) * 0.25;
	wish.tilt = (roll() - 0.5) * 0.1;
	return wish;
}

type P = readonly [number, number];
const side = (p: P, q: P, r: P) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
const crosses = (a: P, b: P, c: P, d: P) =>
	side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;

export type At = { x: number; y: number; z: number };
const TILE = 64;

/** Asked of the map itself, not of the code under trial: is one inside a house, or through one? */
export class Judge {
	private readonly kept = new Map<number, number[]>();
	private readonly tiles = new Map<string, Outline[]>();

	/** West, north, east and south of every house, measured once and not again for every tile. */
	private readonly boxes: readonly (readonly [number, number, number, number])[];

	constructor(private readonly list: readonly Outline[]) {
		this.boxes = list.map(({ ring }) => {
			const box: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity];
			for (const [x, z] of ring) {
				box[0] = Math.min(box[0], x);
				box[1] = Math.min(box[1], z);
				box[2] = Math.max(box[2], x);
				box[3] = Math.max(box[3], z);
			}
			return box;
		});
	}

	/** The houses that reach into a tile. */
	private around(x: number, z: number): Outline[] {
		const [i, j] = [Math.floor(x / TILE), Math.floor(z / TILE)];
		let found = this.tiles.get(`${i},${j}`);
		if (!found) {
			const [x0, z0] = [i * TILE - 2, j * TILE - 2];
			found = this.list.filter((_, k) => {
				const [west, north, east, south] = this.boxes[k]!;
				const wide = east > x0 && west < x0 + TILE + 4;
				return wide && south > z0 && north < z0 + TILE + 4;
			});
			this.tiles.set(`${i},${j}`, found);
		}
		return found;
	}

	through(from: At, to: At): string | null {
		for (const o of this.around(to.x, to.z)) {
			const [low, high] = [o.bottom > 0 ? o.base + o.bottom : -999, o.base + o.top];
			if (to.y <= low || to.y >= high) continue;
			if (within(o.ring, to.x, to.z)) return `inside house ${o.i}`;
			if (from.y <= low || from.y >= high) continue;
			let edges = this.kept.get(o.i);
			if (!edges) {
				// A house with a gateway names its walls: its ring also runs where the way was cut through.
				edges = o.walls ?? wallsOf(o.ring);
				this.kept.set(o.i, edges);
			}
			for (let k = 0; k < edges.length; k += 4) {
				const a: P = [edges[k]!, edges[k + 1]!];
				const b: P = [edges[k + 2]!, edges[k + 3]!];
				if (crosses([from.x, from.z], [to.x, to.z], a, b)) return `through a wall of ${o.i}`;
			}
		}
		return null;
	}
}

type Trial<B> = {
	begin: (x: number, z: number, roll: () => number) => B;
	go: (body: B, wish: Wish, i: number) => void;
	/** What else must not be. */
	bad: (body: B) => string | false;
	/** Metres over the body's place where the judge looks. */
	up: number;
};

/** Many wild inputs from a few places: what went wrong, and how many metres were moved. */
export function trial<B extends At>(
	judge: Judge,
	starts: readonly (readonly [number, number])[],
	inputs: number,
	{ begin, go, bad, up }: Trial<B>
) {
	const wrong: string[] = [];
	let way = 0;
	for (const [k, [x, z]] of starts.entries()) {
		const roll = dice(k + 1);
		const body = begin(x, z, roll);
		const wish = newWish();
		let from = { x: body.x, y: body.y + up, z: body.z };
		for (let i = 0; i < inputs / starts.length; i++) {
			go(body, wild(roll, i, wish), i);
			const to = { x: body.x, y: body.y + up, z: body.z };
			way += Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
			const why = judge.through(from, to) ?? bad(body);
			if (why) wrong.push(`start ${k}, input ${i}: ${why}`);
			from = to;
		}
	}
	return { wrong, way };
}
