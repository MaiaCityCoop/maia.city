// Whoever lines up before the rails stands in nobody: neither in those of their own round, however far
// behind these were planned to walk, nor in those of another that leads through the same narrow place.
import { describe, expect, test } from 'bun:test';
import type { Pt } from '../city/geo';
import type { Ways } from '../engine/people/loops';
import { Folk } from '../engine/traffic/folk';
import { Squares } from '../engine/traffic/folk/crossings';
import { type Strip, strips as laying } from '../engine/traffic/folk/strips';
import { made } from '../engine/render/queue';
import { EDGE, OFF, ON, PACE, pass, STEP, street } from './on-foot';

describe('those who line up', () => {
	test('stand one behind the other, however far apart they set out', () => {
		// More than half the round lies between them.
		const s = street([{ at: 45 }, { at: 85 }]);
		pass(s, 80, () => 0);
		expect(s.waiting.spot(0, 0)).toBeGreaterThan(EDGE - 0.2);
		expect(s.waiting.spot(0, 1)).toBeCloseTo(s.waiting.spot(0, 0) - 0.9, 1);
	});

	/** Two rounds that lead over the rails side by side, the second ten metres further on its way. */
	const narrow = (one: number, two: number) => {
		const s = street([{ at: one }, { at: two }]);
		const { rounds, now } = s;
		Object.assign(rounds.on, { from: [0, 2], loop: [0, 1], p0: [38, 38], p1: [42, 42] });
		Object.assign(rounds.on, { l0: [ON, ON + 10], l1: [OFF, OFF + 10] });
		const over = OFF + 0.8 - EDGE;
		Object.assign(rounds, { long: [100, 100], pace: [PACE, PACE], from: [0, 1, 2] });
		Object.assign(rounds, { edge: [EDGE, EDGE + 10], over: [over, over], lights: [[], []] });
		Object.assign(rounds, {
			start: [one, two + 10],
			beds: [
				[EDGE, over],
				[EDGE + 10, over]
			]
		});
		const strips = [
			[{ from: 35, far: 20, other: 1, more: 10 }],
			[{ from: 45, far: 20, other: 0, more: -10 }]
		];
		Object.assign(rounds, { strips });
		const { waiting } = new Folk(rounds, now);
		const go = (seconds: number, held: boolean) => {
			for (let n = 0; n < seconds / STEP; n++) {
				waiting.look();
				if (held) for (const k of [0, 1]) waiting.claim(k, 0);
				waiting.step();
				now.clock[0]!++;
			}
			waiting.look();
		};
		return { ...s, go, at: () => [waiting.spot(0, 0), waiting.spot(1, 1) - 10] as const };
	};

	test('do not stand in those of another round that leads through the same narrow place', () => {
		// The plan lets nobody come closer to another than the last two pairs (people/plan/meet.ts).
		for (const [one, two, apart] of [
			[45, 42, 0.8],
			[42, 45, 0.8],
			[43.4, 43, 0.35],
			[43, 43.4, 0.35]
		] as const) {
			const s = narrow(one, two);
			s.go(30, true);
			const [a, b] = s.at();
			expect(Math.max(a, b)).toBeGreaterThan(EDGE - 0.2);
			expect(Math.abs(a - b)).toBeGreaterThan(apart);
			// None waits for the other for ever.
			s.go(120, false);
			expect([...s.now.late]).toEqual([0, 0]);
		}
	});
});

describe('two rounds', () => {
	/** A round of places a stride apart: 30 m along a street and back ten metres beside it. */
	const lap = (z: number, turned = false) => {
		const line = Array.from({ length: 38 }, (_, i): Pt => [i * 0.8, z]);
		const back = Array.from({ length: 38 }, (_, i): Pt => [(37 - i) * 0.8, z + 10 * Math.sign(z)]);
		const all = [...line, ...back];
		return turned ? all.reverse() : all;
	};
	const strips = (...laps: Pt[][]) => {
		const at = laps.flatMap((lap) =>
			lap.flatMap(([x, z], i) => {
				const [nx, nz] = lap[(i + 1) % lap.length]!;
				return [x, 0, z, Math.atan2(nx - x, -(nz - z))];
			})
		);
		const loops = laps.map((lap, l) => ({ start: l * 76, count: lap.length, step: 0.8 }));
		const ways = { at, loops } as unknown as Ways;
		return made(laying(ways, made(Squares.of(ways)), () => true));
	};

	test('share a strip where they lead the same way through one place', () => {
		const [one, two] = strips(lap(0.15), lap(-0.15)) as [Strip[], Strip[]];
		expect(one.length).toBe(1);
		expect(one[0]!.other).toBe(1);
		expect(one[0]!.far).toBeGreaterThan(28);
		expect(Math.abs(one[0]!.more)).toBeLessThan(0.1);
		// What one knows of the other is the same seen from there.
		expect(two[0]!.from).toBeCloseTo(one[0]!.from + one[0]!.more);
		expect(two[0]!.more).toBeCloseTo(-one[0]!.more);
	});

	test('share none where there is room side by side, or where they go against each other', () => {
		expect(strips(lap(0.45), lap(-0.45)).flat()).toEqual([]);
		expect(strips(lap(0.15), lap(-0.15, true)).flat()).toEqual([]);
	});
});
