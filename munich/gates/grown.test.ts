// The grown surfaces: every material of the city has rules and a row of numbers, the same row always
// gives the same surface, it fits itself, and by its numbers it could be the photograph it replaces.
import { expect, setDefaultTimeout, test } from 'bun:test';
import { existsSync, statSync } from 'node:fs';
import { faults, TARGETS } from '../bake/materials/grown/limits';
import { measured, type Numbers } from '../bake/materials/grown/measure';
import { open } from '../bake/materials/grown/read';
import { grow, rowOf } from '../engine/materials/grown';
import { dice, Loom } from '../engine/materials/grown/field';
import { laid } from '../engine/materials/grown/layout';
import { cracked, drawn } from '../engine/materials/grown/marks';
import { colourOf } from '../engine/materials/grown/skin';
import { lookOf, type MaterialName, NAMES, SIDE } from '../engine/materials/names';
import type { Level } from '../engine/materials/squeeze';
import { outside } from '../plugs/limits';
import { surfaceSlot } from '../plugs/slots/surface';

// All 29 are unpacked and measured whole, which takes a while on a busy machine.
setDefaultTimeout(120_000);
const FILE = new URL('../assets/materials/grown.bin', import.meta.url).pathname;
const each = (run: (name: MaterialName) => string[]) =>
	NAMES.flatMap((n) => run(n).map((fault) => `${n}: ${fault}`));
const shelf = open(FILE);
const baked = new Map<MaterialName, Level>();
for (const name of NAMES) baked.set(name, await shelf(name));
const numbers = new Map<MaterialName, Numbers>(
	NAMES.map((n) => [n, measured(baked.get(n)!, lookOf(n).metres)])
);

test('dice are even, the same every time and different for every question', () => {
	const throws = Array.from({ length: 4000 }, (_, i) => dice(i, 3, 7));
	expect(throws).toEqual(Array.from({ length: 4000 }, (_, i) => dice(i, 3, 7)));
	expect(Math.min(...throws)).toBeGreaterThanOrEqual(0);
	expect(Math.max(...throws)).toBeLessThan(1);
	expect(throws.reduce((a, b) => a + b) / 4000).toBeCloseTo(0.5, 1);
	expect(new Set(throws).size).toBeGreaterThan(3990);
});

test('noise and cells fit themselves at every edge', () => {
	const loom = new Loom(128, 1, 5);
	const smooth = loom.noise(0.3, { octaves: 2 });
	const jump = (x: number, y: number, x2: number, y2: number) =>
		Math.abs(smooth[y * 128 + x]! - smooth[y2 * 128 + x2]!);
	for (let i = 0; i < 128; i++) {
		expect(jump(127, i, 0, i)).toBeLessThan(0.25);
		expect(jump(i, 127, i, 0)).toBeLessThan(0.25);
	}
	const { middle, border } = loom.cells(0.2, { jitter: 1 });
	expect(Math.max(...middle)).toBeLessThan(0.4);
	expect(Math.min(...border)).toBeGreaterThanOrEqual(0);
});

test('stones cover their courses and leave the joints free', () => {
	const loom = new Loom(256, 2, 9);
	const wall = laid(loom, {
		courses: 8,
		long: [0.2, 0.4],
		joint: [0.03, 0.03],
		round: 0.004,
		crooked: 0,
		ragged: 0
	});
	const joints = wall.edge.filter((e) => e < 0).length / wall.edge.length;
	// 3 of 25 cm lie, and 3 of about 30 cm stand.
	expect(joints).toBeGreaterThan(0.15);
	expect(joints).toBeLessThan(0.27);
	// The edge between two courses is all joint.
	for (let x = 0; x < 256; x++) expect(wall.edge[32 * 256 + x]!).toBeLessThan(0);
	expect(new Set(wall.id).size).toBe(wall.count);
});

