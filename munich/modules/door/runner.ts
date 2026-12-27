// Two ways to run a module, one door: a .wasm file by itself, or a script inside QuickJS, which is
// a .wasm file too. Numbers go in, numbers come out. This runs in the module's own worker.
import variant from '@jitl/quickjs-wasmfile-release-sync';
import {
	newQuickJSWASMModuleFromVariant,
	newVariant,
	type QuickJSContext,
	type QuickJSHandle,
	type QuickJSRuntime
} from 'quickjs-emscripten-core';
import { ABI, MOST, START } from './contract';
import { PRELUDE } from './prelude';

export type Runner = {
	start(message: Float64Array): Float64Array;
	step(message: Float64Array): Float64Array;
	/** Bytes it holds now. */
	memory(): number;
};
const NONE = new Float64Array(0);

type Door = {
	memory: WebAssembly.Memory;
	city_abi(): number;
	city_in(count: number): number;
	city_out(): number;
	city_start(count: number): number;
	city_step(count: number): number;
};

/** The same for the land around it, if any was sent. */
function landOf(m: Float64Array, at: number) {
	const [around = 0, , nx = 0, nz = 0] = m.subarray(at, at + 4);
	const [wide, deep] = [m[3]! + around * 2, m[5]! + around * 2];
	const cell = (x: number, z: number) => {
		const [i, k] = [Math.floor((x / wide + 0.5) * nx), Math.floor((z / deep + 0.5) * nz)];
		return i >= 0 && k >= 0 && i < nx && k < nz ? at + 4 + k * nx + i : Number.NaN;
	};
	return {
		floor: (x: number, z: number) => m[cell(x, z)] ?? 0,
		solid: (x: number, z: number) => m[nx * nz + cell(x, z)] ?? 0
	};
}

/** What the module's place looks like, for whoever asks from inside WASM. */
export function groundOf(m: Float64Array) {
	const [, , , wide, , deep, nx, nz] = m as unknown as number[];
	const cell = (x: number, z: number) => {
		const [i, k] = [Math.floor((x / wide! + 0.5) * nx!), Math.floor((z / deep! + 0.5) * nz!)];
		return i >= 0 && k >= 0 && i < nx! && k < nz! ? k * nx! + i : Number.NaN;
	};
	const land = landOf(m, START + nx! * nz! * 2);
	return {
		floor: (x: number, z: number) => m[START + cell(x, z)] ?? land.floor(x, z),
		solid: (x: number, z: number) => m[START + nx! * nz! + cell(x, z)] ?? land.solid(x, z)
	};
}

/** A .wasm file that reader.ts has nothing against. */
export async function wasmRunner(bytes: Uint8Array<ArrayBuffer>): Promise<Runner> {
	let ground = groundOf(new Float64Array(START));
	const city = {
		floor: (x: number, z: number) => ground.floor(x, z),
		solid: (x: number, z: number) => ground.solid(x, z)
	};
	const { instance } = await WebAssembly.instantiate(bytes, { city });
	const door = instance.exports as unknown as Door;
	if (door.city_abi() !== ABI) throw new Error(`it wants version ${door.city_abi()} of the door`);
	const span = (at: number, count: number): Float64Array => {
		const { buffer } = door.memory;
		if (!Number.isInteger(count) || count < 0) throw new Error('it answers with no number');
		if (at < 0 || at % 8 || at + count * 8 > buffer.byteLength)
			throw new Error('it points outside its memory');
		return new Float64Array(buffer, at, count);
	};
	const pass = (message: Float64Array, most: number, go: (n: number) => number) => {
		span(door.city_in(message.length), message.length).set(message);
		const count = go(message.length);
		if (count > most) throw new Error(`it answers with ${count} numbers`);
		return count ? span(door.city_out(), count).slice() : NONE;
	};
	return {
		start(message) {
			ground = groundOf(message);
			return pass(message, MOST.first, (n) => door.city_start(n));
		},
		step: (message) => pass(message, MOST.answer, (n) => door.city_step(n)),
		memory: () => door.memory.buffer.byteLength
	};
}

/** What a script may use of the language; no clock, no promises, nothing to spy with. */
const TONGUE = {
	...{ BaseObjects: true, Eval: true, JSON: true, MapSet: true, TypedArrays: true },
	...{ RegExp: true, Date: false, Proxy: false, Promise: false, StringNormalize: false }
};

/** Calls into QuickJS, and lets go of every handle it got there. */
class Script {
	private turns = 0;
	private most: number = MOST.firstTurns;
	private readonly context: QuickJSContext;

	constructor(
		runtime: QuickJSRuntime,
		private readonly own: WebAssembly.Memory
	) {
		runtime.setMemoryLimit(MOST.heap);
		runtime.setMaxStackSize(MOST.stack);
		// Counted in loops and not in seconds, so that a slow computer plays the same game.
		runtime.setInterruptHandler(() => ++this.turns > this.most);
		this.context = runtime.newContext({ intrinsics: TONGUE });
	}

	private got(result: ReturnType<QuickJSContext['evalCode']>): QuickJSHandle {
		if (!result.error) return result.value;
		const { name, message } = this.context.dump(result.error) ?? {};
		result.error.dispose();
		throw new Error(`${name}: ${message}`.slice(0, 200));
	}

	load(text: string): Runner {
		const { context } = this;
		const door = this.got(context.evalCode(PRELUDE(), 'door.js'));
		this.got(context.evalCode(text, 'game.js', { type: 'global', strict: true })).dispose();
		const [start, step] = ['start', 'step'].map((name) => context.getProp(door, name));
		const pass = (f: QuickJSHandle, message: Float64Array, turns: number, most: number) => {
			this.turns = 0;
			this.most = turns;
			const given = context.newArrayBuffer(message.slice().buffer);
			const answer = this.got(context.callFunction(f, context.undefined, given));
			given.dispose();
			const bytes = context.getArrayBuffer(answer);
			const count = bytes.value.length / 8;
			if (count > most) throw new Error(`it answers with ${count} numbers`);
			const out = new Float64Array(bytes.value.slice().buffer);
			bytes.dispose();
			answer.dispose();
			return out;
		};
		let turns = 0;
		return {
			start(m) {
				turns = Math.ceil(MOST.turns / (m[2] || 60));
				return pass(start!, m, MOST.firstTurns, MOST.first);
			},
			step: (m) => pass(step!, m, turns, MOST.answer),
			memory: () => this.own.buffer.byteLength
		};
	}
}

/** A plain script, in a QuickJS of its own whose memory has a most as well. */
export async function scriptRunner(
	text: string,
	quickjs: Uint8Array<ArrayBuffer>
): Promise<Runner> {
	if (text.length > MOST.script) throw new Error(`its script has ${text.length} letters`);
	const memory = new WebAssembly.Memory({ initial: 256, maximum: MOST.pages + 256 });
	const own = newVariant(variant, { wasmBinary: quickjs.buffer, wasmMemory: memory });
	const engine = await newQuickJSWASMModuleFromVariant(own);
	return new Script(engine.newRuntime(), memory).load(text);
}
