// Where programs run: away from the page, so one that never ends stops nothing else and can be
// thrown away with its worker (programs.ts).
import { type Input, open, type Program } from './program';

export type Ask = { id: number; key: string; wasm?: ArrayBuffer; input: Input };
export type Reply = { id: number; answer?: ReturnType<Program>; ms?: number; error?: string };

const known = new Map<string, Program>();

self.onmessage = async ({ data }: MessageEvent<Ask>) => {
	const reply: Reply = { id: data.id };
	try {
		if (data.wasm) known.set(data.key, await open(data.wasm));
		const program = known.get(data.key);
		if (!program) throw new Error('This program was never loaded');
		const began = performance.now();
		reply.answer = program(data.input);
		reply.ms = performance.now() - began;
	} catch (e) {
		reply.error = e instanceof Error ? e.message : String(e);
	}
	self.postMessage(reply);
};
