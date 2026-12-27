// What a phone is given to carry: smaller pictures that still look the same from where they are
// seen, and a city that knows from the start that it stands on a small machine.
import { expect, test } from 'bun:test';
import {
	BufferAttribute,
	BufferGeometry,
	Group,
	Mesh,
	CanvasTexture,
	DataArrayTexture,
	DataTexture,
	LinearFilter,
	LinearMipmapLinearFilter
} from 'three';
import { carry, FULL, LIGHT, lighten } from '../engine/render/carry';
import { settle } from '../engine/render/once';
import { signs } from '../engine/facades/goods/atlas';
import { slim } from '../engine/render/slim';
import { lighter } from '../ui/stay/picked';
import { opens, weightOf } from '../ui/stay/ladder';
import { eraseMark, readKept, readMark, Trial, writeKept } from '../ui/stay/trial';

const run = (work: Iterable<unknown>) => {
	let steps = 0;
	for (const _ of work) steps++;
	return steps;
};
const painted = (side: number, depth: number, channels: number) =>
	Uint8Array.from({ length: side * side * depth * channels }, (_, i) => (i * 7919) % 251);
const mean = (data: Uint8Array) => data.reduce((a, b) => a + b, 0) / data.length;

function picture(side: number, depth = 0) {
	const data = painted(side, depth || 1, 4);
	const t = depth
		? new DataArrayTexture(data, side, side, depth)
		: new DataTexture(data, side, side);
	t.minFilter = LinearMipmapLinearFilter;
	t.magFilter = LinearFilter;
	t.generateMipmaps = true;
	t.needsUpdate = true;
	return t;
}

test('a picture that is too large for a phone becomes its own smaller copy', () => {
	const flat = picture(64);
	const before = mean(flat.image.data as Uint8Array);
	run(slim(flat, 16));
	expect([flat.image.width, flat.image.height]).toEqual([16, 16]);
	expect(flat.image.data).toHaveLength(16 * 16 * 4);
	expect(Math.abs(mean(flat.image.data as Uint8Array) - before)).toBeLessThan(0.6);
	const layers = picture(32, 5);
	const third = mean((layers.image.data as Uint8Array).subarray(2 * 32 * 32 * 4, 3 * 32 * 32 * 4));
	const steps = run(slim(layers, 16));
	expect(layers.image).toMatchObject({ width: 16, height: 16, depth: 5 });
	const now = (layers.image.data as Uint8Array).subarray(2 * 16 * 16 * 4, 3 * 16 * 16 * 4);
	expect(Math.abs(mean(now) - third)).toBeLessThan(0.6);
	// The running picture gets its turn between two layers.
	expect(steps).toBeGreaterThanOrEqual(5);
});

test('each channel keeps to itself, and light is averaged as light', () => {
	const t = new DataTexture(new Uint8Array([0, 10, 20, 255, 200, 30, 40, 255]), 2, 1);
	const wide = picture(2);
	wide.image.data = new Uint8Array(
		[...[0, 9, 0, 255], ...[0, 9, 0, 255]].concat([...[255, 9, 0, 255], ...[255, 9, 0, 255]])
	);
	run(slim(wide, 1));
	expect([...(wide.image.data as Uint8Array)]).toEqual([128, 9, 0, 255]);
	wide.dispose();
	// Half black and half white looks like 188 on a screen, not like 128.
	const shown = picture(2);
	shown.colorSpace = 'srgb';
	shown.image.data = new Uint8Array(16).fill(255);
	shown.image.data.set([0, 0, 0, 255, 0, 0, 0, 255]);
	run(slim(shown, 1));
	expect(Math.abs((shown.image.data as Uint8Array)[0]! - 188)).toBeLessThan(2);
	expect((shown.image.data as Uint8Array)[3]).toBe(255);
	t.dispose();
});

