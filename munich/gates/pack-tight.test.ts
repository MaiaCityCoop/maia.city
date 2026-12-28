// The big files of the city come packed by what changes from one number to the next. Whoever reads
// them has to get every number back, whether from the disk or as they arrive.
import { expect, test } from 'bun:test';
import { gunzipSync, gzipSync } from 'node:zlib';
import { backOf, tight } from '../bake/tight';
import { type Arrays, load, pack, unpack } from '../city/pack';

const ASSETS = new URL('../assets/', import.meta.url).pathname;
const N = 5000;
const made = <T extends { [i: number]: number }>(list: T, at: (i: number) => number): T => {
	for (let i = 0; i < N; i++) list[i] = at(i);
	return list;
};
const wild = (i: number) => Number(Bun.hash(String(i)) & 0xffffffffn);
const arrays: Arrays = {
	near: made(new Int32Array(N), (i) => (i % 2 ? -3e6 : 7e6) + Math.sin(i / 300) * 1e5),
	wild: made(new Int32Array(N), wild),
	round: made(new Uint16Array(N), (i) => 65000 + i * 3),
	below: made(new Int16Array(N), (i) => -32760 - i * 7),
	index: made(new Uint32Array(N), (i) => 4e9 + i),
	bytes: made(new Uint8Array(N), (i) => 250 + i),
	real: made(new Float32Array(N), (i) => Math.sin(i / 900) * 1e4),
	none: new Uint16Array(0)
};

const arrive = async (bytes: Uint8Array, piece: number) => {
	const body = new ReadableStream<Uint8Array>({
		start(to) {
			for (let i = 0; i < bytes.length; i += piece) to.enqueue(bytes.slice(i, i + piece));
			to.close();
		}
	});
	const [own, was] = [async () => new Response(body), globalThis.fetch];
	globalThis.fetch = Object.assign(own, { preconnect: was.preconnect });
	try {
		return await load('a file');
	} finally {
		globalThis.fetch = was;
	}
};

test('every number comes back, for each way to pack a list', async () => {
	for (const back of [0, 1, 2, 3, 4]) {
		const how = Object.fromEntries(
			Object.entries(arrays).map(([name, a]) => [name, a instanceof Float32Array ? 0 : back])
		);
		const file = pack(arrays, { back }, how);
		expect(unpack(file.slice().buffer)).toEqual({ meta: { back }, arrays });
		// In pieces that end in the middle of a number and of a list.
		expect(await arrive(file, 777)).toEqual({ meta: { back }, arrays });
		expect(await arrive(gzipSync(file), 777)).toEqual({ meta: { back }, arrays });
	}
});

test('a list is packed by its neighbours only where that is smaller', () => {
	const back = backOf(arrays);
	expect(back.near).toBe(2);
	expect(back).not.toHaveProperty('wild');
	expect(tight(arrays, {}).length).toBeLessThan(gzipSync(pack(arrays, {}), { level: 9 }).length);
});

test('the big files lie on the disk as small as they get', async () => {
	for (const name of ['ground', 'buildings', 'water', 'streets', 'props']) {
		const stored = new Uint8Array(await Bun.file(`${ASSETS}${name}.bin`).arrayBuffer());
		const { arrays, meta } = unpack(new Uint8Array(gunzipSync(stored)).buffer);
		const plain = gzipSync(pack(arrays, meta), { level: 9 }).length;
		console.log(`${name}: ${stored.length} bytes, ${plain} with its numbers as they are`);
		expect(stored.length).toBeLessThan(plain * 0.98);
	}
}, 60_000);
