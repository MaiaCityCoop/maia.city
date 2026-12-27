// What a phone has to hold while the city is being built: never a thing twice, never all of it at
// once, and no more pixels than it has room for.
import { expect, test } from 'bun:test';
import {
	BoxGeometry,
	CanvasTexture,
	Mesh,
	MeshBasicMaterial,
	Object3D,
	PerspectiveCamera,
	Scene
} from 'three';
import { load, pack, unpack } from '../city/pack';
import { Governor } from '../engine/governor';
import { layPieces } from '../engine/ground';
import { FIELD, LAYERS } from '../engine/ground/kinds';
import { layMeshes } from '../engine/ground/mesh';
import { paintPictures, pictures, SIDE } from '../engine/ground/pictures';
import { Layers } from '../engine/materials/arrays';
import { wideGreen } from '../engine/meadow/wide';
import { nothing } from '../engine/meadow/contract';
import { Ahead } from '../engine/render/ahead';
import { Arrival } from '../engine/render/arrival';
import { lighten } from '../engine/render/carry';
import { made } from '../engine/render/queue';
import { halved } from '../engine/render/slim';
import { bySteps } from '../film/weight/peak';

const GROUND = new URL('../assets/ground.bin', import.meta.url).href;

/** Answers every address with this, in pieces of a size that fits nothing. */
async function answered<T>(body: Uint8Array, then: (url: string) => Promise<T>): Promise<T> {
	const server = Bun.serve({
		port: 0,
		fetch: () => {
			let at = 0;
			return new Response(
				new ReadableStream({
					pull(to) {
						if (at >= body.length) return to.close();
						to.enqueue(body.slice(at, at + (at ? 1013 : 1)));
						at += at ? 1013 : 1;
					}
				})
			);
		}
	});
	try {
		return await then(server.url.href);
	} finally {
		server.stop(true);
	}
}

test('a file is laid down as it arrives, zipped or not, and says when it is not whole', async () => {
	const arrays = {
		bytes: Uint8Array.from({ length: 5001 }, (_, i) => i * 7),
		none: new Int16Array(0),
		floats: Float32Array.from({ length: 3000 }, (_, i) => i / 3)
	};
	const plain = pack(arrays, { name: 'Isar' });
	const known = unpack(plain.slice().buffer);
	expect(await answered(plain, load)).toEqual(known);
	expect(await answered(Bun.gzipSync(plain.slice()), load)).toEqual(known);
	const says = (body: Uint8Array) => answered(body, (url) => load(url).catch(String));
	expect(await says(plain.slice(0, 9000))).toContain('too early');
	expect(await says(new TextEncoder().encode('<!doctype html><p>Not here</p>'))).toContain('Error');
	expect(await says(new Uint8Array(0))).toContain('too early');
});

test('the paving of a phone is made small, and is the same as if it were made smaller', () => {
	const side = SIDE / 4;
	const [whole, small] = [pictures(), pictures(side)];
	expect(small.length).toBe(side * side * 4 * LAYERS.length);
	const each = SIDE * SIDE * 4;
	const last = LAYERS.length - 1;
	for (const i of [0, last])
		expect(
			Buffer.compare(
				small.subarray((i * each) / 16, ((i + 1) * each) / 16),
				halved(whole.subarray(i * each, (i + 1) * each), SIDE, SIDE, 2)
			)
		).toBe(0);
	const steps = paintPictures(side);
	for (let i = 0; i < last; i++) expect(steps.next().done).toBe(false);
}, 120_000);

test('a phone keeps the plan of the kerbs once and not twice', () => {
	const arrays = { ...NOTHING, field: new Uint8Array(FIELD.size ** 2 * 4) };
	try {
		lighten(true);
		made(layPieces(arrays, () => 0));
	} finally {
		lighten(false);
	}
	expect('field' in arrays).toBe(false);
}, 120_000);
/** Ground without a single piece. */
const NOTHING = Object.fromEntries(
	['pieces', 'xz', 'index', 'kinds', 'lift', 'turn', 'stepCells', 'stepXZ', 'stepLift'].map(
		(name) => [name, new Uint8Array(0)]
	)
);

test('the ground is laid block by block, and a lawn keeps no corners of its own', async () => {
	const { arrays } = await load(GROUND);
	const flat = () => 0;
	const work = layMeshes(arrays, flat, new MeshBasicMaterial());
	let blocks = 0;
	for (; !work.next().done; blocks++);
	const shapes = made(layMeshes(arrays, flat, new MeshBasicMaterial()));
	let [all, most] = [0, 0];
	shapes.traverse((o) => {
		if (!(o instanceof Mesh)) return;
		const { count } = o.geometry.attributes.position!;
		all += count;
		most = Math.max(most, count);
	});
	expect(blocks).toBeGreaterThan(80);
	// What lies in memory only while a block is laid is a small part of the whole.
	expect(most).toBeLessThan(all / 8);
	const before = arraysNow();
	const green = wideGreen(arrays);
	expect(green(700, 700, nothing()).edge).toBeGreaterThanOrEqual(-2);
	expect(arraysNow() - before).toBeLessThan(12e6);
}, 120_000);
const arraysNow = () => {
	Bun.gc(true);
	return process.memoryUsage().heapUsed;
};