test('a sheet of signs is halved once; live boards and shop windows stay as they are', () => {
	const page = globalThis as { document?: unknown };
	const before = page.document;
	const drawn: unknown[][] = [];
	const canvas = (width: number, height: number) => ({
		...{ width, height },
		getContext: () => ({ drawImage: (...how: unknown[]) => void drawn.push(how) })
	});
	page.document = { createElement: () => canvas(300, 150) };
	const sheet = (width: number, height: number) =>
		new CanvasTexture(canvas(width, height) as unknown as HTMLCanvasElement);
	const [signs, board, shops] = [sheet(2048, 1024), sheet(1024, 488), sheet(2048, 2048)];
	shops.premultiplyAlpha = true;
	const was = signs.image;
	for (const t of [signs, board, shops]) run(slim(t, 256));
	page.document = before;
	expect([signs.image.width, signs.image.height]).toEqual([1024, 512]);
	expect(drawn).toEqual([[was, 0, 0, 1024, 512]]);
	expect(signs.version).toBe(2);
	expect([board.image.width, shops.image.width]).toEqual([1024, 2048]);
	expect([board.version, shops.version]).toEqual([1, 1]);
});

test('the shop windows are drawn half as large on a phone, and a name is as wide as before', () => {
	const page = globalThis as { document?: unknown };
	const before = page.document;
	const nothing = () => new Proxy({}, { get: () => () => ({ width: 100, addColorStop() {} }) });
	const greys: number[][] = [];
	const pen = () => {
		// How much larger or smaller the pen draws, and what it goes back to.
		const by = [1];
		const does: Record<string, (...how: number[]) => void> = {
			save: () => void by.push(by.at(-1)!),
			restore: () => void by.pop(),
			scale: (times) => void by.push(by.pop()! * times!),
			fillRect: (...box) => {
				if (box[2] === 4 && box[3] === 4) greys.push(box.map((v) => v * by.at(-1)!));
			}
		};
		return new Proxy({} as Record<string, unknown>, {
			get: (kept, name: string) =>
				does[name] ?? kept[name] ?? (nothing() as Record<string, unknown>)[name],
			set: (kept, name: string, value) => {
				kept[name] = value;
				return true;
			}
		});
	};
	const sizes: number[] = [];
	page.document = {
		createElement: () => {
			const own = pen();
			return { width: 0, height: 0, getContext: () => own };
		}
	};
	try {
		for (const light of [false, true]) {
			lighten(light);
			greys.length = 0;
			const { width } = signs().image as HTMLCanvasElement;
			sizes.push(width);
			// The pixel the shader reads for each name, as nameWide in goods/atlas.ts counts it.
			for (const [i, [x, y, wide, high]] of greys.entries()) {
				const [column, row] = [i % 4, Math.floor(i / 4)];
				const at = [column * 512 + 1, 2046 - row * 64].map((v) => Math.floor((v * width) / 2048));
				const down = width - 1 - at[1]!;
				expect([i, at[0]! >= x!, at[0]! < x! + wide!]).toEqual([i, true, true]);
				expect([i, down >= y!, down < y! + high!]).toEqual([i, true, true]);
			}
			expect(greys.length).toBeGreaterThan(20);
		}
	} finally {
		lighten(false);
		page.document = before;
	}
	expect(sizes).toEqual([2048, 1024]);
});

test('on a phone a shape that stands still tells its directions in four bytes', () => {
	const directions = new Float32Array(6000);
	for (let i = 0; i < 2000; i++) {
		const [a, y] = [i * 0.7, Math.sin(i)];
		const flat = Math.sqrt(1 - y * y);
		directions.set([Math.cos(a) * flat, y, Math.sin(a) * flat], i * 3);
	}
	const shape = (normal: Float32Array) =>
		new BufferGeometry()
			.setAttribute('position', new BufferAttribute(directions.slice(), 3))
			.setAttribute('normal', new BufferAttribute(normal, 3));
	const [whole, light, odd] = [
		shape(directions),
		shape(directions),
		shape(directions.map((v) => v * 9))
	];
	settle(new Mesh(whole));
	expect(whole.attributes.normal!.array).toBeInstanceOf(Float32Array);
	lighten(true);
	settle(new Group().add(new Mesh(light), new Mesh(odd)));
	lighten(false);
	const { normal, position } = light.attributes as Record<string, BufferAttribute>;
	expect([normal!.array.byteLength, normal!.count, normal!.normalized]).toEqual([8000, 2000, true]);
	expect(position!.array).toBeInstanceOf(Float32Array);
	const worst = directions.reduce(
		(most, v, i) => Math.max(most, Math.abs(normal!.getComponent(Math.floor(i / 3), i % 3) - v)),
		0
	);
	expect(worst).toBeLessThan(0.0045);
	// Numbers that are no directions are left alone.
	expect(odd.attributes.normal!.array).toBeInstanceOf(Float32Array);
});

