// The photographed surfaces: every one has its pictures, a licence we may use, the size it says,
// no seam, even light and the average colour of the real thing, and all of them fit the budget.
import { expect, test } from 'bun:test';
import { PhotonImage } from '@cf-wasm/photon/node';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { Color, MeshStandardMaterial, ShaderLib } from 'three';
import { FILE } from '../bake/materials/recipes';
import { unpack } from '../city/pack';
import { cardBytes, kindFor, loadPhotos, photos } from '../engine/materials/arrays';
import { eac, etc } from '../engine/materials/etc';
import { material, PHOTO_GLSL } from '../engine/materials';
import {
	DEPTH_SIDE,
	PICTURES,
	LOOKS,
	lookOf,
	NAMES,
	SIDE,
	type MaterialName
} from '../engine/materials/names';
import { block1, block4, halve, squeeze } from '../engine/materials/squeeze';
import { workerText } from '../engine/materials/worker';

// The photographs are the pattern the grown surfaces are held to. Where they are not kept, the grown
// ones have to pass the same tests; only the licence lines fall away, for they need none.
const at = (file: string) => new URL(`../assets/materials/${file}`, import.meta.url).pathname;
const photographed = process.env.PACK !== 'grown' && existsSync(FILE);
const path = photographed ? FILE : at('grown.bin');
const origins = photographed ? readFileSync(at('ORIGINS.md'), 'utf8') : '';
const { arrays } = unpack(new Uint8Array(readFileSync(path)).buffer);

type Picture = { side: number; at: (x: number, y: number, channel: number) => number };
async function picture(name: string): Promise<Picture> {
	// Bun reads WebP as browsers do; photon alone smooths some of these files too much.
	const png = await new Bun.Image(arrays[name] as Uint8Array).png().bytes();
	const image = PhotonImage.new_from_byteslice(png);
	const [side, pixels] = [image.get_width(), image.get_raw_pixels()];
	image.free();
	return { side, at: (x, y, c) => pixels[((y % side) * side + (x % side)) * 4 + c]! };
}
const [colours, maps] = [new Map<string, Picture>(), new Map<string, Picture[]>()];
for (const n of NAMES) {
	colours.set(n, await picture(`${n}.colour`));
	maps.set(n, await Promise.all(PICTURES.slice(1).map((p) => picture(`${n}.${p}`))));
}
const linear = (v: number) => new Color().setRGB(v / 255, 0, 0, 'srgb').r;
const each = (run: (name: MaterialName) => string | undefined) =>
	NAMES.map((n) => run(n)).filter((fault) => fault !== undefined);

test('there are about 28 materials, each with its pictures at full size', () => {
	expect(NAMES.length).toBeGreaterThanOrEqual(28);
	expect(
		each((n) => {
			const sides = [colours.get(n)!, ...maps.get(n)!].map((p) => p.side);
			const whole = sides.every((s, i) => s === SIDE || (i > 0 && s === DEPTH_SIDE));
			return whole ? undefined : `${n}: ${sides}`;
		})
	).toEqual([]);
});

