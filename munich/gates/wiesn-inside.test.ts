// The plan of the festival halls against the real ones and against the tents that stand outside:
// how many sit where, that every hall fits into its canvas, that nobody sits in a post, that one
// gets from the street to every free place on one's feet, and that no two halls are alike.
import { describe, expect, test } from 'bun:test';
import * as plan from '../engine/wiesn/inside/plan';
import {
	BENCH,
	type Hall,
	hallOf,
	type Pt,
	placesOf,
	SET,
	type Solid,
	STEP,
	TABLE
} from '../engine/wiesn/inside/plan';
import { onField } from '../engine/wiesn/layout';
import { wiesnLand } from '../engine/wiesn/seam';
import {
	inTent,
	LANES,
	offField,
	RIDES,
	SETBACK,
	TENTS,
	toCity,
	toField,
	toLane,
	WHEEL
} from '../engine/wiesn/site';
import { flumeTrack, loopTrack } from '../engine/wiesn/rides/coaster';
import { DROP } from '../engine/wiesn/rides/towers';
import { bigTent } from '../engine/wiesn/tents/tent';
import { Space } from '../engine/move/space';
import { ground } from './read';

const halls = TENTS.map(hallOf);
const height = wiesnLand(ground());
const each = (name: string, check: (h: Hall) => void) =>
	test(name, () => {
		for (const h of halls) check(h);
	});
const sitting = (h: Hall) => placesOf(h).filter((p) => p.does === 'sit');
const within = (s: Solid, x: number, z: number, r: number) =>
	x > s.x0 - r && x < s.x1 + r && z > s.z0 - r && z < s.z1 + r;

describe('the measures', () => {
	test('of tables and benches are those of the real ones', () => {
		expect(TABLE.long).toBe(2.2);
		expect(TABLE.high).toBeCloseTo(0.78, 2);
		expect(TABLE.wide).toBeGreaterThanOrEqual(0.5);
		expect(TABLE.wide).toBeLessThanOrEqual(0.8);
		expect(BENCH.wide).toBe(0.25);
		expect(BENCH.high).toBeCloseTo(0.48, 2);
		// Knees fit between the edge of the table and the bench.
		expect(BENCH.out - BENCH.wide / 2 - TABLE.wide / 2).toBeGreaterThan(0.1);
	});
	each('a big hall seats three to six thousand, eight to ten at a table', (h) => {
		const all = sitting(h).length;
		expect(all).toBeGreaterThan(3000);
		expect(all).toBeLessThan(6000);
		for (const t of h.tables) expect([8, 10]).toContain(t.per * 2);
	});
	each('one place in forty waits for the walker, at the end of a row, in every part', (h) => {
		const all = sitting(h);
		const kept = all.filter((p) => p.free);
		expect(all.length / kept.length).toBeGreaterThan(28);
		expect(all.length / kept.length).toBeLessThan(55);
		for (const zone of ['nave', 'box', 'balcony', 'gallery'])
			expect(kept.some((p) => h.tables[p.table]!.zone === zone)).toBe(true);
	});
	each('rows run along or across, and between two or three tables there is a gap', (h) => {
		const rows = h.tables.filter((t) => t.y < 1 && t.zone !== 'box');
		expect(rows.every((t) => t.along === h.look.along)).toBe(true);
		expect(h.fences.length > 0).toBe(h.look.along);
		if (!h.look.along) return;
		// Nobody has more than two people between himself and the end of his bench's gap.
		for (const t of rows) {
			const line = rows.filter((q) => Math.abs(q.x - t.x) < 0.05 && Math.abs(q.z - t.z) < 4.6);
			const near = line.filter((q) => q.z !== t.z && Math.abs(q.z - t.z) < TABLE.long + 0.1);
			expect(t.ends.length + near.length).toBeGreaterThanOrEqual(2);
		}
	});
	each('two flights lead to the balconies, two to the gallery over the kitchens', (h) => {
		expect(h.stairs).toHaveLength(4);
		expect(h.stairs.filter((s) => s.foot < h.room.z0)).toHaveLength(2);
		for (const s of h.stairs)
			expect(plan.floorAt(h, (s.x0 + s.x1) / 2, 4, s.head - 0.3)).toBeCloseTo(s.y1, 2);
	});
	each('bandstand, balcony, stairs and headroom are fit for people', (h) => {
		expect(h.band.r * 2).toBeGreaterThan(6);
		expect(h.band.r * 2).toBeLessThan(11);
		for (const s of h.stairs) {
			expect((s.y1 - s.y0) / plan.STAIR.steps).toBeLessThan(0.19);
			expect(s.x1 - s.x0).toBeGreaterThan(1.2);
		}
		for (const p of placesOf(h)) expect(plan.overHead(h, p.x, p.y, p.z) - p.y).toBeGreaterThan(2);
	});
});