test('tables of numbers, small pictures and what is on the card already stay as they are', () => {
	const table = new DataTexture(painted(64, 1, 4), 64, 64);
	const small = picture(16);
	const gone = picture(64);
	gone.image.data = null as never;
	for (const [t, side] of [
		[table, 64],
		[small, 16],
		[gone, 64]
	] as const) {
		const { version } = t;
		run(slim(t, 16));
		expect([t.image.width, t.version]).toEqual([side, version]);
	}
	const kept = picture(64);
	kept.userData.exact = true;
	run(slim(kept, 16));
	expect(kept.image.width).toBe(64);
});

test('a small machine is told once, before anything is built, and every number is lower', () => {
	expect(carry).toEqual(FULL);
	lighten(true);
	expect(carry).toEqual(LIGHT);
	// Each step down the ladder asks for less of everything.
	const steps = [undefined, 'pocket', 'bare'] as const;
	const rungs = steps.map((rung) => {
		lighten(true, rung);
		return { ...carry };
	});
	for (const key of Object.keys(FULL) as (keyof typeof FULL)[]) {
		const [light, pocket, bare] = rungs.map((it) => it[key]) as [number, number, number];
		expect([key, pocket <= light, bare <= pocket]).toEqual([key, true, true]);
	}
	for (const key of Object.keys(FULL) as (keyof typeof FULL)[])
		expect([key, LIGHT[key] < FULL[key]]).toEqual([key, true]);
	lighten(false);
	expect(carry).toEqual(FULL);
});

test('a phone begins light by itself, and only whoever asks for more gets it', () => {
	const files = { terrain: 'a' } as never as Parameters<typeof lighter>[0];
	expect(lighter(files, 'auto', true).light).toBe(true);
	expect(lighter(files, 'lite', false).light).toBe(true);
	expect(lighter(files, 'auto', false).light).toBeUndefined();
	expect(lighter(files, 'high', true).light).toBeUndefined();
});

test('a finer picture that a phone does not survive is not tried for ever', () => {
	const shelf = new Map<string, string>();
	const kept = {
		getItem: (k: string) => shelf.get(k) ?? null,
		setItem: (k: string, v: string) => void shelf.set(k, v),
		removeItem: (k: string) => void shelf.delete(k)
	} as unknown as Storage;
	const page = new EventTarget();
	/** One visit; without `leave` the page is thrown out, and nobody takes the mark away. */
	const visit = (
		picked: 'high' | 'balanced' | 'auto',
		leave?: (trial: Trial) => void,
		once?: 'full'
	) => {
		const {
			rung,
			kept: next,
			late
		} = opens(
			weightOf(picked, 'phone'),
			{ ...readKept([kept]), ...(once ? { once } : {}) },
			readMark([kept])
		);
		eraseMark([kept]);
		writeKept([kept], next);
		const mark = { rung, when: 'while opening it', screen: '', after: 0, late };
		const seen = Object.assign(new EventTarget(), { hidden: false });
		leave?.(new Trial([kept], mark, page, seen));
		if (!leave) new Trial([kept], mark, page, seen);
		return rung;
	};
	const quit = () => void page.dispatchEvent(new Event('pagehide'));
	expect(visit('high', (trial) => trial.ends())).toBe('full');
	expect(visit('high')).toBe('full');
	// It was thrown out: light again, and it stays so until a hand asks once more.
	expect(visit('high', quit)).toBe('pocket');
	expect(visit('high', quit)).toBe('pocket');
	expect(visit('high', (trial) => trial.ends(), 'full')).toBe('full');
	// Somebody who leaves while it still opens has seen no fault.
	expect(visit('auto', quit)).toBe('pocket');
	expect(readMark([kept])).toBeNull();
	expect(opens('full', {}, readMark([undefined])).rung).toBe('full');
});
