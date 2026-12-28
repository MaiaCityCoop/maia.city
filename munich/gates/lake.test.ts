// The Kleinhesseloher See holds what its files say: the outline of the map, ground and water that
// agree with each other, nothing standing in the water that should not, and waves that are waves.
import { describe, expect, test } from 'bun:test';
import { readFileSync, statSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import type { Pt } from '../city/geo';
import { unpack } from '../city/pack';
import * as place from '../engine/lake/place';
import { SEEHAUS_TREES } from '../engine/lake/seehaus/trees';
import { greenOf } from '../engine/lake/shore/green';
import { groundPieces, meshHeight } from '../engine/lake/shore/mesh';
import { heightsOf, PLAN, type Plan, planOf, STEP_UP } from '../engine/lake/shore/plan';
import { reedSpots } from '../engine/lake/shore/reeds';
import { ripple } from '../engine/lake/shore/ripple';
import { slopeLevels } from '../engine/lake/shore/slopes';
import { stoneSpots } from '../engine/lake/shore/stones';
import { gatherWakes, takeWake, wakes } from '../engine/lake/shore/wakes';
import { iceOf } from '../engine/lake/shore/water';
import { nothing } from '../engine/meadow/contract';

const { groundAt, isWater, LEVEL, SHORE, toBank } = place;
const area = (ring: readonly Pt[]) =>
	Math.abs(
		ring.reduce((sum, p, i) => {
			const q = ring[(i + 1) % ring.length]!;
			return sum + p[0] * q[1] - q[0] * p[1];
		}, 0) / 2
	);
/** The same dice every time. */
const dice = (n: number) => {
	const v = Math.sin(n * 127.1 + 11.7) * 43758.5453;
	return v - Math.floor(v);
};
const somewhere = (n: number): Pt => [1300 + dice(n) * 500, -2700 + dice(n + 0.5) * 560];

const baked = gunzipSync(readFileSync(new URL('../assets/lake.bin', import.meta.url)));
const { arrays } = unpack(
	baked.buffer.slice(baked.byteOffset, baked.byteOffset + baked.byteLength) as ArrayBuffer
);
const plan: Plan = planOf(arrays.plan as Uint8Array, heightsOf(arrays.high as Int16Array));

describe('the outline', () => {
	test('is the size the map gives it', () => {
		expect(area(SHORE) / area(place.MAPPED[0]!)).toBeCloseTo(1, 1.7);
		expect(place.ISLANDS.map((i) => i.name).sort()).toEqual([
			'Kurfürsteninsel',
			'Königsinsel',
			'Regenteninsel'
		]);
	});

	test('has no straight edge anywhere', () => {
		// Over twelve metres a bank never keeps within three centimetres of a line.
		const n = 10;
		for (let i = 0; i < SHORE.length; i++) {
			const [a, b] = [SHORE[i]!, SHORE[(i + n) % SHORE.length]!];
			const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
			let off = 0;
			for (let k = 1; k < n; k++) {
				const p = SHORE[(i + k) % SHORE.length]!;
				off = Math.max(
					off,
					Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / long
				);
			}
			expect(off).toBeGreaterThan(0.03);
		}
	});
});

describe('ground and water', () => {
	test('agree at a thousand places', () => {
		for (let n = 0; n < 1000; n++) {
			const [x, z] = somewhere(n);
			const wet = isWater(x, z);
			const over = groundAt(x, z) - LEVEL;
			expect(over > 0).toBe(!wet);
			expect(over).toBeGreaterThan(-place.DEEPEST - 0.5);
			expect(toBank(x, z) < 0).toBe(wet);
			expect(Boolean(place.lakeAt(x, z, 3))).toBe(wet);
		}
	});

	test('the baked picture says the same as the place', () => {
		for (let n = 0; n < 1500; n++) {
			const [x, z] = somewhere(n);
			const { bank } = plan.at(x, z);
			const real = Math.min(Math.max(toBank(x, z), -12.8), 12.7);
			expect(Math.abs(bank - real)).toBeLessThan(0.9);
			const i = Math.round(x - place.BOX.minX);
			const j = Math.round(z - place.BOX.minZ);
			const high = plan.high[j * (PLAN.cols + 1) + i]! * STEP_UP;
			const there = groundAt(place.BOX.minX + i, place.BOX.minZ + j) - LEVEL;
			expect(Math.abs(high - there)).toBeLessThan(0.004);
		}
	});

	test('the mesh has no gap, few triangles and the right height', () => {
		const pieces = groundPieces(plan, groundAt);
		const count = pieces.reduce((sum, p) => sum + p.index.length / 3, 0);
		expect(count).toBeLessThan(600_000);
		const edges = new Map<string, number>();
		// Along every edge between squares each corner is there once per square or lies on a line.
		for (const { position } of pieces.slice(0, 40))
			for (let i = 0; i < position.length; i += 3) {
				const key = `${position[i]},${position[i + 2]}`;
				const y = position[i + 1]!;
				const before = edges.get(key);
				if (before !== undefined) expect(Math.abs(before - y)).toBeLessThan(0.0005);
				edges.set(key, y);
			}
	});
});

test('grass grows on the ground one sees, not under it', () => {
	const floor = meshHeight(plan, groundAt);
	let worst = 0;
	for (const { position, index } of groundPieces(plan, groundAt))
		for (let k = 0; k < index.length; k += 21) {
			const [x, y, z] = [0, 1, 2].map(
				(c) => [0, 1, 2].reduce((sum, q) => sum + position[index[k - (k % 3) + q]! * 3 + c]!, 0) / 3
			) as [number, number, number];
			if (toBank(x, z) > 0.2) worst = Math.max(worst, Math.abs(floor(x, z) - y));
		}
	expect(worst).toBeLessThan(0.004);
});

describe('what stands there', () => {
	test('stands on land', () => {
		for (const b of place.BENCHES) expect(isWater(b.x, b.z)).toBe(false);
		for (const p of [...place.LAMPS, ...place.BINS]) expect(isWater(p[0], p[1])).toBe(false);
		for (const t of place.TREES) expect(isWater(t.x, t.z)).toBe(false);
	});

	test("the chestnuts of the beer garden stand among the lake's trees, each once", () => {
		for (const t of SEEHAUS_TREES) {
			expect(place.TREES.filter((o) => o.x === t.x && o.z === t.z).length).toBe(1);
			// Their crowns lie over the ground in the shaders' picture of it, and no trunk grows in theirs.
			expect(plan.at(t.x, t.z).crowns).toBeGreaterThan(0.6);
			for (const o of place.TREES)
				if (o !== t && o.kind !== 'bush')
					expect(Math.hypot(o.x - t.x, o.z - t.z)).toBeGreaterThan(3);
		}
	});

	test('no trunk stands in another or in a bench, and no bin in the seat of one', () => {
		const thick = (tall: number) => 0.06 + tall * 0.012;
		const trunks = [...place.TREES].sort((a, b) => a.x - b.x);
		const inEachOther = trunks.flatMap((t, i) => {
			const hits: string[] = [];
			for (let k = i + 1; k < trunks.length && trunks[k]!.x - t.x < 2; k++) {
				const o = trunks[k]!;
				if (Math.hypot(o.x - t.x, o.z - t.z) < thick(o.tall) + thick(t.tall))
					hits.push(`${t.x} ${t.z}`);
			}
			return hits;
		});
		expect(inEachOther).toEqual([]);
		const inBench = (x: number, z: number, room: number) =>
			place.BENCHES.some((b) => Math.hypot(b.x - x, b.z - z) < room);
		// What the map itself has beside a bench stays; only what was guessed gives way.
		expect(trunks.filter((t) => !t.known && inBench(t.x, t.z, 1))).toEqual([]);
		expect(place.BINS.filter(([x, z]) => inBench(x, z, 0.9))).toEqual([]);
	});

	test('boats lie on deep enough water, off the piers', () => {
		expect(place.HIRE.moorings.length).toBeGreaterThan(8);
		for (const m of place.HIRE.moorings) {
			expect(isWater(m.x, m.z)).toBe(true);
			expect(LEVEL - groundAt(m.x, m.z)).toBeGreaterThan(0.25);
		}
	});

	test('stones lie at the edge, reeds stand in shallow water', () => {
		const stones = stoneSpots();
		expect(stones.length).toBeGreaterThan(1500);
		for (const s of stones) expect(Math.abs(toBank(s.x, s.z))).toBeLessThan(1.2);
		const reeds = reedSpots();
		expect(reeds.length).toBeGreaterThan(300);
		for (const r of reeds) expect(LEVEL - groundAt(r.x, r.z)).toBeLessThan(0.75);
	});

	test('grass ends at the water and on the ways', () => {
		const ask = greenOf(plan);
		const out = nothing();
		let green = 0;
		for (let n = 0; n < 2000; n++) {
			const [x, z] = somewhere(n);
			ask(x, z, out);
			if (out.edge > 0.2) {
				green++;
				expect(isWater(x, z)).toBe(false);
			}
			for (const v of [out.wear, out.damp, out.shade, out.meadow, out.bank, out.flowers]) {
				expect(v).toBeGreaterThanOrEqual(0);
				expect(v).toBeLessThanOrEqual(1);
			}
		}
		expect(green).toBeGreaterThan(400);
	});
});

describe('the water moves', () => {
	test('as a function of time, and its normal is the slope of its height', () => {
		const up: [number, number, number] = [0, 0, 0];
		for (let n = 0; n < 60; n++) {
			const [x, z] = somewhere(n);
			const e = 0.01;
			expect(ripple(x, z, n, up)).toBe(ripple(x, z, n));
			const leanX = (ripple(x + e, z, n) - ripple(x - e, z, n)) / (2 * e);
			const leanZ = (ripple(x, z + e, n) - ripple(x, z - e, n)) / (2 * e);
			expect(Math.abs(-up[0] / up[1] - leanX)).toBeLessThan(0.001);
			expect(Math.abs(-up[2] / up[1] - leanZ)).toBeLessThan(0.001);
		}
	});

	test('smaller pictures of the breeze keep its roughness', () => {
		const levels = slopeLevels(128);
		const mean = (l: Float32Array) =>
			l.reduce((s, v, i) => (i % 4 === 2 ? s + v : s), 0) / (l.length / 4);
		expect(mean(levels[0]!)).toBeCloseTo(1, 1);
		for (const level of levels) expect(mean(level)).toBeCloseTo(mean(levels[0]!), 3);
	});

	test('wakes: the nearest ones are drawn, those gone are not', () => {
		const near = takeWake(1.4);
		const gone = takeWake(1.4);
		Object.assign(near, { x: 1500, z: -2450, turn: Math.PI / 2, speed: 2 });
		Object.assign(gone, { x: 1501, z: -2450, off: true });
		gatherWakes(1500, -2450);
		const first = wakes.uWake.value[0]!;
		expect([first.x, first.y]).toEqual([1500, -2450]);
		expect(first.z).toBeCloseTo(2);
		expect(first.w).toBeCloseTo(0);
		expect(wakes.uWakeWide.value[1]).toBe(0);
		near.off = true;
	});

	test('ice comes only in a dry winter', () => {
		const air = { season: 'winter', hour: 7, rain: 0, cover: 0 } as const;
		expect(iceOf(air)).toBeGreaterThan(0.5);
		expect(iceOf({ ...air, rain: 0.5 })).toBe(0);
		expect(iceOf({ ...air, season: 'summer' })).toBe(0);
	});
});

test('the files stay small', () => {
	expect(statSync(new URL('../assets/lake.bin', import.meta.url)).size).toBeLessThan(1_500_000);
	const map = statSync(new URL('../engine/lake/shore/map.json', import.meta.url)).size;
	expect(map).toBeLessThan(600_000);
});
