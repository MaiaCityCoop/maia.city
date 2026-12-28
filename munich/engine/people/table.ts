// The table with one row per person that every shader reads, and the same sum in TypeScript for
// whoever decides which bodies are near enough to be drawn as bodies.
import type { DataTexture } from 'three';
import type { HeightAt } from '../../city/height';
import { packed, PLAIN } from './build';
import type { Person } from './crowd';
import { SCENES } from './crowd';
import { table } from './library';
import type { Ways } from './loops';
import { clip, CLIPS, idleOf } from './motion/clips';
import { strideFor } from './motion/gait';
import { PEOPLE_ROW, PER_PERSON, WAYS_WIDTH } from './people-glsl';
import { once } from '../render/once';
import { Trail } from './trail';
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

/** Added to the numbers of the far pictures: this person wears gloves. */
export const GLOVES = 4096;
/** Likewise: a dress, so that its sleeves have its pattern, and a woman's cut. */
export const DRESSED = 8192;
export const WOMANS = 16384;
/** Sleeves of a down jacket are sewn in tubes like the rest of it. */
export const PUFFED = 32768;
/** Times 1 to 4: thin, gone or clipped hair, which the skin of the head shows. */
export const THINNED = 65536;
/** Sleeves are pieces of their own and learn from here which cloth the trunk is of. */
const wovenOf = ({ worn, over, pieces }: Look): number => {
	if (worn === 'knit' || worn === 'hood') return 4;
	return over === 'lapel' || (over === '' && pieces[0] === 'coat') ? 1 : 0;
};
/** Times 1 for wool with lapels, 4 for knitted: what the sleeves are made of (look/cloth.glsl.ts). */
export const WOVEN = 524288;
const width = PEOPLE_ROW * PER_PERSON;
/** The two samples somebody is between. */
const [HERE, NEXT] = [new Float64Array(4), new Float64Array(4)];

export class People {
	readonly rows: Float32Array;
	readonly texture: DataTexture;
	readonly ways: DataTexture;
	private at: Float32Array;
	/** The same in half the memory, once the ways rest, and the block of it each person walks in. */
	private light?: { trail: Trail; block: Int32Array };
	readonly blocks: Block[];
	/** The scene each person belongs to, as a number. */
	readonly scene: Uint8Array;
	/** The table as `send` left it, and whether the card still waits for all of it. */
	private version = -1;
	private whole = true;
	private touched = false;

	constructor(
		readonly list: Person[],
		ways: Ways,
		private height: HeightAt
	) {
		const high = Math.max(Math.ceil(list.length / PEOPLE_ROW), 1);
		this.rows = new Float32Array(width * high * 4);
		this.texture = table(this.rows, width, high);
		this.texture.onUpdate = () => (this.whole = false);
		const lines = Math.max(Math.ceil(ways.at.length / 4 / WAYS_WIDTH), 1);
		this.at = new Float32Array(WAYS_WIDTH * lines * 4);
		this.at.set(ways.at);
		this.ways = table(this.at, WAYS_WIDTH, lines);
		list.forEach((p, i) => this.settle(p, i));
		this.scene = Uint8Array.from(list, (p) => SCENES.indexOf(p.place));
		this.blocks = blocksOf(list);
	}

	/** On a phone the ways themselves are the card's from now on, and lie here in half the room. */
	*rest(): Generator<void, void> {
		if (this.light) return;
		const loops = [...new Set(this.list.flatMap(({ loop }) => loop ?? []))];
		const trail = yield* Trail.of(this.at, loops);
		const block = Int32Array.from(this.list, ({ loop }) => (loop ? trail.blockOf(loop.start) : 0));
		this.light = { trail, block };
		once(this.ways);
		this.at = new Float32Array(0);
	}

	/** Bytes in which the ways lie here. */
	get trail(): number {
		return this.light?.trail.bytes ?? this.at.byteLength;
	}

	/** Where the nth four numbers of somebody begin. */
	row(i: number, n: number): number {
		return (Math.floor(i / PEOPLE_ROW) * width + (i % PEOPLE_ROW) * PER_PERSON + n) * 4;
	}

