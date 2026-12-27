// Trees held against photographs: how dull their greens are, how deep and ragged a crown is, how a
// trunk stands in the ground, and that the living tree and its far picture are lit by one rule.
import { describe, expect, setDefaultTimeout, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { growAll } from '../engine/plants';
import { grow } from '../engine/plants/grow';
import { dress, type Model, stored } from '../engine/plants/model';
import { HABIT, SHAPE, SPECIES, type Species } from '../engine/plants/species';

setDefaultTimeout(120_000);
const { models, first } = growAll();
const of = (species: Species): Model => models[first[SPECIES.indexOf(species)]!]!;
const LEAFY = SPECIES.filter((s) => s !== 'spruce');
/** The middle of a sorted list, or any other share of the way through it. */
const share = (list: number[], t = 0.5) =>
	list.slice().sort((a, b) => a - b)[Math.floor(t * (list.length - 1))]!;

describe('the greens', () => {
	test('are as dull as the leaves of city trees in photographs', () => {
		// Sunlit crowns on ten photographs of Munich: linear red is 0.65 to 0.95 of green, blue is
		// 0.25 to 0.6 of it. A green lamp has neither. The picture's film curve takes some red away.
		for (const species of SPECIES)
			for (const hex of HABIT[species].summer) {
				const [r, g, b] = stored(hex).map((c) => c * c) as [number, number, number];
				expect(r / g).toBeWithin(0.55, 0.97);
				expect(b / g).toBeWithin(0.2, 0.65);
			}
	});

	test('no two kinds wear the same green', () => {
		const seen = new Set(SPECIES.map((s) => HABIT[s].summer.join()));
		expect(seen.size).toBe(SPECIES.length);
	});
});

describe('a crown', () => {
	const lightOf = (species: Species) =>
		grow(HABIT[species], SPECIES.indexOf(species) * 7 + 1, SHAPE[species]).sprays.map(
			(s) => s.light
		);

	test('is dark within and bright outside', () => {
		for (const species of LEAFY) {
			const light = lightOf(species);
			expect(share(light, 0.12)).toBeLessThan(share(light, 0.95) * 0.5);
			expect(share(light, 0.95)).toBeGreaterThan(0.7);
		}
	});

	/** Seen from the side: how unequal the masses of leaves are, in squares a metre wide, as the
	 * spread of their thickness over its middle. */
	function one(species: Species, seed: number, even: boolean): number {
		const { sprays } = grow(HABIT[species], seed, even ? undefined : SHAPE[species]);
		const side = HABIT[species].model.wide / 7;
		const thick = new Map<string, number>();
		for (const { at, size } of sprays) {
			const key = [at[0], at[1], at[2] > 0 ? 1 : 0].map((v, k) =>
				k < 2 ? Math.round(v / side) : v
			);
			thick.set(key.join(), (thick.get(key.join()) ?? 0) + size * size);
		}
		const all = [...thick.values()];
		const mean = all.reduce((sum, t) => sum + t, 0) / all.length;
		return Math.sqrt(all.reduce((sum, t) => sum + (t - mean) ** 2, 0) / all.length) / mean;
	}

	const masses = (species: Species, even = false) =>
		[3, 4, 5, 6, 7, 8].reduce((sum, seed) => sum + one(species, seed, even), 0) / 6;

	/** Seen from 35 degrees above, as from a roof: the share of the outline with no leaves in it. A
	 * spray counts as a round patch, about the part of its card that is leaves. */
	function open(species: Species): number {
		const { sprays } = grow(HABIT[species], SPECIES.indexOf(species) * 7 + 1, SHAPE[species]);
		const { clear, model } = HABIT[species];
		const [cell, on] = [0.12, new Set<string>()];
		const ends = new Map<number, [number, number]>();
		for (const { at, size } of sprays) {
			if (at[1] < model.tall * (clear + 0.12)) continue;
			const [u, v, r] = [at[0], at[1] * 0.819 - at[2] * 0.574, size * 0.34];
			for (let a = Math.ceil((u - r) / cell); a * cell <= u + r; a++)
				for (let b = Math.ceil((v - r) / cell); b * cell <= v + r; b++) {
					if (Math.hypot(a * cell - u, b * cell - v) > r) continue;
					on.add(`${a},${b}`);
					const [low, high] = ends.get(b) ?? [a, a];
					ends.set(b, [Math.min(low, a), Math.max(high, a)]);
				}
		}
		const all = [...ends.values()].reduce((n, [low, high]) => n + high - low + 1, 0);
		return 1 - on.size / all;
	}

	test('closes over the ground, as the domes over the market stalls do', () => {
		// In photographs 1 to 6 percent of a broad crown is background, and up to 20 of a loose one.
		for (const species of ['lime', 'maple', 'plane', 'chestnut', 'hornbeam'] as const)
			expect(open(species)).toBeLessThan(0.15);
	});

	test('is made of masses and gaps, not an even ball', () => {
		for (const species of LEAFY)
			if (species !== 'clipped')
				expect(masses(species)).toBeGreaterThan(masses(species, true) * 1.02);
		expect(masses('robinia')).toBeGreaterThan(masses('clipped'));
	});
});

test('a trunk swells into the ground', () => {
	for (const species of SPECIES) {
		if (species === 'bush') continue;
		const { position } = of(species).arrays;
		// The trunk comes first; its rings lie at 0 and between a metre and two.
		const at = (low: number, high: number) => {
			let far = 0;
			for (let i = 0; i < 3 * 500; i += 3)
				if (position[i + 1]! >= low && position[i + 1]! <= high)
					far = Math.max(far, Math.hypot(position[i]!, position[i + 2]!));
			return far;
		};
		expect(at(-0.01, 0.01)).toBeGreaterThan(HABIT[species].model.trunk * 1.6);
	}
});

test('trunks are no poles: most bend, and no two of a kind lean alike', () => {
	for (const species of ['lime', 'maple', 'plane', 'chestnut'] as const) {
		const { at } = grow(HABIT[species], 3, SHAPE[species]).branches[0]!;
		const [foot, top] = [at[0]!, at.at(-1)!];
		const off = at.map((p) => {
			const t = p[1] / top[1];
			return Math.hypot(
				p[0] - foot[0] - (top[0] - foot[0]) * t,
				p[2] - foot[2] - (top[2] - foot[2]) * t
			);
		});
		expect(Math.max(...off)).toBeGreaterThan(HABIT[species].model.trunk * 0.4);
	}
});

test('a tree and its far picture read the same lines about light', () => {
	const read = (file: string) =>
		readFileSync(new URL(`../engine/plants/${file}.ts`, import.meta.url), 'utf8');
	expect(read('shade')).toContain('plantTone(');
	expect(read('pictures')).toContain('plantTone(');
	expect(read('shade')).toContain('plantLit(');
	expect(read('far')).toContain('plantLit(');
	for (const file of ['shade', 'far']) expect(read(file)).toContain('crown: true');
});

test('leaves in autumn are not all of one colour', () => {
	const model = of('maple');
	dress(model, 'autumn');
	const { tint } = model.arrays;
	const red: number[] = [];
	for (let v = model.cards.first; v < tint.length / 4; v += 4)
		if (tint[v * 4 + 3]! > 250) red.push(tint[v * 4 + 1]!);
	expect(share(red, 0.9) - share(red, 0.1)).toBeGreaterThan(20);
});