describe('every hall fits into its tent', () => {
	each('no ceiling comes through the canvas that is drawn', (h) => {
		const { p } = bigTent(h.tent, false);
		// The canvas' own corners lie on the line the plan takes for it.
		const cut = plan.hullCut(h.tent);
		for (const [x, y] of cut) {
			let least = Infinity;
			for (let i = 0; i < p.length; i += 3)
				if (p[i + 2]! < -1) least = Math.min(least, Math.hypot(Math.abs(p[i]!) - x, p[i + 1]! - y));
			expect(least).toBeLessThan(0.02);
		}
		for (let x = -h.half; x <= h.half; x += 0.25)
			expect(plan.ceilingAt(h.tent, h.look, x)).toBeLessThan(plan.hullAt(h.tent, x) - 0.1);
	});
	each('nothing stands outside of it, nothing hangs above the ceiling or in the way', (h) => {
		for (const { x, y, z } of placesOf(h)) {
			expect(Math.abs(x)).toBeLessThan(h.half - 0.2);
			expect(z).toBeLessThan(0);
			expect(z).toBeGreaterThan(-h.tent.deep + 0.3);
			expect(inTent(h.tent, ...(plan.toHallField(h.tent, x, z) as [number, number]))).toBe(true);
			const floor = plan.floorAt(h, x, y + 0.01, z) ?? 0;
			expect(Math.abs(floor - y)).toBeLessThan(0.07);
		}
		for (const s of h.solids) {
			expect(Math.max(-s.x0, s.x1)).toBeLessThanOrEqual(h.tent.wide / 2);
			expect(s.z0).toBeGreaterThanOrEqual(-h.tent.deep);
			expect(s.z1).toBeLessThanOrEqual(0);
			expect(s.y1).toBeGreaterThan(s.y0);
		}
		for (const { kind, at } of h.hung) {
			expect(at[1]).toBeLessThan(plan.ceilingAt(h.tent, h.look, at[0]) + 0.01);
			if (kind !== 'rope') expect(at[1]).toBeGreaterThan(2.3);
		}
	});
	each('its doors are the doors in the painted front', (h) => {
		// Where a door is cut, the front has nothing but the leaves that stand open at its sides.
		const { p } = bigTent(h.tent, true);
		for (const d of h.doors) {
			let edge = 0;
			for (let i = 0; i < p.length; i += 3) {
				const [x, y, z] = [p[i]! - d.x, p[i + 1]!, p[i + 2]!];
				if (Math.abs(z) > 0.45 || y > d.high * 0.6) continue;
				expect(Math.abs(x)).toBeGreaterThan(d.wide / 2 - 0.35);
				if (Math.abs(Math.abs(x) - d.wide / 2) < 0.01) edge++;
			}
			expect(edge).toBeGreaterThan(3);
		}
	});
});

const overlap = (s: Solid, t: Solid, by = 0.005) =>
	s.x0 < t.x1 - by &&
	s.x1 > t.x0 + by &&
	s.z0 < t.z1 - by &&
	s.z1 > t.z0 + by &&
	s.y0 < t.y1 - by &&
	s.y1 > t.y0 + by;

