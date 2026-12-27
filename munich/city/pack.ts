// The city's own container: named typed arrays and a JSON head in one gzipped file. The bake
// writes it, the browser and the gates read it.
type Arr = Uint8Array | Uint16Array | Int16Array | Uint32Array | Int32Array | Float32Array;
export type Arrays = Record<string, Arr>;

const KINDS = { Uint8Array, Uint16Array, Int16Array, Uint32Array, Int32Array, Float32Array };
type Kind = keyof typeof KINDS;
type Entry = { name: string; kind: Kind; at: number; length: number };
type Head = { meta: unknown; arrays: Entry[] };

const align = (n: number) => (n + 3) & ~3;

export function pack(arrays: Arrays, meta: unknown): Uint8Array {
	let at = 0;
	const entries = Object.entries(arrays).map(([name, a]): Entry => {
		const e = { name, kind: a.constructor.name as Kind, at, length: a.length };
		at = align(at + a.byteLength);
		return e;
	});
	const head = new TextEncoder().encode(JSON.stringify({ meta, arrays: entries } satisfies Head));
	const start = align(4 + head.length);
	const out = new Uint8Array(start + at);
	new DataView(out.buffer).setUint32(0, head.length, true);
	out.set(head, 4);
	entries.forEach((e) => {
		const a = arrays[e.name]!;
		out.set(new Uint8Array(a.buffer, a.byteOffset, a.byteLength), start + e.at);
	});
	return out;
}

export function unpack<M>(bytes: ArrayBuffer): { meta: M; arrays: Arrays } {
	const size = new DataView(bytes).getUint32(0, true);
	const head = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 4, size))) as Head;
	const start = align(4 + size);
	const arrays: Arrays = {};
	for (const { name, kind, at, length } of head.arrays) {
		const Kind = KINDS[kind];
		const from = start + at;
		// Each its own memory: one small list that is kept would else keep the whole file.
		arrays[name] = new Kind(bytes.slice(from, from + length * Kind.BYTES_PER_ELEMENT));
	}
	return { meta: head.meta as M, arrays };
}

type Chunk = Uint8Array<ArrayBuffer>;
/** Hands on a file as it arrives; undefined when there is no more. */
type Next = () => Promise<Chunk | undefined>;

function reading(from: ReadableStream<Chunk> | null): Next {
	const reader = from?.getReader();
	return async () => (await reader?.read())?.value;
}

/** Lays every array straight into memory of its own. The whole file, unpacked, never lies there as
 * well: the rivers alone would be 37 MB twice, and a phone unpacks six files at a time. */
async function pour<M>(next: Next): Promise<{ meta: M; arrays: Arrays }> {
	let chunk: Chunk | undefined = new Uint8Array(0);
	let at = 0;
	/** Passes over so many bytes, or writes them down. */
	const take = async (many: number, into?: Uint8Array): Promise<void> => {
		for (let done = 0; done < many; ) {
			while (chunk && !chunk.length) chunk = await next();
			if (!chunk) throw new Error('the file ends too early');
			const part = chunk.subarray(0, many - done);
			into?.set(part, done);
			chunk = chunk.subarray(part.length);
			done += part.length;
			at += part.length;
		}
	};
	const word = new Uint8Array(4);
	await take(4, word);
	const size = new DataView(word.buffer).getUint32(0, true);
	// Some hosts answer a wrong address with a page; its first letters are a very large number.
	if (size > LONGEST) throw new Error('this is no file of the city');
	const text = new Uint8Array(size);
	await take(size, text);
	const head = JSON.parse(new TextDecoder().decode(text)) as Head;
	const start = align(4 + size);
	const arrays: Arrays = {};
	for (const { name, kind, at: from, length } of head.arrays) {
		const made = new KINDS[kind](length);
		await take(start + from - at);
		await take(made.byteLength, new Uint8Array(made.buffer));
		arrays[name] = made;
	}
	while (chunk) chunk = await next();
	return { meta: head.meta as M, arrays };
}
/** Bytes of the longest head there may be. */
const LONGEST = 1 << 26;

/** Downloads and unpacks one container; some hosts unzip it on the way, so look before you do. */
export async function load<M>(url: string): Promise<{ meta: M; arrays: Arrays }> {
	const res = await fetch(url);
	if (!res.ok) throw new Error(`${url} answered ${res.status}`);
	const next = reading(res.body);
	let first = await next();
	while (first && first.length < 2) {
		const more = await next();
		if (!more) break;
		first = new Uint8Array([...first, ...more]);
	}
	const again: Next = async () => {
		const chunk = first;
		first = undefined;
		return chunk ?? next();
	};
	if (first?.[0] !== 0x1f || first[1] !== 0x8b) return pour<M>(again);
	const packed = new ReadableStream<Chunk>({
		async pull(to) {
			const chunk = await again();
			if (chunk) to.enqueue(chunk);
			else to.close();
		}
	});
	return pour<M>(reading(packed.pipeThrough(new DecompressionStream('gzip'))));
}
