// The worker of one module: reads it, starts it, plays its steps and hands on what the porter lets
// through. Shapes, movements and sounds are made here too, so that no picture waits for them. If
// the module hangs, all of this is thrown away.
import { meshData, shapeData, TEXELS } from '../draw/build';
import { PAINT, type Paint } from '../draw/paint';
import { reelOf } from '../draw/poses';
import type { Reel } from '../draw/reel';
import { wavesOf } from '../draw/waves';
import { CHUNK, CORNERS, LIBRARY_WIDTH, type Piece } from '../../engine/people/library';
import { type Kind, MOST, OPS, RATE } from './contract';
import { Porter } from './porter';
import { printOf, wrongWith } from './reader';
import { type Runner, scriptRunner, wasmRunner } from './runner';

export type Open = {
	kind: Kind;
	runs: 'wasm' | 'script';
	/** The file, its fingerprint in the repository's list, and QuickJS for a script. */
	bytes: Uint8Array<ArrayBuffer>;
	print: string;
	quickjs?: Uint8Array<ArrayBuffer>;
	size: readonly [number, number, number];
	/** Metres around and below it that belong to its place too. */
	around?: number;
	below?: number;
	steps: number;
	start: Float64Array;
};
/** `inputs` has one message a step, one after the other, each with its length before it. */
export type Play = { from: number; inputs: Float64Array };
/** An answer: the step it belongs to (-1 is the start), and how many milliseconds it took. */
export type Done = {
	step: number;
	out: Float64Array;
	/** Shapes made at the start: where in the table each of them lies. */
	shapes: ({ id: number } & Piece)[];
	/** All of them as the graphics card reads them, engine/people/library.ts. It is laid out here,
	 * so that the page has nothing to build and nothing to copy. */
	table?: Float32Array<ArrayBuffer>;
	broken: number;
	took: number;
	told: string[];
	/** What people do, how things sound and how they look: comes with the start. */
	reel?: Reel;
	waves?: Waves;
	paint?: Paint;
};
export type Waves = Float32Array<ArrayBuffer>[];
export type Over = { over: string };

type Send = (answer: Done | Over, give?: Transferable[]) => void;

/** Numbers of one chunk of a shape, and of one row of the table. */
const [CHUNKED, ROW] = [CORNERS * TEXELS * 4, LIBRARY_WIDTH * 4];
/** Steps that are looked at to tell whether a module works too much. */
const WATCHED = 90;

/** Turns the module on; everything that is wrong with it comes out as an error. */
export async function wake(open: Open): Promise<Runner> {
	const { bytes, runs, print, quickjs } = open;
	if ((await printOf(bytes)) !== print) throw new Error('it is not the file on the list');
	if (runs === 'script') return scriptRunner(new TextDecoder().decode(bytes), quickjs!);
	const wrong = wrongWith(bytes);
	if (wrong.length) throw new Error(wrong.join('; '));
	return wasmRunner(bytes);
}

/** Takes the shapes out of an answer, builds them and lays them side by side in one table. */
function built(out: Float64Array): Pick<Done, 'out' | 'shapes' | 'table'> {
	const shapes: Done['shapes'] = [];
	const made: Float32Array[] = [];
	const rest = new Float64Array(out.length);
	let [to, first] = [0, 0];
	for (let at = 0; at < out.length; ) {
		const long = out[at + 1]! + 2;
		const row = out.subarray(at + 2, at + long);
		if (out[at] === OPS.shape || out[at] === OPS.mesh) {
			const data = out[at] === OPS.shape ? shapeData(row) : meshData(row);
			const chunks = data.length / CHUNKED;
			shapes.push({ id: row[0]!, first, chunks, triangles: chunks * CHUNK });
			made.push(data);
			first += chunks;
		} else {
			rest.set(out.subarray(at, at + long), to);
			to += long;
		}
		at += long;
	}
	if (!made.length) return { out: rest.slice(0, to), shapes };
	const table = new Float32Array(Math.ceil((first * CHUNKED) / ROW) * ROW);
	made.forEach((data, i) => void table.set(data, shapes[i]!.first * CHUNKED));
	return { out: rest.slice(0, to), shapes, table };
}

export class Player {
	private runner?: Runner;
	private porter?: Porter;
	private limit = 0;
	private readonly took = new Float64Array(WATCHED);
	private played = 0;

	constructor(private readonly send: Send) {}

	async open(open: Open): Promise<void> {
		this.porter = new Porter(open.kind, open.size, open.around, open.below);
		this.limit = (MOST.share * 1000) / open.steps;
		const runner = await wake(open);
		this.answer(-1, () => runner.start(open.start));
		this.runner = runner;
	}

	private answer(step: number, ask: () => Float64Array): void {
		const began = performance.now();
		const raw = ask();
		const took = performance.now() - began;
		const { out, broken } = this.porter!.pass(raw, step < 0);
		const told = broken ? this.porter!.told.splice(0) : [];
		const done: Done = { step, ...built(out), broken, took, told };
		const give = [done.out.buffer] as ArrayBuffer[];
		if (done.table) give.push(done.table.buffer);
		if (step < 0) {
			const [reel, waves] = [reelOf(), wavesOf(RATE)];
			Object.assign(done, { reel, waves, paint: PAINT });
			give.push(reel.rows.buffer as ArrayBuffer, ...waves.map((w) => w.buffer));
		}
		this.send(done, give);
		if (step >= 0) this.tired(took);
	}

	/** Whoever takes too much of every step is stopped; one slow step is nothing. */
	private tired(took: number): void {
		this.took[this.played++ % WATCHED] = took;
		if (this.played % WATCHED) return;
		const middle = this.took.slice().sort()[WATCHED / 2]!;
		if (middle > this.limit) throw new Error(`it works ${middle.toFixed(1)} ms in every step`);
	}

	play({ from, inputs }: Play): void {
		if (!this.runner) return;
		for (let at = 0, step = from; at < inputs.length; step++) {
			const long = inputs[at]!;
			const message = inputs.subarray(at + 1, at + 1 + long);
			this.answer(step, () => this.runner!.step(message));
			at += 1 + long;
		}
	}
}

/** Joins a player to whatever carries its messages: a worker's own scope, or a gate. */
export function listen(send: Send): (word: Open | Play) => Promise<void> {
	const player = new Player(send);
	return async (word) => {
		try {
			if ('inputs' in word) player.play(word);
			else await player.open(word);
		} catch (error) {
			send({ over: String((error as Error)?.message ?? error).slice(0, 300) });
		}
	};
}
