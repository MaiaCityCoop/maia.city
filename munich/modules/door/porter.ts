// The porter at the door: looks at every request of a module and lets through only what keeps the
// rules. Finite numbers, known words, its own place, not too many, not too big. What is dropped is
// counted. It runs in the module's worker, outside of WASM, so it costs the picture nothing.
import { outside } from '../../plugs/limits';
import {
	type ClipName,
	CLIPS,
	type Kind,
	MATERIALS,
	MAY,
	MOST,
	type Op,
	OPS,
	PIECE,
	type PieceName,
	PIECES,
	SOUNDS
} from './contract';
import { boundsOf, type Bounds, corners, trianglesOf } from './measure';

/** Metres a thing may reach over the edge of its place. */
const EDGE = 0.3;
/** Metres a thing in the player's own hand may be big and away from their eye. */
const HAND = 1.3;
const HUGE = 1e6;

const NAMES = new Map<number, Op>(Object.entries(OPS).map(([name, n]) => [n, name as Op]));
/** How many numbers a request has; a list in it makes it longer. */
const LONG: Record<Op, number> = {
	...{ shape: 2, mesh: 5, thing: 3, move: 8, gone: 1, person: 5, stand: 5, act: 3, leave: 1 },
	...{ hold: 9, sound: 6, score: 2, say: 1, offer: 1, bind: 4, free: 1, look: 8, unlook: 1 },
	...{ out: 1, line: 1, gift: 1, solid: 4 }
};
const LISTS = new Set<Op>(['shape', 'mesh', 'say', 'offer', 'line']);

type Shape = { bounds: Bounds; triangles: number };
type Row = ArrayLike<number> & { subarray(a: number, b?: number): Float64Array };

const whole = (v: number, most: number) => Number.isInteger(v) && v >= 0 && v < most;
const within = (v: number, low: number, high: number) => v >= low && v <= high;
const inked = (v: number) => v === -1 || whole(v, 0x1000000);

/** Whether letters make one plain line: nothing hidden, nothing that turns the text round. */
export function plain(codes: ArrayLike<number>): boolean {
	if (codes.length > MOST.letters) return false;
	let text = '';
	for (let i = 0; i < codes.length; i++) {
		if (!whole(codes[i]!, 0x110000)) return false;
		text += String.fromCodePoint(codes[i]!);
	}
	return !outside(text, 'line').length && !/\p{M}{3}/u.test(text);
}

/** Which of its three sizes a piece needs; the others are not read. */
const USED: Partial<Record<PieceName, readonly number[]>> = {
	...{ lathe: [], tube: [4], net: [4, 5], board: [4, 6] }
};

export class Porter {
	private readonly shapes = new Map<number, Shape>();
	private readonly things = new Map<number, number>();
	private readonly people = new Set<number>();
	private triangles = 0;
	/** Triangles of all shapes, shown or not, and whether shapes may still be made. */
	private library = 0;
	private begins = false;
	private sounds = 0;
	/** Things and people that have come in this step. */
	private readonly came = { things: 0, people: 0 };
	/** The first reasons, for whoever builds the game. */
	readonly told: string[] = [];

	constructor(
		private readonly kind: Kind,
		private readonly size: readonly [wide: number, high: number, deep: number],
		private readonly around = 0,
		private readonly below = 0
	) {}

	/** What may pass of an answer, and how many requests did not. */
	pass(answer: Float64Array, first = false): { out: Float64Array; broken: number } {
		const out = new Float64Array(answer.length);
		let [at, to, broken, asked] = [0, 0, 0, 0];
		this.sounds = this.came.things = this.came.people = 0;
		this.begins = first;
		while (at < answer.length) {
			const op = NAMES.get(answer[at]!);
			const count = answer[at + 1]!;
			if (!op || !whole(count, answer.length - at - 1)) {
				broken += this.no('a request that nobody can read');
				break;
			}
			if (++asked > (first ? MOST.begin : MOST.requests)) {
				broken += this.no('too many requests in one step');
				// Whoever sends a million is not told a million times, and is out all the same.
				broken += Math.min(answer.length - at, MOST.broken);
				break;
			}
			const row = answer.subarray(at + 2, at + 2 + count);
			const wrong = this.wrong(op, row);
			if (wrong) broken += this.no(`${op}: ${wrong}`);
			else {
				out.set(answer.subarray(at, at + 2 + count), to);
				to += 2 + count;
			}
			at += 2 + count;
		}
		return { out: out.slice(0, to), broken };
	}

