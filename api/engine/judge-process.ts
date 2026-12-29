// What runs in a gate's own process (judge.ts hands Node this function as text, so it may use
// nothing from around it): one gate program, asked about one run after the other.
export async function judgeProcess() {
	const got: Uint8Array[] = [];
	for await (const chunk of process.stdin) got.push(chunk);
	const all = Buffer.concat(got);
	const start = 4 + all.readUInt32LE(0);
	const asked: unknown = JSON.parse(all.toString('utf8', 4, start));
	if (!Array.isArray(asked)) throw new Error('this is not what judge.ts sends');
	const module = await WebAssembly.compile(new Uint8Array(all.subarray(start)));

	const one = (input: string): string[] => {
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
		if (kind === 3) return n ? text(at, n).split('\n') : [];
		return [`The gate broke: ${kind === 2 ? text(at, n) : 'it judges nothing'}`];
	};
	const safely = (input: unknown) => {
		try {
			return one(String(input));
		} catch (e) {
			return [`The gate broke: ${e}`.slice(0, 500)];
		}
	};
	const answer = Buffer.from(JSON.stringify(asked.map(safely)));
	const size = Buffer.alloc(4);
	size.writeUInt32LE(answer.length);
	process.stdout.write(Buffer.concat([size, answer]), () => process.exit(0));
}
