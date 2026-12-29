// Runs one of our functions in a Node process of its own, which is ended when it takes too long.
// The function is handed over as text, so it may use nothing from around it. Both ways go the same
// frame: a head's length, the head as JSON, then bytes.
import { spawn } from 'node:child_process';

/** A head's length, the head, then the bytes it speaks of. */
export function framed(head: object, bodies: Uint8Array[]): Buffer {
	const text = Buffer.from(JSON.stringify(head));
	const size = Buffer.alloc(4);
	size.writeUInt32LE(text.length);
	return Buffer.concat([size, text, ...bodies]);
}
/** The head as it came, for the caller to check, and the bytes after it. */
export function unframed(all: Buffer): { head: unknown; rest: Buffer } {
	const end = 4 + all.readUInt32LE(0);
	return { head: JSON.parse(all.toString('utf8', 4, end)), rest: all.subarray(end) };
}

type Limits = { ms: number; flags?: string[] };
/** What it wrote, or null when its time was over. That it broke is thrown, with its last words. */
export function inOwnProcess(
	work: () => Promise<void>,
	input: Buffer,
	{ ms, flags = [] }: Limits
): Promise<Buffer | null> {
	// Tests and the local API run in Bun, the deployed one in Node.
	const bun = Boolean(process.versions.bun);
	const all = [...flags, '--input-type=module', '-e', `await (${work.toString()})();`];
	const child = spawn(bun ? 'node' : process.execPath, all, {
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
		}, ms);
		child.stdout.on('data', (d: Buffer) => out.push(d));
		child.stderr.on('data', (d: Buffer) => (last = (last + d).slice(-2_000)));
		child.stdin.on('error', () => {}); // it ended before it had read all: `close` says why
		child.on('error', fail);
		child.on('close', (code, signal) => {
			clearTimeout(timer);
			if (late) done(null);
			else if (code === 0) done(Buffer.concat(out));
			else fail(new Error(`the process broke (${signal ?? code}): ${last}`));
		});
		child.stdin.end(input);
	});
}
