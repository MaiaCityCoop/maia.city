// Compiles a program's Rust with Sabi in a process of its own: 0.9 GB for some five seconds, which
// is all given back when it ends. It sees the source and the compiler's files, and none of our
// settings. One at a time: two would not fit into a function's 2 GB.
import { spawn } from 'node:child_process';
import * as z from 'zod';
import abi from '../../engine/abi/abi.rs' with { type: 'text' };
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

/** A head's length, the head, then the bytes it speaks of. */
function framed(head: object, bodies: Uint8Array[]): Buffer {
	const text = Buffer.from(JSON.stringify(head));
	const size = Buffer.alloc(4);
	size.writeUInt32LE(text.length);
	return Buffer.concat([size, text, ...bodies]);
}

function inOwnProcess(input: Buffer): Promise<{ out: Buffer; late: boolean }> {
	// Tests and the local API run in Bun, the deployed one in Node; Sabi needs V8's newer exceptions.
	const bun = Boolean(process.versions.bun);
	const node = bun ? 'node' : process.execPath;
	const flags = ['--experimental-wasm-exnref', '--input-type=module', '-e'];
	const child = spawn(node, [...flags, `await (${sabiProcess.toString()})();`], {
		// Deployed it gets none of our settings; a developer's machine finds its Node by its own.
		env: bun ? undefined : { NODE_ENV: 'production' },
		stdio: ['pipe', 'pipe', 'pipe']
	});
	return new Promise((done, fail) => {
		const out: Buffer[] = [];
		let last = '';
		let late = false;
		const timer = setTimeout(() => {
			late = true;
			child.kill('SIGKILL');
		}, LONGEST_MS);
		child.stdout.on('data', (d: Buffer) => out.push(d));
		child.stderr.on('data', (d: Buffer) => (last = (last + d).slice(-2_000)));
		child.stdin.on('error', () => {}); // it ended before it had read all: `close` says why
		child.on('error', fail);
		child.on('close', (code, signal) => {
			clearTimeout(timer);
			if (late || code === 0) done({ out: Buffer.concat(out), late });
			else fail(new Error(`the compiler broke (${signal ?? code}): ${last}`));
		});
		child.stdin.end(input);
	});
}

/** A program that is wrong is a result, with what the compiler said. That the compiler itself broke
 * says nothing about the program, and is thrown. */
const sabi: Compile = async (rust, compiler) => {
	const files = [...(await compiler())];
	const crate = { ...rust, 'src/abi.rs': abi };
	const head = { files: files.map(([name, bytes]) => [name, bytes.length]), crate };
	const { out, late } = await inOwnProcess(
		framed(
			head,
			files.map(([, bytes]) => bytes)
		)
	);
	if (late) return { wasm: null, log: `It did not compile in ${LONGEST_MS / 1000} seconds.` };
	const end = 4 + out.readUInt32LE(0);
	const said = Answer.parse(JSON.parse(out.toString('utf8', 4, end)));
	const wasm = said.ok === false || out.length === end ? null : new Uint8Array(out.subarray(end));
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
