// The houses as walls: those around whoever moves, tile by tile. Each tile answers as the whole map
// would for its own houses (gates/stream-solid.test.ts), and a place whose tiles have not come yet
// lets nobody in, so nobody ever walks through a wall that is only late.
import { awayFrom, type TileId } from '../../../city/tile';
import type { Block } from '../../body';
import { newTouch, Solids, type Touch, wallsOf } from '../../move/solids';
import type { Indoors } from '../../move/space';
import type { TileNote } from '../contract';
import type { HouseTile } from './data';

/** A house of a tile, the thing that is moulded in its place, and how far within its walls it stops
 * somebody from then on; less than 0 for not at all. */
export type Until = [house: number, name: string, loose: number];

/** The blocks of a tile as lists: `rows` holds lowest and highest, then the box round each. */
export type Standing = {
	rows: Float32Array;
	many: Uint16Array;
	edges: Float32Array;
	until: Until[];
};
const ROW = 6;
/** Instead of how far within its walls a house still stops somebody: it is not there at all, for a
 * drone in the arch either. */
const GONE = -2;

/** In the worker: all that stands in a tile, with its walls edge by edge. */
export function standingIn({ meta, baked, houses, special }: HouseTile): Standing {
	const { rings, points, info } = baked;
	const [shut, cut] = [new Set(special.noStop), new Map<number, Float32Array>()];
	let edge = 0;
	for (let k = 0; k < special.cutAt!.length; k += 2) {
		const from = edge * 4;
		edge += special.cutAt![k + 1]!;
		cut.set(special.cutAt![k]!, special.cut!.subarray(from, edge * 4) as Float32Array);
	}
	const [rows, many, edges]: number[][] = [[], [], []];
	const until: Until[] = [];
	const add = (low: number, high: number, box: number[], walls: ArrayLike<number>) => {
		rows!.push(low, high, ...box);
		many!.push(walls.length / 4);
		for (let k = 0; k < walls.length; k++) edges!.push(walls[k]!);
	};
	const gives = new Map((meta.until ?? []).map((it) => [it[0], it]));
	let [at, point] = [0, 0];
	for (let i = 0; i < houses.length; i++) {
		const sizes = rings.subarray(at + 2, at + 2 + rings[at + 1]!);
		at += 2 + sizes.length;
		const own = Array.from(sizes, (size) => {
			point += size;
			return Array.from({ length: size }, (_, k): [number, number] => {
				const n = (point - size + k) * 2;
				return [points[n]! / 100, points[n + 1]! / 100];
			});
		});
		if (shut.has(i)) continue;
		const [xs, zs] = [
			own.flatMap((r) => r.map(([x]) => x)),
			own.flatMap((r) => r.map(([, z]) => z))
		];
		const box = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
		const [base, bottom, , top] = info.subarray(i * 6, i * 6 + 4) as unknown as number[];
		const it = gives.get(i);
		if (it) until.push([many!.length, it[1], it[2]]);
		const low = bottom! > 0 ? base! + bottom! : base! - 3;
		add(low, base! + top!, box, cut.get(i) ?? own.flatMap(wallsOf));
		if (!it || !cut.has(i)) continue;
		// The house that is drawn until the landmark stands has no gate, so nobody walks through it.
		until.push([many!.length, it[1], GONE]);
		add(low, base! + top!, box, own.flatMap(wallsOf));
	}
	const { over } = special;
	for (let k = 0; k < over!.length; k += 3 + over![k + 2]! * 2) {
		const ring = Array.from({ length: over![k + 2]! }, (_, n): [number, number] => [
			over![k + 3 + n * 2]!,
			over![k + 4 + n * 2]!
		]);
		const [xs, zs] = [ring.map(([x]) => x), ring.map(([, z]) => z)];
		const box = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
		add(over![k]!, over![k + 1]!, box, wallsOf(ring));
	}
	return {
		rows: new Float32Array(rows!),
		many: new Uint16Array(many!),
		edges: new Float32Array(edges!),
		until
	};
}

/** Houses that are made ready in one go: a millisecond or less. */
const LOT = 40;
/** The blocks from one number on, as a mover asks them. */
function* solidsOf({ rows, many, edges }: Standing): Generator<{ first: number; solids: Solids }> {
	let edge = 0;
	for (let first = 0; first < many.length; first += LOT) {
		const blocks = Array.from(many.subarray(first, first + LOT), (n, k): Block => {
			const i = (first + k) * ROW;
			const [low, high, minX, minZ, maxX, maxZ] = rows.subarray(i, i + ROW);
			const walls = [...edges.subarray(edge * 4, (edge += n) * 4)];
			const ring: [number, number][] = [
				[minX!, minZ!],
				[maxX!, maxZ!]
			];
			return { rings: [ring], walls, low: low!, high: high! };
		});
		yield { first, solids: new Solids(blocks) };
	}
}

