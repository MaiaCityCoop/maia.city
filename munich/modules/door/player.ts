// The worker of one module: reads it, starts it, plays its steps and hands on what the porter lets
// through. Shapes, movements and sounds are made here too, so that no picture waits for them. If
// the module hangs, all of this is thrown away.
import { meshData, shapeData } from '../draw/build';
import { PAINT, type Paint } from '../draw/paint';
import { reelOf } from '../draw/poses';
import type { Reel } from '../draw/reel';
import { wavesOf } from '../draw/waves';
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
	/** Shapes made in this step, as the graphics card wants them: engine/people/library.ts. */
	shapes: { id: number; data: Float32Array }[];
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

/** Takes the shapes out of an answer and builds them. */
function built(out: Float64Array): { rest: Float64Array; shapes: Done['shapes'] } {
	const shapes: Done['shapes'] = [];
	const rest = new Float64Array(out.length);
	let to = 0;
	for (let at = 0; at < out.length; ) {
		const long = out[at + 1]! + 2;
		const row = out.subarray(at + 2, at + long);
		if (out[at] === OPS.shape) shapes.push({ id: row[0]!, data: shapeData(row) });
		else if (out[at] === OPS.mesh) shapes.push({ id: row[0]!, data: meshData(row) });
		else {
			rest.set(out.subarray(at, at + long), to);
			to += long;
		}
		at += long;
	}
	return { rest: rest.slice(0, to), shapes };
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
		const { rest, shapes } = built(out);
		const give = [rest.buffer, ...shapes.map(({ data }) => data.buffer)] as ArrayBuffer[];
		const done: Done = { step, out: rest, shapes, broken, took, told };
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