describe('people and things keep out of each other', () => {
	each('no table stands in another, in a post, in a wall or in an aisle', (h) => {
		const own = h.solids.filter((s) => s.what === 'table');
		const rest = h.solids.filter((s) => s.what !== 'table');
		expect(own).toHaveLength(h.tables.length);
		for (const [i, t] of own.entries()) {
			expect(rest.filter((s) => overlap(s, t)).map((s) => s.what)).toEqual([]);
			expect(own.slice(i + 1).some((s) => overlap(s, t))).toBe(false);
			const [x, z] = [(t.x0 + t.x1) / 2, (t.z0 + t.z1) / 2];
			expect(Math.hypot(x - h.band.x, z - h.band.z)).toBeGreaterThan(h.band.r + 1);
			if (t.y0 > 1) continue;
			for (const a of h.aisles) {
				const deep = Math.min(t.x1, a.x1) - Math.max(t.x0, a.x0);
				const long = Math.min(t.z1, a.z1) - Math.max(t.z0, a.z0);
				expect(Math.min(deep, long)).toBeLessThan(0.62);
			}
		}
	});
	each('backs do not touch and shoulders have forty centimetres', (h) => {
		const all = placesOf(h);
		const cells = new Map<string, typeof all>();
		for (const p of all) {
			const key = `${Math.floor(p.x)} ${Math.floor(p.z)} ${p.y > 2.5}`;
			cells.set(key, [...(cells.get(key) ?? []), p]);
		}
		for (const p of all)
			for (let i = -1; i <= 1; i++)
				for (let j = -1; j <= 1; j++)
					for (const q of cells.get(`${Math.floor(p.x) + i} ${Math.floor(p.z) + j} ${p.y > 2.5}`) ??
						[])
						if (q !== p) expect(Math.hypot(p.x - q.x, p.z - q.z)).toBeGreaterThan(0.38);
	});
	each('whoever stands stands free of posts, bars and rails', (h) => {
		for (const p of placesOf(h)) {
			if (p.does === 'sit') continue;
			const at = h.solids.filter(
				(s) => s.y0 < p.y + 1.7 && s.y1 > p.y + 0.4 && within(s, p.x, p.z, 0.16)
			);
			expect(`${p.does} ${at.map((s) => s.what)}`).toBe(`${p.does} `);
		}
	});
	each('waitresses pass everywhere on their rounds', (h) => {
		const rounds = plan.roundsOf(h);
		expect(rounds.length).toBeGreaterThanOrEqual(4);
		const stands = placesOf(h).filter((p) => p.does !== 'sit' && p.y < 1);
		for (const ring of rounds)
			walk([...ring, ring[0]!], 0.2, (x, z) => {
				expect(plan.free(h, x, plan.FLOOR, z)).toBe(true);
				for (const p of stands) expect(Math.hypot(p.x - x, p.z - z)).toBeGreaterThan(0.45);
			});
	});
});

function walk(way: readonly Pt[], step: number, on: (x: number, z: number) => void): void {
	for (let i = 1; i < way.length; i++) {
		const [[x0, z0], [x1, z1]] = [way[i - 1]!, way[i]!];
		const n = Math.max(Math.ceil(Math.hypot(x1 - x0, z1 - z0) / step), 1);
		for (let k = 0; k <= n; k++) on(x0 + ((x1 - x0) * k) / n, z0 + ((z1 - z0) * k) / n);
	}
}

describe('the way in', () => {
	each('leads from the street to every place that is kept free, without a climb', (h) => {
		for (const p of sitting(h).filter((q) => q.free)) {
			let y = 0;
			walk(plan.wayTo(h, p), 0.15, (x, z) => {
				const floor = plan.floorAt(h, x, y + STEP, z) ?? 0;
				expect(Math.abs(floor - y)).toBeLessThan(STEP);
				y = floor;
				expect(`${h.tent.name} ${plan.free(h, x, y, z)}`).toBe(`${h.tent.name} true`);
			});
			expect(y).toBeCloseTo(p.y, 2);
			expect(Math.hypot(p.from![0] - p.x, p.from![1] - p.z)).toBeLessThan(0.75);
		}
	});
	test('is the same in the city’s metres, for the walker of the city', () => {
		const space = new Space(height, []);
		space.rooms.push(plan.tentRooms(height, () => true));
		const field = onField(height);
		for (const h of halls) {
			const level = field(h.tent.side * SETBACK, h.tent.b);
			const way = plan.wayIn(h);
			let y = level;
			walk(way, 0.3, (u, v) => {
				const [x, z] = plan.hallToCity(h.tent, u, v);
				const back = plan.cityToHall(h.tent, x, z);
				expect(Math.hypot(back[0] - u, back[1] - v)).toBeLessThan(1e-6);
				expect(space.free(x, y, z, 0.28, 1.75)).toBe(true);
				y = space.floor(x, y, z);
			});
			expect(y).toBeCloseTo(level + plan.FLOOR, 1);
			// Beside the door one runs into the painted wall, at the side into the canvas.
			for (const [u, v] of [
				[h.tent.wide / 2 - 1, -0.1],
				[h.tent.wide / 2, -30],
				[0, -h.tent.deep + 0.1]
			] as const)
				expect(space.free(...at(h, u, v, level), 0.28, 1.75)).toBe(false);
			// Who flies over the ridge is in the open.
			const over = at(h, 0, -30, level + h.tent.ridge + 1);
			expect(space.free(...over, 0.28, 1.75)).toBe(true);
			expect(space.roofed(...at(h, 1, -12, level))).toBe(true);
			expect(space.roofed(...over)).toBe(false);
		}
	});
	test('is closed when the fair is not there', () => {
		const none = plan.tentRooms(height, () => false);
		const [x, y, z] = at(halls[0]!, 0, -20, height(...toCity(0, 0)));
		expect(none.floor(x, y, z)).toBe(null);
		expect(none.free(x, y, z)).toBe(null);
	});
	test('somebody who looks to the door looks at the street', () => {
		for (const h of halls) {
			const [x, z] = plan.hallToCity(h.tent, 3, -20);
			const heading = plan.headingOf(h.tent, 0);
			const [a0, a1] = [
				toField(x, z)[0],
				toField(x + Math.sin(heading) * 5, z - Math.cos(heading) * 5)[0]
			];
			expect(Math.abs(a0) - Math.abs(a1)).toBeCloseTo(5, 3);
		}
	});
});
const at = (h: Hall, u: number, v: number, y: number): [number, number, number] => {
	const [x, z] = plan.hallToCity(h.tent, u, v);
	return [x, y, z];
};

