// A simple player for the gate: goes to the board, looks at one of its pieces, points at it, points
// at a square, waits for the old man and goes on, until the game is over. It knows the rules only
// from the module's own file, and the table only from what the city would draw.
import { OPS, PLAYER, START, STEP } from '../../modules/door/contract';
import { Porter } from '../../modules/door/porter';

type Rules = {
	memory: WebAssembly.Memory;
	city_in(count: number): number;
	chess_position(count: number): void;
	chess_perft(depth: number): number;
	chess_play(from: number, to: number, makes: number): number;
	chess_end(): number;
	chess_think(level: number, slice: number): number;
	chess_now(what: number): number;
	city_out(): number;
	city_start(count: number): number;
	city_step(count: number): number;
};
export type Move = { from: number; to: number; makes: number };
export const EVERY = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const CITY = { city: { floor: () => 0, solid: () => 0 } };
/** How chess_now names whose turn it is. */
export const NOW = { setting: 0, alone: 1, yours: 2, his: 3, moving: 4, over: 5 } as const;

/** The rules out of the very file that plays. */
export async function rulesOf(bytes: Uint8Array<ArrayBuffer>) {
	const { instance } = await WebAssembly.instantiate(bytes, CITY);
	const door = instance.exports as unknown as Rules;
	return {
		door,
		position(fen: string) {
			const at = door.city_in(fen.length);
			new Float64Array(door.memory.buffer, at, fen.length).set(
				[...fen].map((c) => c.charCodeAt(0))
			);
			door.chess_position(fen.length);
		}
	};
}
export const moveOf = (n: number): Move => ({
	...{ from: Math.floor(n / 1000), to: Math.floor(n / 10) % 100, makes: n % 10 }
});

/** The middle of a square 0 to 63 in the place's own metres. */
export const middle = (square: number): [x: number, z: number] => [
	((square % 8) - 3.5) * 0.475,
	(3.5 - Math.floor(square / 8)) * 0.475
];

export type Spot = { x: number; y: number; z: number; yaw: number; lies: boolean };

/** The game with somebody in front of it, one step after the other. */
export class Table {
	step = 0;
	broken = 0;
	most = 0;
	readonly said: string[] = [];
	offer = '';
	gifts = 0;
	score = '';
	/** Where things and people are now; what somebody holds is not there. */
	readonly things = new Map<number, Spot>();
	readonly people = new Map<number, Spot>();
	readonly firm = new Map<number, number>();
	readonly held = new Set<number>();
	readonly all: Float64Array[] = [];
	you = { x: 0.4, y: 0, z: 3.05, yaw: 0, pitch: -0.45, plays: 1, key: 0, side: 0 };
	points: [yaw: number, pitch: number] | null = null;
	/** Milliseconds of each step. */
	readonly took: number[] = [];
	/** Of those in which he has thought. */
	readonly thought: number[] = [];

	private constructor(
		private readonly door: Rules,
		readonly porter: Porter,
		private readonly keeps: boolean
	) {}

	static async open(bytes: Uint8Array<ArrayBuffer>, seed = 11, keeps = false): Promise<Table> {
		const n = 32;
		const start = new Float64Array(START + n * n * 2);
		start.set([1, seed, 30, 16, 4, 16, n, n]);
		const { instance } = await WebAssembly.instantiate(bytes, CITY);
		const door = instance.exports as unknown as Rules;
		const table = new Table(door, new Porter('play', [16, 4, 16]), keeps);
		table.takes(
			table.asks(start, (count) => door.city_start(count)),
			true
		);
		return table;
	}

	/** Numbers in, numbers out, as munich/modules/door/runner.ts does it. */
	private asks(message: Float64Array, go: (count: number) => number): Float64Array {
		const { door } = this;
		const at = door.city_in(message.length);
		new Float64Array(door.memory.buffer, at, message.length).set(message);
		const count = go(message.length);
		return new Float64Array(door.memory.buffer, door.city_out(), count).slice();
	}

