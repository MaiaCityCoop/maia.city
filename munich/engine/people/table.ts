// The table with one row per person that every shader reads, and the same sum in TypeScript for
// whoever decides which bodies are near enough to be drawn as bodies.
import type { DataTexture } from 'three';
import type { HeightAt } from '../../city/height';
import { packed, PLAIN } from './build';
import type { Person } from './crowd';
import { SCENES } from './crowd';
import { table } from './library';
import type { Ways } from './loops';
import { clip, CLIPS } from './motion/clips';
import { strideFor } from './motion/gait';
import { PEOPLE_ROW, PER_PERSON, WAYS_WIDTH } from './people-glsl';
import { chance } from './random';
import type { Look } from './wardrobe';

export type Place = { x: number; y: number; z: number; heading: number };

/** People who are never far from each other: those of one loop, or of one corner of a square. */
export type Block = {
	from: number;
	to: number;
	minX: number;
	minZ: number;
	maxX: number;
	maxZ: number;
};

const CELL = 48;
/** The order the table is kept in, so that a block is a run of rows. */
export function inBlocks(people: Person[]): Person[] {
	const cell = (p: Person) => Math.floor(p.x / CELL) * 1000 + Math.floor(p.z / CELL);
	const still = people.filter((p) => !p.loop).sort((a, b) => cell(a) - cell(b));
	return [...people.filter((p) => p.loop), ...still];
}

function blocksOf(list: readonly Person[]): Block[] {
	const blocks: Block[] = [];
	let from = 0;
	const same = (a: Person, b: Person) =>
		a.loop
			? a.loop === b.loop
			: !b.loop &&
				Math.floor(a.x / CELL) === Math.floor(b.x / CELL) &&
				Math.floor(a.z / CELL) === Math.floor(b.z / CELL);
	for (let i = 1; i <= list.length; i++) {
		if (i < list.length && same(list[from]!, list[i]!)) continue;
		const first = list[from]!;
		const spot = { minX: first.x, minZ: first.z, maxX: first.x, maxZ: first.z };
		const { minX, minZ, maxX, maxZ } = first.loop ?? spot;
		const wide = first.loop ? 1 : CELL;
		blocks.push({
			from,
			to: i,
			minX: minX - wide,
			minZ: minZ - wide,
			maxX: maxX + wide,
			maxZ: maxZ + wide
		});
		from = i;
	}
	return blocks;
}

const width = PEOPLE_ROW * PER_PERSON;

export class People {
	readonly rows: Float32Array;
	readonly texture: DataTexture;
	readonly ways: DataTexture;
	private at: Float32Array;
	readonly blocks: Block[];
	/** The scene each person belongs to, as a number. */
	readonly scene: Uint8Array;

	constructor(
		readonly list: Person[],
		ways: Ways,
		private height: HeightAt
	) {
		const high = Math.max(Math.ceil(list.length / PEOPLE_ROW), 1);
		this.rows = new Float32Array(width * high * 4);
		this.texture = table(this.rows, width, high);
		const lines = Math.max(Math.ceil(ways.at.length / 4 / WAYS_WIDTH), 1);
		this.at = new Float32Array(WAYS_WIDTH * lines * 4);
		this.at.set(ways.at);
		this.ways = table(this.at, WAYS_WIDTH, lines);
		list.forEach((p, i) => this.settle(p, i));
		this.scene = Uint8Array.from(list, (p) => SCENES.indexOf(p.place));
		this.blocks = blocksOf(list);
	}

	private row(i: number, n: number): number {
		return (Math.floor(i / PEOPLE_ROW) * width + (i % PEOPLE_ROW) * PER_PERSON + n) * 4;
	}

	/** What never changes: the way or the spot, the pace, the movement and the rank. */
	private settle(p: Person, i: number): void {
		const { loop } = p;
		if (loop) this.rows.set([loop.start, loop.count, loop.step, p.start], this.row(i, 0));
		else this.rows.set([p.x, this.height(p.x, p.z) + p.y, p.z, p.heading], this.row(i, 0));
		const walk = p.kind === 'dog' ? clip('dogWalk') : strideFor(loop?.pace ?? 0);
		const move = p.kind === 'wheelchair' ? clip('sit') : loop ? walk : clip(p.doing);
		this.rows.set([loop?.pace ?? 0, p.side, move, 0], this.row(i, 1));
		this.rows.set([1, p.rank, SCENES.indexOf(p.place), 9], this.row(i, 2));
	}

	/** Clothes, height and what is carried; the season changes them. */
	dress(i: number, look: Look, picture: number, wet: number): void {
		const at = this.row(i, 1);
		this.rows[at + 3] = look.right + 1 + (look.left + 1) * 16;
		this.rows[this.row(i, 2)] = look.scale;
		this.rows[this.row(i, 2) + 3] = look.umbrella;
		this.rows.set(look.colours, this.row(i, 3));
		this.rows.set(
			[
				chance(this.list[i]!.seed, 30),
				packed(look.girth, look.build ?? PLAIN),
				look.head,
				picture + wet * 64
			],
			this.row(i, 5)
		);
	}

	rank = (i: number) => this.rows[this.row(i, 2) + 1]!;
	umbrellaAt = (i: number) => this.rows[this.row(i, 2) + 3]!;
	/** Metres somebody moves per round of their walk. */
	stride(i: number): number {
		return CLIPS[this.rows[this.row(i, 1) + 2]!]!.round * this.rows[this.row(i, 2)]!;
	}

	/** Where a person is at a second. Must stay the same sum as `personAt` in people-glsl.ts. */
	whereIs(i: number, time: number, out: Place): Place {
		const { rows, at } = this;
		const a = this.row(i, 0);
		const pace = rows[a + 4]!;
		if (pace <= 0) {
			out.x = rows[a]!;
			out.y = rows[a + 1]!;
			out.z = rows[a + 2]!;
			out.heading = rows[a + 3]!;
			return out;
		}
		const start = rows[a]!;
		const count = rows[a + 1]!;
		const step = rows[a + 2]!;
		const long = count * step;
		const gone = rows[a + 3]! + pace * time;
		const s = (gone - Math.floor(gone / long) * long) / step;
		const whole = Math.min(Math.floor(s), count - 1);
		const f = s - whole;
		const p = (start + whole) * 4;
		const q = (start + ((whole + 1) % count)) * 4;
		const swing = at[q + 3]! - at[p + 3]! + Math.PI * 3;
		const turn = swing - Math.floor(swing / (Math.PI * 2)) * Math.PI * 2 - Math.PI;
		const side = rows[a + 5]!;
		out.heading = at[p + 3]! + turn * f;
		out.x = at[p]! + (at[q]! - at[p]!) * f + Math.cos(out.heading) * side;
		out.y = at[p + 1]! + (at[q + 1]! - at[p + 1]!) * f;
		out.z = at[p + 2]! + (at[q + 2]! - at[p + 2]!) * f + Math.sin(out.heading) * side;
		return out;
	}

	dispose(): void {
		this.texture.dispose();
		this.ways.dispose();
	}
}