test.if(photographed)(
	'each has a line of origin with a licence that lets us use it, and its size in metres',
	() => {
		expect(
			each((n) => {
				// The repo's formatter pads the columns, so the name is looked for and not its spaces.
				const line = origins.split('\n').find((l) => l.split('|')[1]?.trim() === n);
				if (!line) return `${n}: no line`;
				if (!/CC0 1\.0|public domain|grown here/i.test(line)) return `${n}: no licence`;
				if (!/https:\/\//.test(line) && !/grown here/.test(line)) return `${n}: no source`;
				return line.includes(`${lookOf(n).metres} m`) ? undefined : `${n}: no size`;
			})
		).toEqual([]);
	}
);

test('the average colour is the one of the real surface', () => {
	expect(
		each((n) => {
			const p = colours.get(n)!;
			const sum = [0, 0, 0];
			for (let y = 0; y < SIDE; y += 3)
				for (let x = 0; x < SIDE; x += 3)
					for (const c of [0, 1, 2]) sum[c]! += linear(p.at(x, y, c));
			const mean = new Color(
				...(sum.map((s) => s / Math.ceil(SIDE / 3) ** 2) as [number, number, number])
			);
			const [is, should] = [mean.getHex(), LOOKS[n].colour].map((h) => [
				h >> 16,
				(h >> 8) & 255,
				h & 255
			]);
			const off = Math.max(...is!.map((v, i) => Math.abs(v - should![i]!)));
			return off <= 4 ? undefined : `${n}: ${mean.getHexString()}, ${off} off`;
		})
	).toEqual([]);
});

/** The share of a course by which the deepest line lies beside the place where courses are cut. */
function offTheJoint(p: Picture, across: boolean, courses: number, line: number): number {
	const step = p.side / courses;
	const mean = (at: number) => {
		let sum = 0;
		const i = (Math.round(at) + p.side) % p.side;
		for (let k = 0; k < p.side; k += 2) sum += across ? p.at(i, k, 1) : p.at(k, i, 1);
		return sum;
	};
	let [best, low] = [0, Infinity];
	for (let d = -0.4 * step; d <= 0.4 * step; d++) {
		const here = mean(line * step + d);
		if (here < low) [best, low] = [Math.abs(d) / step, here];
	}
	return best;
}

test('courses and boards that are moved on their own are cut along their joints', () => {
	expect(
		each((n) => {
			const [x, y] = lookOf(n).jump ?? [1, 1];
			if (Math.min(x, y) > 0.01 || Math.max(x, y) < 0.01) return undefined;
			const across = x > y;
			const courses = Math.round(1 / Math.max(x, y));
			const read = [colours.get(n)!, maps.get(n)![3]!];
			const off = Array.from({ length: courses }, (_, i) =>
				Math.min(...read.map((p) => offTheJoint(p, across, courses, i)))
			);
			return Math.max(...off) < 0.15 ? undefined : `${n}: ${off.map((o) => o.toFixed(2))}`;
		})
	).toEqual([]);
	const loose = NAMES.filter((n) => Math.min(...(lookOf(n).jump ?? [1])) < 0.01);
	// Beside a round end the tile below shows, so it has to be cut along the arc, not along the row.
	expect(lookOf('tiles').round).toBeCloseTo(0.24);
	expect(PHOTO_GLSL).toContain('photoRound[layer]');
	expect(loose).toContain('brick');
	expect(loose).toContain('floorboards');
});

/** How hard the picture breaks where it meets itself, against the hardest line inside: a joint may
 * lie on the edge, but nothing worse than a joint. The eye finds a seam by a step that keeps its
 * direction for a while, so steps are summed with their sign over 32 pixels; the grain of the
 * packing falls out, and less than one step of brightness nobody sees. */
function seam(p: Picture, channel: number): number {
	const { side } = p;
	const step = (across: boolean, i: number) => {
		let sum = 0;
		for (let j = 0; j < side; j += 32) {
			let run = 0;
			for (let k = j; k < j + 32; k++)
				run += across
					? p.at(i, k, channel) - p.at(i + 1, k, channel)
					: p.at(k, i, channel) - p.at(k, i + 1, channel);
			sum += Math.abs(run);
		}
		return sum / side;
	};
	return Math.max(
		...[true, false].map((across) => {
			const inside: number[] = [];
			for (let i = 0; i < side - 1; i += 3) inside.push(step(across, i));
			return step(across, side - 1) / (Math.max(...inside) + 1);
		})
	);
}

test('no seam shows where a picture meets itself', () => {
	expect(
		each((n) => {
			const worst = Math.max(...[colours.get(n)!, ...maps.get(n)!].map((p) => seam(p, 1)));
			return worst < 1.25 ? undefined : `${n}: ${worst.toFixed(2)}`;
		})
	).toEqual([]);
});

test('the light in a photograph is even, so no corner of it is told from the others', () => {
	expect(
		each((n) => {
			const p = colours.get(n)!;
			const parts = Array<number>(16).fill(0);
			for (let y = 0; y < SIDE; y += 4)
				for (let x = 0; x < SIDE; x += 4)
					parts[Math.floor(y / 256) * 4 + Math.floor(x / 256)]! += p.at(x, y, 1);
			const mean = parts.reduce((a, b) => a + b) / 16;
			const off = Math.max(...parts.map((v) => Math.abs(v / mean - 1)));
			return off < 0.12 ? undefined : `${n}: ${(off * 100).toFixed(0)}%`;
		})
	).toEqual([]);
});

test('they stay under 12 MB to download and 120 MB on the card', () => {
	expect(existsSync(path)).toBe(true);
	expect(statSync(path).size).toBeLessThan(12e6);
	expect(cardBytes('blocks')).toBeLessThan(120e6);
	expect(cardBytes('plain')).toBeLessThan(120e6);
	expect(SIDE / DEPTH_SIDE).toBe(2);
});

test('squeezed blocks give back what went in', () => {
	const flat = new Uint8Array(64);
	for (let i = 0; i < 16; i++) flat.set([40 + i * 8, 60 + i * 6, 30 + i * 4, i * 17], i * 4);
	const out = new Uint8Array(16);
	block4(flat, 3, 0, 0, 4, out, 0);
	block1(flat, 0, 0, 4, out, 8);
	const [a, b] = [out[0]!, out[1]!];
	let bits = 0n;
	for (let i = 0; i < 6; i++) bits |= BigInt(out[2 + i]!) << BigInt(8 * i);
	for (let i = 0; i < 16; i++) {
		const code = Number((bits >> BigInt(3 * i)) & 7n);
		const value = code === 0 ? a : code === 1 ? b : ((8 - code) * a + (code - 1) * b) / 7;
		expect(Math.abs(value - i * 17)).toBeLessThan(19);
	}
	const end = (at: number) => {
		const v = out[at]! | (out[at + 1]! << 8);
		return [((v >> 11) * 255) / 31, (((v >> 5) & 63) * 255) / 63, ((v & 31) * 255) / 31];
	};
	const [from, to] = [end(8), end(10)];
	for (let i = 0; i < 16; i++) {
		const code = (out[12 + (i >> 2)]! >> ((i & 3) * 2)) & 3;
		const t = [0, 1, 1 / 3, 2 / 3][code]!;
		for (const c of [0, 1, 2])
			expect(Math.abs(from[c]! + (to[c]! - from[c]!) * t - flat[i * 4 + c]!)).toBeLessThan(24);
	}
});

/** Reads such blocks as the OpenGL ES 3.0 specification says, appendix C. */
const LADDERS = [
	...[
		[-3, -6, -9, -15, 2, 5, 8, 14],
		[-3, -7, -10, -13, 2, 6, 9, 12]
	],
	...[
		[-1, -2, -3, -10, 0, 1, 2, 9],
		[-3, -5, -7, -9, 2, 4, 6, 8]
	]
];
const byte = (v: number) => Math.max(0, Math.min(255, v));
function readEac(b: Uint8Array, x: number, y: number): number {
	const ladder = LADDERS[{ 0: 0, 1: 1, 13: 2, 15: 3 }[b[1]! & 15]!]!;
	const bits = b.slice(2).reduce((all, v) => (all << 8n) | BigInt(v), 0n);
	const code = Number((bits >> BigInt(45 - 3 * (x * 4 + y))) & 7n);
	return byte(b[0]! + ladder[code]! * (b[1]! >> 4));
}
function readEtc(b: Uint8Array, x: number, y: number): number[] {
	const steps = [2, 8, 5, 17, 9, 29, 13, 42, 18, 60, 24, 80, 33, 106, 47, 183];
	const second = b[3]! & 1 ? y > 1 : x > 1;
	const step = (b[3]! >> (second ? 2 : 5)) & 7;
	const k = x * 4 + y;
	const big = (((b[6]! << 8) | b[7]!) >> k) & 1;
	const dark = (((b[4]! << 8) | b[5]!) >> k) & 1;
	const light = steps[step * 2 + big]! * (dark ? -1 : 1);
	return [0, 1, 2].map((c) => {
		const v = b[c]!;
		if (!(b[3]! & 2)) return byte((second ? v & 15 : v >> 4) * 17 + light);
		const five = (v >> 3) + (second ? ((v & 7) ^ 4) - 4 : 0);
		// Past its ends the format means something else altogether.
		expect(five >= 0 && five < 32).toBe(true);
		return byte(((five << 3) | (five >> 2)) + light);
	});
}

test("a phone's blocks give back what went in, side by side with those of a computer", () => {
	const side = 8;
	const wild = Uint8Array.from({ length: side * side * 4 }, (_, i) => {
		const [x, y, c] = [(i >> 2) % side, i >> 5, i & 3];
		return byte(120 + x * 9 - y * 6 + c * 12 + ((i * 7919) % 13));
	});
	let [colour, grey] = [0, 0];
	for (let by = 0; by < side; by += 4)
		for (let bx = 0; bx < side; bx += 4) {
			const [a, b] = [new Uint8Array(8), new Uint8Array(8)];
			etc(wild, bx, by, side, a, 0);
			eac(wild, 3, bx, by, side, b, 0);
			for (let y = 0; y < 4; y++)
				for (let x = 0; x < 4; x++) {
					const at = ((by + y) * side + bx + x) * 4;
					readEtc(a, x, y).forEach((v, c) => (colour += (v - wild[at + c]!) ** 2));
					grey += (readEac(b, x, y) - wild[at + 3]!) ** 2;
				}
		}
	expect(Math.sqrt(colour / (side * side * 3))).toBeLessThan(9);
	expect(Math.sqrt(grey / (side * side))).toBeLessThan(3.5);
	// One plain colour stays that colour, near enough.
	const flat = new Uint8Array(64).map((_, i) => [200, 90, 40, 77][i & 3]!);
	const out = new Uint8Array(16);
	eac(flat, 3, 0, 0, 4, out, 0);
	etc(flat, 0, 0, 4, out, 8);
	expect(readEac(out.subarray(0, 8), 2, 1)).toBe(77);
	readEtc(out.subarray(8), 1, 3).forEach((v, c) => expect(Math.abs(v - flat[c]!)).toBeLessThan(7));
});

test('each card gets the blocks it can read, and a phone smaller ones', () => {
	expect(kindFor(() => true)).toBe('blocks');
	expect(kindFor((name) => name.endsWith('_etc'))).toBe('small');
	expect(kindFor(() => false)).toBe('plain');
	expect(cardBytes('small', 512)).toBeLessThan(25e6);
	expect(cardBytes('small', 512)).toBe(cardBytes('blocks', 512));
});

test('the worker needs nothing but its own text', () => {
	const read = new Function('onmessage', 'postMessage', `${workerText()}\nreturn tools;`);
	const tools = read() as { squeeze: typeof squeeze };
	const bytes = Uint8Array.from({ length: 256 }, (_, i) => (i * 37) & 255);
	const full = { side: 8, photo: bytes, lean: bytes.slice().reverse() };
	expect(tools.squeeze(full, tools as never)).toEqual(squeeze(full, { halve, block1, block4 }));
	const small = read() as Record<'etc' | 'eac' | 'squeeze', never>;
	const theirs = { ...small, block1: small.etc, block4: small.eac } as never;
	expect(tools.squeeze(full, theirs)).toEqual(squeeze(full, { halve, block1: etc, block4: eac }));
});

test('half the size keeps the light, and bumps that vanish leave the surface duller', () => {
	const photo = new Uint8Array(4 * 4 * 4);
	const lean = new Uint8Array(4 * 4 * 4);
	for (let i = 0; i < 16; i++) {
		photo.set(i % 2 ? [255, 255, 255, 64] : [0, 0, 0, 64], i * 4);
		lean.set(i % 2 ? [200, 128, 0, 255] : [56, 128, 0, 255], i * 4);
	}
	const small = halve({ photo, lean, side: 4 });
	expect(small.side).toBe(2);
	expect(small.photo[0]).toBeGreaterThan(184);
	expect(small.photo[0]).toBeLessThan(192);
	expect(small.lean[0]).toBe(128);
	expect(small.photo[3]).toBeGreaterThan(80);
});

test('a page in place of the file is named as such, and the averages stay', async () => {
	const [ask, warn] = [globalThis.fetch, console.warn];
	const said: unknown[] = [];
	console.warn = (...words) => void said.push(words.join(' '));
	const page = { headers: { 'content-type': 'text/html' } };
	globalThis.fetch = (async () => new Response('<!doctype html>', page)) as never;
	await loadPhotos({ extensions: { has: () => true } } as never, '/away/photos.bin');
	[globalThis.fetch, console.warn] = [ask, warn];
	expect(said.join()).toContain('/away/photos.bin is not there');
	expect(photos.uShown.value.every((v) => v === 0)).toBe(true);
});

test('a part gets a material by name, in its average colour until the pictures are there', () => {
	for (const name of NAMES) {
		const m = material(name);
		expect(m).toBeInstanceOf(MeshStandardMaterial);
		expect(m.color.getHex()).toBe(LOOKS[name].colour);
	}
	expect(material('plaster', { colour: 0xd9b264 }).color.getHex()).toBe(0xd9b264);
	expect(material('velvet').customProgramCacheKey()).toContain('velvet');
	const keys = (['brick', 'plaster', 'lawn'] as const).map((n) =>
		material(n).customProgramCacheKey()
	);
	expect(new Set(keys).size).toBeLessThanOrEqual(2);
});

test('the shader finds every place it hooks into', () => {
	for (const options of [{}, { map: 'uv' }, { deep: true }, { turn: true }] as const) {
		const m = material('brick', options);
		const shader = {
			vertexShader: ShaderLib.standard.vertexShader,
			fragmentShader: ShaderLib.standard.fragmentShader,
			uniforms: {} as Record<string, unknown>
		};
		m.onBeforeCompile(shader as never, undefined as never);
		expect(shader.vertexShader).toContain('vPhotoAt');
		for (const word of ['cityPhoto(', 'photo.rough', 'photo.lean', 'vPhotoAt'])
			expect(shader.fragmentShader).toContain(word);
		for (const name of ['uPhoto', 'uRelief', 'uMean', 'uShown', 'uLayer', 'uWet'])
			expect(shader.uniforms).toHaveProperty(name);
	}
});