test('no phone or tablet is asked for more pixels than it has room for', () => {
	for (const [wide, high] of [
		[440, 956],
		[1024, 1366],
		[956, 440]
	] as const)
		for (const asked of ['auto', 'high', 'balanced', 'lite'] as const) {
			const g = Governor.as(asked, 3, true, wide * high);
			for (let i = 0; i < 60 * 300; i++) g.frame(16);
			expect(wide * high * g.ratio ** 2).toBeLessThan(1.31e6);
			if (asked === 'auto') expect(g.quality).toBe('low');
		}
	// A computer is asked for what it always was.
	expect(Governor.as('auto', 2, false, 2560 * 1440).ratio).toBe(1.5);
});

test('the scales find the heaviest moment of every step', () => {
	const moments = [
		{ at: 1, page: 5, card: 1 },
		{ at: 2, page: 1, card: 9 },
		{ at: 5, page: 3, card: 3 }
	];
	const steps = [
		{ at: 0, name: 'sky' },
		{ at: 4, name: 'streets' },
		{ at: 6, name: 'nothing' }
	];
	expect(bySteps(moments, steps)).toEqual([
		{ name: 'sky', page: 1, card: 9, most: 10 },
		{ name: 'streets', page: 3, card: 3, most: 6 },
		{ name: 'nothing', page: 0, card: 0, most: 0 }
	]);
});

test('a surface waits in the page only until the card has it', () => {
	const row = new Layers(16);
	row.put(3, new Uint8Array(16).fill(3));
	row.put(5, new Uint8Array(16).fill(5));
	expect(row.bytes).toBe(32);
	// So three asks for the bytes of one layer.
	expect(row.subarray((3 * 16) / row.BYTES_PER_ELEMENT)).toEqual(new Uint8Array(16).fill(3));
	row.clear();
	expect(row.bytes).toBe(0);
});

test('a phone draws seldom while the city grows, and rests after every part', async () => {
	let now = 0;
	const growing = (light: boolean): Arrival => {
		lighten(light);
		const arrival = new Arrival(
			{ compile: async () => {}, send: () => [][Symbol.iterator]() },
			() => now
		);
		arrival.begin();
		return arrival;
	};
	/** Pieces of ten milliseconds that fit in after one picture. */
	const pieces = (arrival: Arrival): number => {
		let done = 0;
		const work = function* () {
			for (; ; now += 10, done++) yield;
		};
		arrival.queue.add(work());
		for (let i = 0; i < 3; i++) {
			done = 0;
			arrival.start();
			now += 5;
			arrival.step({} as never);
			now += 10;
		}
		arrival.end();
		return done;
	};
	try {
		expect(pieces(growing(false))).toBeLessThan(5);
		expect(pieces(growing(true))).toBeGreaterThan(30);
		const arrival = growing(true);
		const before = performance.now();
		const work = setInterval(() => arrival.queue.finish(), 1);
		expect(await arrival.turn(() => 'a part')).toBe('a part');
		clearInterval(work);
		expect(performance.now() - before).toBeGreaterThan(50);
		arrival.end();
	} finally {
		lighten(false);
	}
});

test('a phone builds the next part only when the last one lies on the card', async () => {
	const said: string[] = [];
	const part = (name: string) => Object.assign(new Object3D(), { name });
	const order = async (light: boolean): Promise<string> => {
		said.length = 0;
		lighten(light);
		const arrival = new Arrival({
			compile: () => Bun.sleep(20),
			*send(root) {
				said.push(`${root.name} goes`);
				yield;
			}
		});
		arrival.begin();
		const work = setInterval(() => arrival.queue.work(1), 1);
		for (const name of ['walls', 'towers', 'trees'])
			await arrival.turn(() => {
				said.push(`${name} built`);
				arrival.hide(part(name));
			});
		clearInterval(work);
		arrival.end();
		return said.join(', ');
	};
	try {
		expect(await order(true)).toBe(
			'walls built, walls goes, towers built, towers goes, trees built'
		);
		// Somebody at a computer waits for no card.
		expect(await order(false)).toBe('walls built, towers built, trees built');
	} finally {
		lighten(false);
	}
});

test('who is made ready twice has its signs halved once', () => {
	const page = globalThis as { document?: unknown };
	const before = page.document;
	const canvas = (width: number, height: number) => ({
		...{ width, height, getContext: () => ({ drawImage: () => {} }) }
	});
	const nothingDrawn = () => {};
	const renderer = {
		...{ properties: { get: () => ({}) }, getRenderTarget: () => null },
		...{ setRenderTarget: nothingDrawn, initTexture: nothingDrawn, render: nothingDrawn }
	};
	const map = new CanvasTexture(canvas(4096, 256) as unknown as HTMLCanvasElement);
	const wall = new Mesh(new BoxGeometry(), new MeshBasicMaterial({ map }));
	const ahead = new Ahead(renderer as never, new Scene(), new PerspectiveCamera(), new Scene());
	try {
		page.document = { createElement: () => canvas(0, 0) };
		lighten(true);
		for (let i = 0; i < 2; i++) for (let work = ahead.send(wall); !work.next().done; );
	} finally {
		lighten(false);
		page.document = before;
	}
	expect(map.image.width).toBe(2048);
});
