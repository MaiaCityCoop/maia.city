// What a phone's page keeps in memory besides what lies on the graphics card: plans of millions of
// squares are folded, and what is let go of is not asked for again.
import { expect, test } from 'bun:test';
import { BufferAttribute, BufferGeometry, Group } from 'three';
import { Folded } from '../engine/folded';
import { mouldsOf } from '../engine/landmarks/bodies';
import type { Skin } from '../engine/landmarks/kit/skins';
import type { Model } from '../engine/landmarks/models/model';
import { atWalk, HOME } from '../engine/isar/north/plan';
import { River } from '../engine/isar/north/river';
import { CELLS, NAMES, readFields, TILE, type WaterMeta } from '../engine/water/file';
import { type Frame, type Part, tell } from '../engine/part';
import { settling, townOf } from '../engine/people/plan/kept';
import { planning } from '../engine/traffic/network/plan';
import { asset } from './read';
import * as streets from './solid/town';

const chance = (i: number) => (((Math.sin(i * 12.9898) * 43758.5453) % 1) + 1) % 1;

test('a folded plan answers every square as before, from a fraction of the memory', () => {
	const plan = new Int16Array(1_000_003);
	for (let i = 0; i < plan.length; i++) {
		const street = Math.floor(i / 5000);
		plan[i] = street % 5 === 4 ? Math.round((chance(i) - 0.5) * 60000) : (street % 3) - 1;
	}
	const folded = new Folded(plan);
	let wrong = 0;
	for (let i = 0; i < plan.length; i++) if (folded.at(i) !== plan[i]) wrong++;
	expect(wrong).toBe(0);
	expect(folded.length).toBe(plan.length);
	expect(folded.bytes).toBeLessThan(plan.byteLength * 0.35);
	// Whatever its length, the last squares are there too.
	for (const length of [1, 31, 32, 33, 95]) {
		const short = Uint8Array.from({ length }, (_, i) => (i === length - 1 ? 9 : 3));
		const small = new Folded(short);
		expect(Array.from(short, (_, i) => small.at(i))).toEqual([...short]);
	}
});

test('a landmark whose corners went to the card still gets its bodies', () => {
	const step: Model = {
		...{ name: 'step', at: [0, 0], reach: 3 },
		make: (clay) =>
			clay.flat(
				[
					[-1, 0, 0],
					[1, 0, 0],
					[1, 2, 0],
					[-1, 2, 0]
				],
				{ layer: 0, tint: [1, 1, 1] } as unknown as Skin
			)
	};
	const gone = new BufferGeometry();
	gone.setAttribute('position', new BufferAttribute(new Float32Array(0), 3));
	const [mould] = mouldsOf(
		[step],
		() => 0,
		() => gone
	);
	expect(mould!.shape!().attributes.position!.array.length).toBeGreaterThan(0);
});

test('the walk keeps only the river beside it, and knows as much of that as the whole', () => {
	const file = asset<WaterMeta>('water');
	const { minX, minZ, wide } = file.meta;
	const whole = readFields(file.arrays);
	const river = new River(file);
	let [asked, worst] = [0, 0];
	(file.arrays.tiles as Uint16Array).forEach((t, slot) => {
		const [x, z] = [minX + (t % wide) * TILE, minZ + Math.floor(t / wide) * TILE];
		// The middle of a cell well inside a tile: there one cell alone has the word.
		for (let i = TILE * 5 + 5; i < CELLS; i += 211) {
			const [u, v] = [x + (i % TILE) + 0.5, z + Math.floor(i / TILE) + 0.5];
			if (!atWalk(u, v) || v < HOME.at(-1)![0]) continue;
			worst = Math.max(worst, Math.abs(river.level(u, v) - whole.level[slot * CELLS + i]!));
			asked++;
		}
	});
	expect(asked).toBeGreaterThan(500);
	expect(worst).toBeLessThan(0.001);
	const { told } = river as unknown as { told: Record<string, Int16Array | Int32Array> };
	const bytes = Object.values(told).reduce((sum, layer) => sum + layer.byteLength, 0);
	const all = NAMES.length * whole.level.byteLength;
	expect(bytes, 'bytes beside the walk').toBeLessThan(all / 8);
});

test('the streets and their people come in many steps, none of them most of the work', () => {
	const { baked, height, walls } = streets;
	const steps: number[] = [];
	const go = <T>(work: Generator<void, T>): T => {
		for (;;) {
			const from = performance.now();
			const { done, value } = work.next();
			steps.push(performance.now() - from);
			if (done) return value;
		}
	};
	const plan = go(planning(baked, height, (x, z, r) => walls.blocks(x, z, r)));
	const town = go(settling({ baked, height, list: walls.list }));
	expect(plan.rails).toBeGreaterThan(0);
	expect(town.people.length).toBeGreaterThan(1000);
	// Whoever asks later gets the same town, and at once.
	expect(townOf({ baked, height, list: walls.list })).toBe(town);
	expect(steps.length).toBeGreaterThan(14);
	const all = steps.reduce((sum, ms) => sum + ms, 0);
	expect(Math.max(...steps) / all, 'share of the longest step').toBeLessThan(0.4);
}, 240_000);

test('a part that is hidden is told so, and can give back what is heavy', () => {
	const told: string[] = [];
	const part = (name: string, visible: boolean): Part => ({
		layer: 'facades',
		object: Object.assign(new Group(), { visible }),
		update: () => void told.push(`${name} moves`),
		away: () => void told.push(`${name} rests`),
		dispose: () => {}
	});
	const plain = { ...part('plain', false), away: undefined };
	tell([part('near', true), part('far', false), plain], {} as Frame);
	expect(told).toEqual(['near moves', 'far rests']);
});