	get state(): number {
		return this.door.chess_now(0);
	}
	get moves(): number {
		return this.door.chess_now(1);
	}
	get last(): Move {
		return moveOf(this.door.chess_now(2));
	}
	get black(): boolean {
		return this.door.chess_now(3) === 1;
	}
	/** Pieces that do not stand where the rules have them. */
	get strays(): number {
		return this.door.chess_now(4);
	}
	get lifted(): number {
		return this.door.chess_now(5);
	}
	get level(): number {
		return this.door.chess_now(6);
	}
	get idle(): boolean {
		return this.door.chess_now(7) === 1;
	}

	/** One step with whoever is there; `alone` with nobody. */
	goes(alone = false): void {
		const { you, points } = this;
		const m = new Float64Array(STEP + (alone ? 0 : PLAYER));
		m[0] = this.step++;
		if (!alone) {
			m[1] = 1;
			m.set([1, you.plays, you.x, you.y, you.z, you.yaw, you.pitch, 0, you.side, 0, you.key], 2);
			m[STEP + 11] = 1.7;
			if (points) m.set([1, ...points], STEP + 12);
		}
		this.points = null;
		you.key = 0;
		const began = performance.now();
		const out = this.asks(m, (count) => this.door.city_step(count));
		this.took.push(performance.now() - began);
		if (this.state === NOW.his && this.moves) this.thought.push(this.took.at(-1)!);
		this.takes(out);
	}

	private takes(answer: Float64Array, first = false): void {
		if (this.keeps) this.all.push(answer);
		const { out, broken } = this.porter.pass(answer, first);
		this.broken += broken;
		let asked = 0;
		for (let at = 0; at < out.length; at += 2 + out[at + 1]!, asked++)
			this.does(out[at]!, [...out.subarray(at + 2, at + 2 + out[at + 1]!)]);
		if (!first) this.most = Math.max(this.most, asked);
	}

	private does(op: number, row: number[]): void {
		const [id = 0, x = 0, y = 0, z = 0, yaw = 0] = row;
		const { you } = this;
		const text = () => String.fromCodePoint(...row.slice(1));
		if (op === OPS.move) {
			this.things.set(id, { x, y, z, yaw, lies: Math.abs(row[5]!) > 0.5 });
			this.held.delete(id);
		} else if (op === OPS.hold) this.held.add(id);
		else if (op === OPS.stand) this.people.set(id, { x, y, z, yaw, lies: false });
		else if (op === OPS.solid && id === 0) this.firm.set(row[1]!, row[2]!);
		else if (op === OPS.say) this.said.push(text());
		else if (op === OPS.offer) this.offer = text();
		else if (op === OPS.score) this.score = `${row[0]} : ${row[1]}`;
		else if (op === OPS.gift) this.gifts++;
		else if (op === OPS.bind) Object.assign(you, { x, z: y, yaw: z });
	}

	/** Points with a mouse at the middle of a square, `up` metres over it. */
	pointsAt(square: number, up = 0.05): void {
		const { you } = this;
		const [x, z] = middle(square);
		const [dx, dy, dz] = [x - you.x, 0.075 + up - (you.y + 1.7), z - you.z];
		this.points = [Math.atan2(dx, -dz), Math.atan2(dy, Math.hypot(dx, dz))];
	}

	/** Goes on until something is so; false after `most` seconds. */
	until(so: () => boolean, most: number, each?: () => void): boolean {
		for (let n = 0; n < most * 30; n++) {
			if (so()) return true;
			this.goes();
			each?.();
		}
		return so();
	}

	/** Points at a piece and then at a square, as somebody with a mouse does, and waits until the
	 * move is made. */
	makes({ from, to, makes }: Move, each?: () => void): boolean {
		const before = this.moves;
		this.pointsAt(from, 0.3);
		if (!this.until(() => this.lifted === from && this.idle, 25, each)) return false;
		this.pointsAt(to);
		this.goes();
		const [queen, knight, rook] = [5, 2, 4];
		// The stick goes through what a pawn may become: queen, knight, rook, bishop.
		const pushes =
			makes === 0 || makes === queen ? 0 : makes === knight ? 1 : makes === rook ? 2 : 3;
		for (let n = 0; n < pushes * 2; n++) {
			this.you.side = n % 2 ? 0 : 1;
			this.goes();
		}
		this.you.side = 0;
		if (makes) this.you.key = 1;
		return this.until(() => this.moves > before, 60, each);
	}
}
