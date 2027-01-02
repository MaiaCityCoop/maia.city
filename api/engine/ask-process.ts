// What runs in a program's own process (ask.ts hands Node this function as text, so it may use
// nothing from around it): one program, asked one thing after the other. A gate answers what it
// found, a face what it draws.
export async function askProcess() {
	const got: Uint8Array[] = [];
	for await (const chunk of process.stdin) got.push(chunk);
	const all = Buffer.concat(got);
	const start = 4 + all.readUInt32LE(0);
	const asked: unknown = JSON.parse(all.toString('utf8', 4, start));
	if (!Array.isArray(asked)) throw new Error('this is not what ask.ts sends');
	const module = await WebAssembly.compile(new Uint8Array(all.subarray(start)));

	/** The most numbers a drawing may have here. */
	const MOST = 200_000;

	const one = (input: string) => {
		const { memory, door, run, why } = new WebAssembly.Instance(module, {}).exports;
		if (!(memory instanceof WebAssembly.Memory)) throw new Error('a program shows its memory');
		const call = (what: unknown, ...n: number[]): number => {
			if (typeof what !== 'function') throw new Error('a program has a door, run and why');
			return Number(what(...n));
		};
		const text = (at: number, n: number) => Buffer.from(memory.buffer, at, n).toString('utf8');
		const bytes = Buffer.from(input);
		const room = call(door, bytes.length); // it may ask for more memory, which replaces the buffer
		new Uint8Array(memory.buffer, room, bytes.length).set(bytes);
		let head: number;
		try {
			head = call(run, bytes.length);
		} catch {
			head = call(why); // it panicked: its last words
		}
		const [kind, at, n] = new Uint32Array(memory.buffer, head, 3);
		if (kind === 2) return { wrong: text(at, n) };
		if (kind === 3) return { found: n ? text(at, n).split('\n') : [] };
		if (kind !== 6) return {};
		// A drawing has them the other way round: how many numbers, and where.
		const [, long, first, texts, textsLong] = new Uint32Array(memory.buffer, head, 5);
		if (long > MOST) return { wrong: `a drawing of ${long} numbers` };
		const strokes = Array.from(new Float32Array(memory.buffer, first, long));
		return { drawing: { strokes, texts: text(texts, textsLong).split('\n') } };
	};
	const safely = (input: unknown) => {
		try {
			return one(String(input));
		} catch (e) {
			return { wrong: String(e).slice(0, 500) };
		}
	};
	const answer = Buffer.from(JSON.stringify(asked.map(safely)));
	const size = Buffer.alloc(4);
	size.writeUInt32LE(answer.length);
	process.stdout.write(Buffer.concat([size, answer]), () => process.exit(0));
}