test('a stroke goes round the edges, and a crack is thin', () => {
	const loom = new Loom(64, 1, 1);
	const seen = new Set<number>();
	drawn(loom, { x: 0, y: 0.5, turn: 0, long: 0.25, wide: 0.05 }, (i) => seen.add(i % 64));
	expect(seen.has(0)).toBe(true);
	expect(seen.has(63)).toBe(true);
	expect(seen.has(32)).toBe(false);
	const cracks = cracked(new Loom(256, 1, 3), 2, 0.5, 0.004);
	const share = cracks.filter((c) => c > 0).length / cracks.length;
	expect(share).toBeGreaterThan(0.001);
	expect(share).toBeLessThan(0.05);
});

test('even a tiny surface has numbers everywhere', () => {
	// At 64 texels the comb of a trowel once read past its end, and all plaster came out black.
	expect(each((n) => (new Set(grow(n, 32).photo).size > 4 ? [] : ['all one colour']))).toEqual([]);
});

test('colours are read as light', () => {
	expect(colourOf('#ffffff')).toEqual([1, 1, 1]);
	expect(colourOf('#808080')[0]).toBeCloseTo(0.2159, 3);
});

test('every material of the city has a row, and the row keeps the limits of its slot', () => {
	expect(each((n) => outside(rowOf(n), surfaceSlot(n).limits!))).toEqual([]);
	expect(
		each((n) => (surfaceSlot(n).own[n] === rowOf(n) ? [] : ['another row in the slot']))
	).toEqual([]);
	expect(outside({ ...rowOf('brick'), courses: 900 }, surfaceSlot('brick').limits!)).toHaveLength(
		1
	);
});

test('the same row gives the same bytes, and another seed another surface', () => {
	expect(
		each((n) => {
			const [a, b] = [grow(n, 64), grow(n, 64)];
			const other = grow(n, 64, { ...rowOf(n), seed: rowOf(n).seed + 1 });
			if (Buffer.compare(a.photo, b.photo) || Buffer.compare(a.lean, b.lean)) return ['differs'];
			return Buffer.compare(a.photo, other.photo) ? [] : ['the seed changes nothing'];
		})
	).toEqual([]);
});

/** How alike two pictures of one size are in a channel, 1 when one tells all of the other. */
function alike(a: Uint8Array, b: Uint8Array, channel: number): number {
	let [n, x, y, xx, yy, xy] = [0, 0, 0, 0, 0, 0];
	for (let i = channel; i < a.length; i += 4) {
		const [u, v] = [a[i]!, b[i]!];
		n++;
		x += u;
		y += v;
		xx += u * u;
		yy += v * v;
		xy += u * v;
	}
	return (n * xy - x * y) / Math.sqrt((n * xx - x * x) * (n * yy - y * y));
}

test('what the city loads is what the rows grow, texel by texel, and no photograph', () => {
	// Every eighth one, for each takes seconds to grow; its grain alone gives any other picture away.
	const some = NAMES.filter((_, i) => i % 8 === 0);
	const found = some.map((n) => {
		const [has, fresh] = [baked.get(n)!, grow(n)];
		const other = baked.get(NAMES[(NAMES.indexOf(n) + 1) % NAMES.length]!)!;
		const [colour, depth] = [alike(has.photo, fresh.photo, 1), alike(has.lean, fresh.lean, 2)];
		return [n, colour > 0.6 && depth > 0.6, alike(other.photo, fresh.photo, 1) < 0.3];
	});
	expect(found).toEqual(some.map((n) => [n, true, true]));
});

test('by its numbers each could be the photograph it replaces', () => {
	expect(Object.keys(TARGETS).sort()).toEqual([...NAMES].sort());
	expect(each((n) => faults(n, numbers.get(n)!))).toEqual([]);
	// The ruler tells surfaces apart: no grown one passes for more than a few others.
	const passes = (n: MaterialName) =>
		NAMES.filter((other) => other !== n && !faults(other, numbers.get(n)!).length);
	expect(NAMES.filter((n) => passes(n).length > 2)).toEqual([]);
});

