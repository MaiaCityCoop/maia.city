// What runs in the compiler's own process (sabi.ts hands Node this function as text, so it may use
// nothing from around it). Sabi is written for a browser's worker: this gives it what it asks one
// for, from the files that came in, and nothing else. In: the length of a head, the head (which
// files, how long), the files. Out: the same, with the program.
type Head = { files: [name: string, size: number][]; crate: Record<string, string> };
type Said = { type: string; ok?: boolean; message?: string; wasmBytes?: ArrayBuffer };

export async function sabiProcess() {
	const got: Uint8Array[] = [];
	for await (const chunk of process.stdin) got.push(chunk);
	const all = Buffer.concat(got);
	const start = 4 + all.readUInt32LE(0);
	const isHead = (h: unknown): h is Head =>
		!!h && typeof h === 'object' && 'files' in h && Array.isArray(h.files) && 'crate' in h;
	const head: unknown = JSON.parse(all.toString('utf8', 4, start));
	if (!isHead(head)) throw new Error('this is not what sabi.ts sends');
	let at = start;
	const files = new Map(
		head.files.map(([name, size]) => {
			at += size;
			return [name, all.subarray(at - size, at)];
		})
	);

	// What Sabi says goes to whoever waits for it; its log is not our answer.
	console.log = console.info = console.error;
	const waiting: { type: string; done: (d: Said) => void; fail: (e: Error) => void }[] = [];
	const give = (name: string, value: unknown) =>
		Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
	give('self', globalThis);
	give('Worker', undefined); // its pool would hold Rust's library once for each worker
	give('location', { href: 'file:///sabi/' });
	give('caches', undefined);
	give('fetch', async (url: unknown) => {
		const name = String(url).split('?')[0].split('/').pop()!;
		const bytes = files.get(name);
		return bytes ? new Response(new Uint8Array(bytes)) : new Response(null, { status: 404 });
	});
	give('postMessage', (said: Said) => {
		const i = waiting.findIndex((w) => said.type === 'error' || w.type === said.type);
		if (i < 0) return;
		const [{ done, fail }] = waiting.splice(i, 1);
		if (said.type === 'error') fail(new Error(said.message));
		else done(said);
	});
	const ask = (type: string, data: object) =>
		new Promise<Said>((done, fail) => {
			waiting.push({ type, done, fail });
			self.onmessage?.(new MessageEvent('message', { data }));
		});

	const script = (text: string) =>
		`data:text/javascript;base64,${Buffer.from(text).toString('base64')}`;
	const wasi = script(String(files.get('wasi.js')));
	await import(script(String(files.get('worker.js')).replace("'./wasi.js'", `'${wasi}'`)));
	await ask('ready', { type: 'init' });
	const rest = { deps: [], cfgs: [], check_cfgs: [], env: [], codegen_metadata: '' };
	const crate = { id: 'program', name: 'program', kind: 'cdylib', edition: '2021', ...rest };
	const { wasmBytes, ...said } = await ask('compile-result', {
		type: 'compile',
		optLevel: '3',
		strip: 'symbols',
		fresh: false,
		crates: [{ ...crate, root: 'src/lib.rs', files: head.crate }]
	});
	const answer = Buffer.from(JSON.stringify(said));
	const size = Buffer.alloc(4);
	size.writeUInt32LE(answer.length);
	const wasm = new Uint8Array(wasmBytes ?? new ArrayBuffer(0));
	process.stdout.write(Buffer.concat([size, answer, wasm]), () => process.exit(0));
}