	/** What never changes: the way or the spot, the pace, the movement and the rank. */
	private settle(p: Person, i: number): void {
		const { loop } = p;
		if (loop) this.rows.set([loop.start, loop.count, loop.step, p.start], this.row(i, 0));
		else this.rows.set([p.x, this.height(p.x, p.z) + p.y, p.z, p.heading], this.row(i, 0));
		const walk = p.kind === 'dog' ? clip('dogWalk') : strideFor(loop?.pace ?? 0);
		const move = p.kind === 'wheelchair' ? clip('sit') : loop ? walk : idleOf(p.doing, p.seed);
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
				picture +
					wet * 64 +
					(look.gloves ? GLOVES : 0) +
					(look.pieces.some((n) => n === 'dress' || n === 'midi') ? DRESSED : 0) +
					(look.woman ? WOMANS : 0) +
					(look.pieces.includes('puffer') ? PUFFED : 0) +
					(look.thin ?? 0) * THINNED +
					wovenOf(look) * WOVEN
			],
			this.row(i, 5)
		);
	}

	/** Puts somebody who stays elsewhere; `around` has to be told when all have their place. */
	seat(i: number, x: number, z: number, heading: number, rank: number): void {
		this.rows.set([x, this.height(x, z), z, heading], this.row(i, 0));
		this.rows[this.row(i, 2) + 1] = rank;
	}
	/** Finds out anew where the block of these people lies. */
	around(from: number, many: number): void {
		const block = this.blocks.find((b) => b.from <= from && from < b.to);
		if (!block) return;
		const spot = { minX: Infinity, minZ: Infinity, maxX: -Infinity, maxZ: -Infinity };
		for (let i = from; i < from + many; i++) {
			if (this.rank(i) >= 1) continue;
			const [x, , z] = this.rows.subarray(this.row(i, 0)) as unknown as [number, number, number];
			spot.minX = Math.min(spot.minX, x - 1);
			spot.maxX = Math.max(spot.maxX, x + 1);
			spot.minZ = Math.min(spot.minZ, z - 1);
			spot.maxZ = Math.max(spot.maxZ, z + 1);
		}
		Object.assign(block, spot);
		this.texture.needsUpdate = true;
	}

	/** Metres to the right of their lane somebody walks, and whether they walk at all. */
	side = (i: number) => this.rows[this.row(i, 1) + 1]!;
	walks = (i: number) => this.rows[this.row(i, 1)]! > 0;
	/** Lets somebody walk elsewhere beside their lane; see plan/courtesy.ts. */
	shift(i: number, side: number): void {
		this.rows[this.row(i, 1) + 1] = side;
		this.touch(i);
	}
	/** Lets somebody walk at another pace and `back` metres behind their plan, as far come to a stand
	 * as `still` says, which stays below 1; see plan/behind.ts. */
	pace(i: number, v: number, back: number, still: number): void {
		const at = this.row(i, 0);
		this.rows[at + 3] = this.list[i]!.start - back;
		this.rows[at + 4] = v;
		this.rows[at + 6] = Math.floor(this.rows[at + 6]!) + Math.min(still, 1) * 0.999;
		this.touch(i);
	}
	private touch(i: number): void {
		this.texture.addUpdateRange(this.row(i, 0), 8);
		this.touched = true;
	}
	/** Sends the card what was changed about single people; all of it if somebody else changed more. */
	send(): void {
		const { texture } = this;
		if (!this.touched) return;
		if (texture.version !== this.version || texture.updateRanges.length > 400) this.whole = true;
		if (this.whole) texture.clearUpdateRanges();
		texture.needsUpdate = true;
		this.version = texture.version;
		this.touched = false;
	}
	/** Metres somebody has gone at a second, and how fast they walk. */
	gone = (i: number, time: number) => {
		const at = this.row(i, 0);
		return this.rows[at + 3]! + this.rows[at + 4]! * time;
	};
	speed = (i: number) => this.rows[this.row(i, 1)]!;
	rank = (i: number) => this.rows[this.row(i, 2) + 1]!;
	umbrellaAt = (i: number) => this.rows[this.row(i, 2) + 3]!;
	/** Metres somebody moves per round of their walk. */
	stride(i: number): number {
		const move = Math.floor(this.rows[this.row(i, 1) + 2]!);
		return CLIPS[move]!.round * this.rows[this.row(i, 2)]!;
	}

	/** The x, y, z and heading of one sample of the way of a person. */
	private sample(i: number, start: number, k: number, out: Float64Array): void {
		const { at, light } = this;
		const n = (start + k) * 4;
		if (light) light.trail.read(light.block[i]!, start, k, out);
		else for (let c = 0; c < 4; c++) out[c] = at[n + c]!;
	}

	/** Where a person is at a second. Must stay the same sum as `personAt` in people-glsl.ts. */
	whereIs(i: number, time: number, out: Place): Place {
		const { rows } = this;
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
		this.sample(i, start, whole, HERE);
		this.sample(i, start, (whole + 1) % count, NEXT);
		const swing = NEXT[3]! - HERE[3]! + Math.PI * 3;
		const turn = swing - Math.floor(swing / (Math.PI * 2)) * Math.PI * 2 - Math.PI;
		const side = rows[a + 5]!;
		out.heading = HERE[3]! + turn * f;
		out.x = HERE[0]! + (NEXT[0]! - HERE[0]!) * f + Math.cos(out.heading) * side;
		out.y = HERE[1]! + (NEXT[1]! - HERE[1]!) * f;
		out.z = HERE[2]! + (NEXT[2]! - HERE[2]!) * f + Math.sin(out.heading) * side;
		return out;
	}

	dispose(): void {
		this.texture.dispose();
		this.ways.dispose();
	}
}
