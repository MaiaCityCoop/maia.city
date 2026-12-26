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
	for (const e of head.arrays) arrays[e.name] = new KINDS[e.kind](bytes, start + e.at, e.length);
	return { meta: head.meta as M, arrays };
}

/** Downloads and unpacks one gzipped container. */
export async function load<M>(url: string): Promise<{ meta: M; arrays: Arrays }> {
	const res = await fetch(url);
	if (!res.ok || !res.body) throw new Error(`${url} answered ${res.status}`);
	const plain = res.body.pipeThrough(new DecompressionStream('gzip'));
	return unpack<M>(await new Response(plain).arrayBuffer());
}