	private no(why: string): 1 {
		if (this.told.length < 20 && !this.told.includes(why)) this.told.push(why);
		return 1;
	}

	private wrong(op: Op, row: Float64Array): string {
		if (!MAY[this.kind].includes(op)) return `nothing for a ${this.kind}`;
		if (LISTS.has(op) ? row.length < LONG[op] : row.length !== LONG[op]) return 'its length';
		for (let i = 0; i < row.length; i++)
			if (!(Math.abs(row[i]!) <= HUGE) && !(op === 'mesh' || op === 'shape' || inked(row[i]!)))
				return 'a number that is none, or huge';
		return RULES[op].call(this as never, row);
	}

	private inside(x: number, y: number, z: number, edge = 0): boolean {
		const [wide, high, deep] = this.size;
		const far = edge + Math.min(this.around, MOST.around);
		return (
			Math.abs(x) <= wide / 2 + far &&
			Math.abs(z) <= deep / 2 + far &&
			within(y, -0.5 - edge - Math.min(this.below, MOST.below), high + edge)
		);
	}

	shape(row: Row): string {
		const [id, count] = [row[0]!, row[1]!];
		if (!whole(id, MOST.shapes) || !whole(count, MOST.pieces) || !count) return 'too many';
		let at = 2;
		const shape: Shape = { bounds: [0, 0, 0, 0, 0, 0].fill(Number.NaN) as Bounds, triangles: 0 };
		for (let i = 0; i < count; i++) {
			const p = row.subarray(at, at + PIECE);
			const long = p[PIECE - 1]!;
			if (p.length < PIECE || !whole(long, MOST.list + 1)) return 'a piece nobody can read';
			const list = row.subarray(at + PIECE, at + PIECE + long);
			if (list.length < long) return 'a piece nobody can read';
			for (const v of [...p.subarray(3), ...list])
				if (!(Math.abs(v) <= 200)) return 'a number that is none, or huge';
			if (!whole(p[0]!, PIECES.length) || !whole(p[1]!, MATERIALS.length) || !inked(p[2]!))
				return 'an unknown word';
			const used = USED[PIECES[p[0]!]!] ?? [4, 5, 6];
			if (p[3]! < 0 || used.some((k) => !(p[k]! > 0))) return 'a size that is nothing or less';
			boundsOf(p, list, shape.bounds);
			shape.triangles += trianglesOf(p, list);
			at += PIECE + long;
		}
		return at === row.length ? this.keep(id, shape) : 'its length';
	}

	mesh(row: Row): string {
		const [id, stuff, colour, points, triangles] = row as unknown as number[];
		if (!whole(id!, MOST.shapes) || !whole(stuff!, MATERIALS.length) || !inked(colour!))
			return 'an unknown word';
		if (!whole(points!, 65536) || !whole(triangles!, MOST.triangles + 1)) return 'too many';
		if (row.length !== 5 + points! * 3 + triangles! * 3) return 'its length';
		const bounds = [0, 0, 0, 0, 0, 0].fill(Number.NaN) as Bounds;
		const seen = 5 + points! * 3;
		for (let i = 5; i < seen; i++) {
			const v = row[i]!;
			const k = (i - 5) % 3;
			if (!(Math.abs(v) <= 200)) return 'a number that is none, or huge';
			if (!(bounds[k]! <= v)) bounds[k] = v;
			if (!(bounds[k + 3]! >= v)) bounds[k + 3] = v;
		}
		for (let i = seen; i < row.length; i++) if (!whole(row[i]!, points!)) return 'a corner missing';
		return this.keep(id!, { bounds, triangles: triangles! });
	}

	private keep(id: number, shape: Shape): string {
		// One table holds all of them. It goes to the card once, before anybody plays.
		if (!this.begins) return 'shapes are made at the start';
		if (this.shapes.has(id)) return 'it is made already';
		if (this.library + shape.triangles > MOST.library) return 'too many triangles';
		this.library += shape.triangles;
		this.shapes.set(id, shape);
		return '';
	}

	thing(row: Row): string {
		const [id, shape, colour] = row as unknown as number[];
		const made = this.shapes.get(shape!);
		if (!whole(id!, HUGE) || !made || !inked(colour!)) return 'an unknown word';
		if (this.things.has(id!)) return 'it is there already';
		if (this.things.size >= MOST.things) return 'too many';
		if (!this.begins && ++this.came.things > MOST.newThings) return 'too many at once';
		if (this.triangles + made.triangles > MOST.triangles) return 'too many triangles';
		this.triangles += made.triangles;
		this.things.set(id!, shape!);
		return '';
	}

