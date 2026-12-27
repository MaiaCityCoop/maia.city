// What gave the tents away beside photographs: the walker's own table must not climb on its benches,
// breeches are closed up to the waist, the hall is as full after lunch as it is known to be, and
// skin under warm lamps is skin and not an orange.
import { describe, expect, test } from 'bun:test';
import { PAINT } from '../engine/people/models/body';
import { FLUSHED } from '../engine/wiesn/inside/life/far';
import { CLIPS } from '../engine/wiesn/inside/life/clips';
import { fullAt, type Guest, tableStands, turnAt } from '../engine/wiesn/inside/life/when';
import * as plan from '../engine/wiesn/inside/plan';
import { socks } from '../engine/wiesn/crowd/clothes';
import { TENTS } from '../engine/wiesn/site';

const halls = TENTS.map(plan.hallOf);

describe('every tent', () => {
	for (const h of halls) {
		const places = plan.placesOf(h);
		test(`${h.tent.name}: the walker's table stays seated, the others stand up all the same`, () => {
			const free = places.filter((p) => p.free);
			expect(free.length).toBeGreaterThan(50);
			for (const hour of [12, 16, 18.5, 19.5, 20.5, 22])
				for (const p of free) expect(tableStands(h.n, p.table, hour)).toBe(false);
			const up = h.tables.filter((t) => tableStands(h.n, t.n, 20.5)).length;
			expect(up / h.tables.length).toBeGreaterThan(0.55);
		});
		test(`${h.tent.name}: hardly a free bench at two, and people in the aisles`, () => {
			const there = places.filter((p) => plan.isThere(p, 14));
			const all = places.filter((p) => p.does === 'sit').length;
			expect(there.filter((p) => p.does === 'sit').length / all).toBeGreaterThan(0.85);
			const up = there.filter((p) => p.does === 'stand' || p.does === 'queue');
			expect(up.length).toBeGreaterThan(180);
			for (const p of up.filter((q) => q.does === 'stand'))
				expect(plan.free(h, p.x, p.y, p.z)).toBe(true);
		});
		test(`${h.tent.name}: nobody stands where one gets to a free place`, () => {
			const up = places.filter((p) => p.does === 'stand');
			for (const { from, y } of places.filter((p) => p.from))
				for (const p of up)
					if (Math.abs(p.y - y) < 1)
						expect(Math.hypot(p.x - from![0], p.z - from![1])).toBeGreaterThan(0.9);
		});
	}
});

test('somebody is always laughing out loud, and more of them than sleep or stare', () => {
	const h = halls[0]!;
	const guests = plan.placesOf(h).filter((p) => p.does === 'sit' && !p.free);
	for (const hour of [13, 14, 16]) {
		let [all, laughs] = [0, 0];
		for (const p of guests) {
			if (p.rank >= fullAt(hour)) continue;
			const g: Guest = {
				hall: h.n,
				table: p.table,
				seat: p.seat,
				bench: p.bench,
				per: 5,
				seed: p.seed,
				child: false
			};
			for (const t of [100, 333, 801]) {
				all++;
				if (CLIPS[turnAt(g, t, hour).clip]!.name === 'laugh') laughs++;
			}
		}
		expect(laughs / all).toBeGreaterThan(0.08);
		expect(laughs / all).toBeLessThan(0.3);
	}
});

test('leather breeches show no skin from the thigh to the waist', () => {
	for (let y = 0.62; y < 1; y += 0.02) expect(socks([0.1, y, 0], PAINT.skin)).toBe(PAINT.bottom);
	expect(socks([0.1, 0.5, 0], PAINT.skin)).toBe(PAINT.skin);
	expect(socks([0.1, 0.3, 0], PAINT.skin)).toBe(PAINT.bag);
});

test('pale skin in a hall has the hue of skin in photographs, and is a third darker', () => {
	const pale = FLUSHED.match(/mix\(vec3\([^)]*\), vec3\(([^)]*)\)/)![1]!
		.split(',')
		.map(Number);
	const skin = [240, 190, 150].map((v, k) => (v / 255) ** 2.2 * pale[k]!);
	const [r = 0, g = 0, b = 0] = skin.map((v) => v ** (1 / 2.2) * 255);
	const hue = ((g - b) / (r - b)) * 60;
	expect(hue).toBeGreaterThan(9);
	expect(hue).toBeLessThan(20);
	expect(r / 240).toBeLessThan(0.9);
});
