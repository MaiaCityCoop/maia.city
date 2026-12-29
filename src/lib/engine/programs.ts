// The page's side of the programs' worker: ask one, await its answer, and give up on it when it
// takes too long.
import type { Loaded } from '../../../api/shared';
import { op } from '../data.svelte';
import type { Answer, Input } from './program';
import type { Ask, Reply } from './program.worker';
import ProgramWorker from './program.worker?worker';

/** How long one answer may take: a set is grown in a tenth of it, a picture's places in none. */
const PATIENCE_MS = 10_000;

/** An answer and how long the program took for it. */
export type Ran = { answer: Answer; ms: number };

/** A program's WASM. Its first viewer waits until the server has compiled it. */
export async function wasmOf(doc: Loaded, say: (line: string) => void) {
	let { build } = doc;
	if (build?.ok === null) {
		say(`Compiling ${doc.title}…`);
		build = await op<Loaded['build']>('engine.build', { id: doc.id, at: doc.version });
	}
	if (!build?.hash || !build.url)
		throw new Error(`${doc.title} does not compile:\n${build?.log ?? ''}`);
	const { hash, url } = build;
	return { key: hash, wasm: () => fetched(url, doc.title) };
}
async function fetched(url: string, title: string) {
	const res = await fetch(url);
	if (!res.ok) throw new Error(`${title} did not arrive (${res.status})`);
	return res.arrayBuffer();
}

export class Programs {
	#worker: Worker | null = null;
	#waiting = new Map<number, { done: (a: Ran) => void; fail: (e: Error) => void }>();
	#loaded = new Set<string>();
	#next = 1;

	#start(): Worker {
		const worker = new ProgramWorker();
		worker.onmessage = ({ data }: MessageEvent<Reply>) => {
			const waiting = this.#waiting.get(data.id);
			this.#waiting.delete(data.id);
			if (data.answer) waiting?.done({ answer: data.answer, ms: data.ms ?? 0 });
			else waiting?.fail(new Error(data.error));
		};
		return worker;
	}

	/** Runs the program whose WASM has this hash. */
	run(key: string, wasm: () => Promise<ArrayBuffer>, input: Input): Promise<Ran> {
		return this.#load(key, wasm).then(
			(bytes) =>
				new Promise<Ran>((done, fail) => {
					const id = this.#next++;
					const late = setTimeout(() => {
						fail(new Error('This program takes too long'));
						this.close();
					}, PATIENCE_MS);
					const settle =
						<T>(fn: (v: T) => void) =>
						(v: T) => {
							clearTimeout(late);
							fn(v);
						};
					this.#waiting.set(id, { done: settle(done), fail: settle(fail) });
					this.#worker ??= this.#start();
					const ask: Ask = { id, key, wasm: bytes, input };
					this.#worker.postMessage(ask);
				})
		);
	}

	async #load(key: string, wasm: () => Promise<ArrayBuffer>) {
		if (this.#loaded.has(key)) return undefined;
		const bytes = await wasm();
		this.#loaded.add(key);
		return bytes;
	}

	/** Ends the worker; whatever still waits is told so. A later run starts another. */
	close() {
		this.#worker?.terminate();
		this.#worker = null;
		this.#loaded.clear();
		for (const { fail } of this.#waiting.values()) fail(new Error('Stopped'));
		this.#waiting.clear();
	}
}
