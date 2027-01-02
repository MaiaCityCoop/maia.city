// The page's side of the programs' worker: ask one, await its answer, and give up on it when it
// takes too long.
import type { Loaded } from '../../../api/shared';
import { op } from '../data.svelte';
import { Patience } from './patience';
import { type Answer, arrived, type Input } from './program';
import type { Ask, Reply } from './program.worker';

/** How long one answer may take: a set is grown in a tenth of it, a picture's places in none. */
const PATIENCE_MS = 10_000;

/** An answer and how long the program took for it. */
export type Ran = { answer: Answer; ms: number };

/** A program's WASM. Its first viewer waits until the server has compiled it. */
export async function wasmOf(doc: Loaded, say: (line: string) => void) {
	let { build } = doc;
	const built = () => op<Loaded['build']>('engine.build', { id: doc.id, at: doc.version });
	if (build?.ok === null) {
		say(`Compiling ${doc.title}…`);
		build = await built();
	}
	if (!build?.hash || !build.url)
		throw new Error(`${doc.title} does not compile:\n${build?.log ?? ''}`);
	const { hash, url } = build;
	const again = async () => (await built())?.url;
	return { key: hash, wasm: () => arrived(doc.title, url, again) };
}

export class Programs {
	#worker: Worker | null = null;
	#waiting = new Map<number, { done: (a: Ran) => void; fail: (e: Error) => void }>();
	#loaded = new Set<string>();
	#next = 1;
	#patience = new Patience(PATIENCE_MS, () => this.#end('This program takes too long'));

	#start(): Worker {
		const worker = new Worker(new URL('./program.worker.ts', import.meta.url), { type: 'module' });
		worker.onmessage = ({ data }: MessageEvent<Reply>) => {
			const waiting = this.#waiting.get(data.id);
			this.#waiting.delete(data.id);
			this.#patience.answered();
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
					this.#waiting.set(id, { done, fail });
					this.#worker ??= this.#start();
					const ask: Ask = { id, key, wasm: bytes, input };
					this.#worker.postMessage(ask);
					this.#patience.asked();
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
		this.#end('Stopped');
	}
	/** The first that waits is the one it was at: why it ended is about that one. */
	#end(why: string) {
		this.#patience.end();
		this.#worker?.terminate();
		this.#worker = null;
		this.#loaded.clear();
		const waiting = [...this.#waiting.values()];
		this.#waiting.clear();
		waiting.forEach(({ fail }, i) => fail(new Error(i ? 'Stopped' : why)));
	}
}