describe('the day in the halls', () => {
	test('they fill until the evening, sing most at nine and are empty at midnight', () => {
		expect(plan.fullAt(9.9)).toBe(0);
		expect(plan.fullAt(13)).toBeGreaterThan(0.4);
		expect(plan.fullAt(19)).toBe(1);
		expect(plan.fullAt(24)).toBe(0);
		expect(plan.merryAt(11)).toBe(0);
		expect(plan.merryAt(21)).toBeGreaterThan(0.5);
		expect(plan.merryAt(21)).toBeLessThan(0.8);
	});
	each('children are few, and gone by eight', (h) => {
		const all = sitting(h);
		const young = all.filter((p) => plan.isChild(p, 15)).length / all.length;
		expect(young).toBeGreaterThan(0.01);
		expect(young).toBeLessThan(0.06);
		expect(all.some((p) => plan.isChild(p, 20))).toBe(false);
	});
	each('nobody ever takes the walker’s place, and at seven all others are taken', (h) => {
		const all = sitting(h);
		expect(all.some((p) => p.free && plan.isThere(p, 19))).toBe(false);
		expect(all.every((p) => p.free || plan.isThere(p, 19))).toBe(true);
		const noon = all.filter((p) => plan.isThere(p, 12)).length / all.length;
		expect(noon).toBeGreaterThan(0.25);
		expect(noon).toBeLessThan(0.75);
	});
});

test('every hall has a character of its own: at least five kinds, no two alike', () => {
	expect(new Set(halls.map((h) => h.look.kind)).size).toBeGreaterThanOrEqual(5);
	const looks = halls.map(({ look }) =>
		JSON.stringify([look.cloth, look.ceiling, look.drape, look.lamp, look.wood, look.paint])
	);
	expect(new Set(looks).size).toBe(halls.length);
	expect(Object.keys(plan.LOOKS).sort()).toEqual(TENTS.map((t) => t.name).sort());
});
test('a hall is planned in less than a frame or two', () => {
	const began = performance.now();
	for (const t of TENTS) plan.placesOf(hallOf(t));
	expect(performance.now() - began).toBeLessThan(400);
	expect(SET).toBeLessThan(0.8);
});

describe('the rides', () => {
	test('are all in the list, as they are built', () => {
		expect(Object.keys(plan.RIDDEN).sort()).toEqual(RIDES.map((r) => r.name).sort());
		const top = (t: { spots: { p: { y: number } }[] }) => Math.max(...t.spots.map((s) => s.p.y));
		expect(top(loopTrack())).toBeCloseTo(plan.RIDDEN.coaster.ours.high, 0);
		expect(top(flumeTrack())).toBeCloseTo(plan.RIDDEN.mouse.ours.high, 0);
		expect(plan.RIDDEN.drop.ours.high).toBe(DROP);
		expect(plan.RIDDEN.wheel.ours.high).toBe(WHEEL.tall);
		expect(loopTrack().lap).toBeCloseTo(plan.RIDDEN.coaster.ours.lasts, 0);
	});
	test('that are missing have a free place at the show street', () => {
		for (const { a, b, half } of plan.WANTED) {
			expect(a - half[0]).toBeGreaterThanOrEqual(168);
			for (let u = -1; u <= 1; u += 0.1)
				for (let v = -1; v <= 1; v += 0.1) {
					const [p, q] = [a + u * half[0], b + v * half[1]];
					expect(offField(p, q)).toBeLessThan(-7);
					expect(TENTS.some((t) => inTent(t, p, q, 2))).toBe(false);
					for (const lane of LANES) expect(toLane(lane, p, q)).toBeGreaterThan(lane.wide / 2);
				}
			for (const r of [...RIDES, ...plan.WANTED])
				if (r.b !== b)
					expect(
						Math.abs(r.b - b) - r.half[1] - half[1] > 1 || Math.abs(r.a - a) > r.half[0] + half[0]
					).toBe(true);
		}
	});
});