/** Metres around a mover in which the walls have to be there, and beyond which they are let go. */
const NEAR = 160;
const FAR = 320;
/** Metres round a tile's houses within which somebody could touch them. */
const TOUCH = 3;
/** Milliseconds before a tile that did not come is asked for again. */
const AGAIN = 4000;

type Held = { note: TileNote; lots: { first: number; solids: Solids }[]; until: Until[] };
/** A tile whose walls have come and are being made ready, a few houses in every step. */
type Coming = Held & { making: ReturnType<typeof solidsOf> };
const other = newTouch();

export class NearWalls implements Indoors {
	private readonly held = new Map<TileId, Held>();
	private coming: Coming[] = [];
	private readonly asked = new Map<TileId, number>();
	private names: ReadonlySet<string> = new Set();

	constructor(
		private readonly tiles: readonly TileNote[],
		private readonly ask: (tile: TileId) => Promise<Standing>
	) {}

	get size(): number {
		return this.held.size;
	}

	/** Tiles that were asked for and are not ready. */
	get waiting(): number {
		return this.asked.size;
	}

	/** Fetches what is near a place, or will be with this speed, and lets go of what is far. */
	update(x: number, z: number, speed = 0, now = performance.now()): void {
		const reach = NEAR + speed * 3;
		const left = ({ note }: Held) => awayFrom(note.box, x, z) > FAR + reach - NEAR;
		for (const held of this.held.values()) if (left(held)) this.held.delete(held.note.id);
		this.make(x, z, left);
		for (const note of this.tiles) {
			if (awayFrom(note.box, x, z) > reach || this.held.has(note.id)) continue;
			if ((this.asked.get(note.id) ?? 0) > now) continue;
			this.asked.set(note.id, Infinity);
			this.ask(note.id).then(
				(standing) => this.come(note, standing),
				() => this.asked.set(note.id, now + AGAIN)
			);
		}
	}

	private come(note: TileNote, standing: Standing): void {
		const { until } = standing;
		this.coming.push({ note, lots: [], until, making: solidsOf(standing) });
	}

	/** One step for the nearest tile that has come: until the walls around somebody are ready they
	 * cannot walk on, so nobody waits for those of a place they have left. */
	private make(x: number, z: number, left: (it: Held) => boolean): void {
		for (const it of this.coming.filter(left)) this.asked.delete(it.note.id);
		this.coming = this.coming.filter((it) => !left(it));
		const away = ({ note }: Held) => awayFrom(note.box, x, z);
		const first = this.coming.reduce<Coming | undefined>(
			(best, it) => (best && away(best) <= away(it) ? best : it),
			undefined
		);
		if (!first) return;
		const { done, value } = first.making.next();
		if (!done) return void first.lots.push(value);
		this.coming = this.coming.filter((it) => it !== first);
		this.asked.delete(first.note.id);
		this.held.set(first.note.id, first);
		this.loosen(first);
	}

	/** Whether all walls one could touch here have come. */
	here(x: number, z: number): boolean {
		for (const { id, box } of this.tiles)
			if (awayFrom(box, x, z) < TOUCH && !this.held.has(id)) return false;
		return true;
	}

	floor = (): null => null;
	free = (x: number, _: number, z: number): false | null => (this.here(x, z) ? null : false);
	solids = (): this => this;

	/** Names of what is moulded by now: the outlines that stood for it give way. */
	given(names: ReadonlySet<string>): void {
		this.names = names;
		for (const held of this.held.values()) this.loosen(held);
	}
	private loosen({ lots, until }: Held): void {
		for (const [i, name, loose] of until) {
			const { first, solids } = lots.findLast((lot) => lot.first <= i)!;
			const there = this.names.has(name);
			if (loose === GONE) solids.gone[i - first] = Number(there);
			else solids.loose[i - first] = !there ? 0 : loose < 0 ? Infinity : loose;
		}
	}

	stands(x: number, z: number, r: number, low: number, high: number, out: Touch): boolean {
		return this.deepest(x, z, out, (it, to) => it.stands(x, z, r, low, high, to));
	}
	holds(x: number, y: number, z: number, r: number, out: Touch): boolean {
		return this.deepest(x, z, out, (it, to) => it.holds(x, y, z, r, to));
	}
	private deepest(x: number, z: number, out: Touch, ask: (it: Solids, to: Touch) => boolean) {
		out.depth = 0;
		for (const { note, lots } of this.held.values()) {
			if (awayFrom(note.box, x, z) >= TOUCH) continue;
			for (const { solids } of lots)
				if (ask(solids, other) && other.depth > out.depth) Object.assign(out, other);
		}
		return out.depth > 0;
	}

	roof(x: number, z: number, most = Infinity): number | null {
		let top: number | null = null;
		for (const { note, lots } of this.held.values()) {
			if (awayFrom(note.box, x, z) >= TOUCH) continue;
			for (const { solids } of lots) {
				const own = solids.roof(x, z, most);
				if (own !== null && (top === null || own > top)) top = own;
			}
		}
		return top;
	}
}
