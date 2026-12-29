// Compiles a program's Rust with Sabi in a process of its own: 0.9 GB for some five seconds, which
// is all given back when it ends. It sees the source and the compiler's files, and none of our
// settings. One at a time: two would not fit into a function's 2 GB.
import * as z from 'zod';
import abi from '../../engine/abi/abi.rs' with { type: 'text' };
import { framed, inOwnProcess, unframed } from './own-process';
import { sabiProcess } from './sabi-process';

const LONGEST_MS = 90_000;
const Answer = z.object({ ok: z.boolean().optional(), diagnostics: z.unknown() });
export type Compiled = { wasm: Uint8Array<ArrayBuffer> | null; log: string };
export type Compile = (
	rust: Record<string, string>,
	compiler: () => Promise<Map<string, Uint8Array>>
) => Promise<Compiled>;

/** What the compiler said, as one text whatever its shape. */
function words(said: unknown): string {
	if (typeof said === 'string') return said;
	if (Array.isArray(said)) return said.map(words).join('\n');
	if (!said || typeof said !== 'object') return '';
	const { rendered, message } = said as { rendered?: unknown; message?: unknown };
	return words(rendered ?? message ?? '');
}

/** A program that is wrong is a result, with what the compiler said. That the compiler itself broke
 * says nothing about the program, and is thrown. */
const sabi: Compile = async (rust, compiler) => {
	const files = [...(await compiler())];
	const crate = { ...rust, 'src/abi.rs': abi };
	const head = { files: files.map(([name, bytes]) => [name, bytes.length]), crate };
	// Sabi needs V8's newer exceptions.
	const limits = { ms: LONGEST_MS, flags: ['--experimental-wasm-exnref'] };
	const input = framed(
		head,
		files.map(([, bytes]) => bytes)
	);
	const out = await inOwnProcess(sabiProcess, input, limits);
	if (!out) return { wasm: null, log: `It did not compile in ${LONGEST_MS / 1000} seconds.` };
	const { head: answer, rest } = unframed(out);
	const said = Answer.parse(answer);
	const wasm = said.ok === false || !rest.length ? null : new Uint8Array(rest);
	return { wasm, log: words(said.diagnostics).slice(0, 20_000) };
};

let use = sabi;
/** Another compiler for a test; null: Sabi again. */
export const useCompiler = (compile: Compile | null) => void (use = compile ?? sabi);

let queue: Promise<unknown> = Promise.resolve();
export const compile: Compile = (rust, compiler) => {
	const mine = queue.then(() => use(rust, compiler));
	queue = mine.catch(() => {}); // the next one starts whatever became of this one
	return mine;
};