	move(row: Row): string {
		const shape = this.shapes.get(this.things.get(row[0]!)!);
		if (!shape) return 'no such thing';
		if (!within(row[7]!, 0.01, 50)) return 'its size';
		for (const [x, y, z] of corners(shape.bounds, row))
			if (!this.inside(x, y, z, EDGE)) return 'outside its place';
		return '';
	}

	gone(row: Row): string {
		const shape = this.things.get(row[0]!);
		if (shape === undefined) return 'no such thing';
		this.triangles -= this.shapes.get(shape)!.triangles;
		this.things.delete(row[0]!);
		return '';
	}

	hold(row: Row): string {
		const [id, who, hand, x, y, z] = row as unknown as number[];
		const shape = this.shapes.get(this.things.get(id!)!);
		if (!shape) return 'no such thing';
		if (who !== -1 && !this.people.has(who!)) return 'no such person';
		if (!whole(hand!, 2) || Math.hypot(x!, y!, z!) > HAND) return 'too far from the hand';
		const [a, b, c, d, e, f] = shape.bounds;
		return Math.hypot(d - a, e - b, f - c) > HAND ? 'too big for a hand' : '';
	}

	person(row: Row): string {
		const [id, looks, ...inks] = row as unknown as number[];
		if (!whole(id!, HUGE) || !Number.isInteger(looks) || !Array.from(inks).every(inked))
			return 'an unknown word';
		if (this.people.has(id!)) return 'they are there already';
		if (this.people.size >= MOST.people) return 'too many';
		if (!this.begins && ++this.came.people > MOST.newPeople) return 'too many at once';
		this.people.add(id!);
		return '';
	}

	leave(row: Row): string {
		return this.people.delete(row[0]!) ? '' : 'no such person';
	}
	stand(row: Row): string {
		if (!this.people.has(row[0]!)) return 'no such person';
		return this.inside(row[1]!, row[2]!, row[3]!) ? '' : 'outside its place';
	}
	act(row: Row): string {
		if (!this.people.has(row[0]!)) return 'no such person';
		return whole(row[1]!, CLIPS.length) && within(row[2]!, 0.1, 4) ? '' : 'an unknown word';
	}
	sound(row: Row): string {
		if (++this.sounds > MOST.sounds) return 'too many';
		if (!whole(row[0]!, SOUNDS.length)) return 'an unknown word';
		if (!within(row[4]!, 0, 1) || !within(row[5]!, 0.25, 4)) return 'too loud or too high';
		return this.inside(row[1]!, row[2]!, row[3]!) ? '' : 'outside its place';
	}
	score(row: Row): string {
		return whole(row[0]!, 1000) && whole(row[1]!, 1000) ? '' : 'no score';
	}
	say(row: Row): string {
		if (!within(row[0]!, 0, 30)) return 'too long';
		return plain(row.subarray(1)) ? '' : 'no plain line of text';
	}
	offer(row: Row): string {
		return whole(row[0]!, HUGE) && plain(row.subarray(1)) ? '' : 'no plain line of text';
	}
	line(row: Row): string {
		return whole(row[0]!, MOST.rows) && plain(row.subarray(1)) ? '' : 'no plain line of text';
	}
	bind(row: Row): string {
		return this.inside(row[1]!, 0, row[2]!) ? '' : 'outside its place';
	}
	free(): string {
		return '';
	}
	look(row: Row): string {
		if (!within(row[7]!, 15, 90)) return 'no such lens';
		return this.inside(row[1]!, row[2]!, row[3]!) ? '' : 'outside its place';
	}
	unlook(): string {
		return '';
	}
	out(): string {
		return '';
	}
	gift(): string {
		return '';
	}
	solid(row: Row): string {
		const [who, id, r, tall] = row as unknown as number[];
		if (!whole(who!, 2) || !(who ? this.people : this.things).has(id!)) return 'no such thing';
		return within(r!, 0, 3) && within(tall!, 0, 9) ? '' : 'its size';
	}
}
const RULES = Porter.prototype as unknown as Record<Op, (this: Porter, row: Row) => string>;
export const clipOf = (n: number): ClipName => CLIPS[n]!;
