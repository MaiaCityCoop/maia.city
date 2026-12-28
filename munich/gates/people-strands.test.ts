// The picture of strands every card of hair carries: painted by code, the same every time, small
// enough for the graphics card, and as full from afar as from near by.
import { describe, expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { LOCKS } from '../engine/people/measured/hair-locks';
import { paintStrands } from '../engine/people/look/strand-paint';
import { strandMaps } from '../engine/people/look/strand-maps';
import { TALL, WIDE } from '../engine/people/look/strand-sheet';
import { bodyShown, showBody } from '../engine/people/measured/switch';

const levels = paintStrands();
/** The numbers of one lock at one level. */
const lockAt = (level: number, name: (typeof LOCKS)[number]) => {
	const { data, width, height } = levels[level]!;
	const size = width * height * 4;
	const from = LOCKS.indexOf(name) * size;
	return { own: data.subarray(from, from + size), width, height };
};
const shareOf = (level: number, name: (typeof LOCKS)[number], over = 127) => {
	const { own } = lockAt(level, name);
	let n = 0;
	for (let i = 0; i < own.length; i += 4) n += own[i]! > over ? 1 : 0;
	return n / (own.length / 4);
};

describe('the picture of strands, as a thing to load', () => {
	test('is painted once, and not at all for who shows the older people', () => {
		const shown = bodyShown();
		showBody('grown');
		const none = strandMaps();
		expect([none.image.width, none.image.height, none.image.depth]).toEqual([1, 1, LOCKS.length]);
		showBody('measured');
		const all = strandMaps();
		expect([all.image.width, all.image.height, all.image.depth]).toEqual([
			...[WIDE, TALL, LOCKS.length]
		]);
		expect(strandMaps()).toBe(all);
		showBody(shown);
	});

	test('takes less than six megabytes with all its smaller copies', () => {
		const bytes = levels.reduce((sum, l) => sum + l.data.length, 0);
		expect(bytes).toBeLessThan(6e6);
		expect(levels.at(-1)!.width * levels.at(-1)!.height).toBe(1);
		expect(levels[0]!.width).toBe(WIDE);
		expect(levels[0]!.height).toBe(TALL);
	});

	test('is the same every time, and quickly done', () => {
		const print = (all: typeof levels) =>
			all.map((l) => createHash('sha256').update(l.data).digest('hex')).join();
		// The processor's own time, and the best of three: how busy the machine is does not count.
		const took = [0, 1, 2].map(() => {
			const from = process.cpuUsage();
			expect(print(paintStrands())).toBe(print(levels));
			const { user, system } = process.cpuUsage(from);
			return (user + system) / 1000;
		});
		expect(Math.min(...took)).toBeLessThan(400);
	});
});

describe('the locks in the picture of strands', () => {
	test('a lock keeps its fullness as it gets smaller, or hair would thin out with every step away', () => {
		for (const name of LOCKS) {
			// Single hairs may go, and the ground is closed anyway.
			if (name === 'single' || name === 'ground') continue;
			const full = shareOf(0, name);
			for (const level of [1, 2, 3, 4]) {
				const off = Math.abs(shareOf(level, name) - full);
				expect([name, level, off < 0.07 ? 'as full' : off]).toEqual([name, level, 'as full']);
			}
		}
	});

	test('no lock ends in a straight line: its rim is hair by hair, and its sides stay clear', () => {
		for (const name of LOCKS) {
			if (name === 'ground' || name === 'single') continue;
			const { own, width, height } = lockAt(0, name);
			const at = (x: number, y: number) => own[(y * width + x) * 4]!;
			// Nothing touches the sides or the end of a card, or one would see that it is one.
			for (let y = 0; y < height; y++)
				expect([name, y, at(0, y) < 40, at(width - 1, y) < 40]).toEqual([name, y, true, true]);
			for (let x = 0; x < width; x++)
				expect([name, x, at(x, height - 1) < 40]).toEqual([name, x, true]);
			// The last covered row of every column: they end all over the lower part.
			const ends = Array.from({ length: width }, (_, x) => {
				let y = height - 1;
				while (y > 0 && at(x, y) < 128) y--;
				return y / height;
			}).filter((v) => v > 0.05);
			const middle = ends.reduce((a, b) => a + b, 0) / ends.length;
			const spread = Math.sqrt(ends.reduce((a, b) => a + (b - middle) ** 2, 0) / ends.length);
			expect([name, spread > 0.04 ? 'frayed' : spread]).toEqual([name, 'frayed']);
		}
	});

	test('from some metres on its inside is calm: no strand is a bright line of its own', () => {
		for (const name of LOCKS) {
			if (name === 'single') continue;
			const { own, width, height } = lockAt(3, name);
			let [sum, n] = [0, 0];
			for (let y = 0; y < height; y++)
				for (let x = 1; x < width - 1; x++) {
					const i = (y * width + x) * 4;
					if (own[i]! < 128 || own[i - 4]! < 128 || own[i + 4]! < 128) continue;
					sum += Math.abs(own[i + 1]! - (own[i - 3]! + own[i + 5]!) / 2) / 255;
					n++;
				}
			expect([name, n > 20 && sum / n < 0.035 ? 'calm' : sum / n]).toEqual([name, 'calm']);
		}
	});
});