test('the average colour and shine are the ones the city counts on', () => {
	const toLight = (v: number) => (v <= 10.3 ? v / 3294.6 : ((v / 255 + 0.055) / 1.055) ** 2.4);
	const toByte = (v: number) => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
	expect(
		each((n) => {
			const { photo } = baked.get(n)!;
			const sum = [0, 0, 0, 0];
			for (let i = 0; i < photo.length; i += 4) {
				for (const c of [0, 1, 2]) sum[c]! += toLight(photo[i + c]!);
				sum[3]! += photo[i + 3]!;
			}
			const { colour, rough } = lookOf(n);
			const should = [colour >> 16, (colour >> 8) & 255, colour & 255, rough * 255];
			const is = sum.map((s, c) =>
				c < 3 ? toByte((s * 4) / photo.length) : (s * 4) / photo.length
			);
			const off = Math.max(...is.map((v, c) => Math.abs(v - should[c]!)));
			return off <= 5 ? [] : [`${off.toFixed(1)} off`];
		})
	).toEqual([]);
});

/** The step between two lines of texels, summed with its sign over 32 texels: a seam keeps its
 * direction for a while, grain does not. */
function stepsOf(at: (line: number, k: number) => number, line: number): number {
	let sum = 0;
	for (let j = 0; j < SIDE; j += 64) {
		let run = 0;
		for (let k = j; k < j + 32; k++) run += at(line, k) - at((line + 1) % SIDE, k);
		sum += Math.abs(run);
	}
	return (sum * 2) / SIDE;
}

test('no seam shows where a surface meets itself, and no corner is darker than the others', () => {
	const seams = (bytes: Uint8Array, c: number) =>
		[true, false].map((across) => {
			const at = (line: number, k: number) =>
				bytes[(across ? k * SIDE + line : line * SIDE + k) * 4 + c]!;
			const inside = Array.from({ length: SIDE - 1 }, (_, i) => stepsOf(at, i));
			return stepsOf(at, SIDE - 1) / (Math.max(...inside) + 1);
		});
	expect(
		each((n) => {
			const { photo, lean } = baked.get(n)!;
			const worst = Math.max(...seams(photo, 1), ...seams(photo, 3), ...seams(lean, 0));
			const parts = Array<number>(16).fill(0);
			for (let y = 0; y < SIDE; y += 4)
				for (let x = 0; x < SIDE; x += 4)
					parts[Math.floor(y / 256) * 4 + Math.floor(x / 256)]! += photo[(y * SIDE + x) * 4 + 1]!;
			const mean = parts.reduce((a, b) => a + b) / 16;
			const uneven = Math.max(...parts.map((v) => Math.abs(v / mean - 1)));
			return [
				...(worst < 1.25 ? [] : [`a seam of ${worst.toFixed(2)}`]),
				...(uneven < 0.12 ? [] : [`${(uneven * 100).toFixed(0)}% uneven`])
			];
		})
	).toEqual([]);
});

test('the patched road is calm enough to be the slow tone of every other surface', () => {
	// The shader lays this one, blurred and nine metres wide, over all of them (materials/shader.ts):
	// with twice the blots every wall of the city was spotted like a leopard.
	const slow = ({ bands }: Numbers) => Math.hypot(...bands.slice(4));
	expect(slow(numbers.get('asphaltPatched')!)).toBeLessThan(slow(TARGETS.asphaltPatched));
});

test('courses that slide in the shader are cut along their joints', () => {
	expect(
		each((n) => {
			const [x, y] = lookOf(n).jump ?? [1, 1];
			if (Math.min(x, y) > 0.01 || Math.max(x, y) < 0.01) return [];
			const count = Math.round(1 / Math.max(x, y));
			const { lean } = baked.get(n)!;
			// The mean height along every line between two courses, against the lines beside it.
			const high = (line: number) => {
				let sum = 0;
				const l = (Math.round(line) + SIDE) % SIDE;
				for (let k = 0; k < SIDE; k++) sum += lean[(x > y ? k * SIDE + l : l * SIDE + k) * 4 + 2]!;
				return sum / SIDE;
			};
			return Array.from({ length: count }, (_, i) => {
				const step = SIDE / count;
				const joint = Math.min(...[-2, -1, 0, 1].map((d) => high(i * step + d)));
				return joint < high((i + 0.5) * step) ? '' : `no joint at course ${i}`;
			}).filter(Boolean);
		})
	).toEqual([]);
});

test('all of them stay under 12 MB', () => {
	expect(existsSync(FILE)).toBe(true);
	expect(statSync(FILE).size).toBeLessThan(12e6);
});
