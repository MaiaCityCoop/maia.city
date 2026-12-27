// The beer garden as numbers: tables that stand where a table can stand, guests who sit at them, a
// garden that fills and empties with the hour, and models whose faces look outward.
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Vector3 } from 'three';
import { unpack } from '../city/pack';
import { groundAt, isWater, pathNear, toBank } from '../engine/lake/place';
import { chair, folded, served, umbrella } from '../engine/lake/seehaus/cover';
import { drink, plate, pretzel, tray, vessel } from '../engine/lake/seehaus/glasses';
import { floorAt, gravelAt } from '../engine/lake/seehaus/floor';
import { setSteel, setWood } from '../engine/lake/seehaus/furniture';
import { greenery } from '../engine/lake/seehaus/green';
import { LANTERNS, lantern, STRINGS } from '../engine/lake/seehaus/lights';
import { Mould } from '../engine/lake/seehaus/mould';
import {
	crowdNow,
	inside,
	OPEN,
	place,
	room,
	SEATS,
	SERVED,
	SETS,
	TABLE,
	TABLES
} from '../engine/lake/seehaus/plan';
import { drink as drinking, mugAt } from '../engine/lake/seehaus/poses';
import { roofOver } from '../engine/lake/seehaus/roof';
import { setting } from '../engine/lake/seehaus/settings';
import { BLOCKS, FLOOR, TERRACE } from '../engine/lake/seehaus/site';
import { settle, toEdge } from '../engine/lake/seehaus/trodden';
import { onTheirFeet } from '../engine/lake/seehaus/walks';
import { groundPieces } from '../engine/lake/shore/mesh';
import { heightsOf, planOf } from '../engine/lake/shore/plan';
import { SEEHAUS_TREES } from '../engine/lake/seehaus/trees';
import { B, moved, solve } from '../engine/people/motion/bones';

const baked = gunzipSync(readFileSync(new URL('../assets/lake.bin', import.meta.url)));
const { arrays } = unpack(new Uint8Array(baked).buffer as ArrayBuffer);
const plan = planOf(arrays.plan as Uint8Array, heightsOf(arrays.high as Int16Array));
const day = { hour: 19, season: 'summer', rain: 0, snowfall: 0, wet: 0 };

describe('the plan of the beer garden', () => {
	test('has about as many seats as the real one', () => {
		// A set of table and two benches seats eight to ten.
		expect(SETS.length).toBeGreaterThan(240);
		expect(SETS.length).toBeLessThan(330);
		expect(SEATS.length).toBeGreaterThan(1200);
	});

	test('keeps every table out of water, walls, trunks and off the walk along the lake', () => {
		for (const t of SETS)
			for (const along of [-1.1, 0, 1.1])
				for (const across of [-0.76, 0.76]) {
					const [x, z] = place(t, along, across);
					expect(isWater(x, z)).toBe(false);
					expect(toBank(x, z)).toBeGreaterThan(0.4);
					expect(room(x, z)).toBeGreaterThan(0);
					expect(pathNear(x, z).off).toBeGreaterThan(1);
				}
	});

	test('leaves the place before the terrace open, but for the row at the water', () => {
		for (const t of SETS) if (inside(OPEN, t.x, t.z)) expect(t.zone).toBe('front');
	});

	test('lets no two sets overlap', () => {
		SETS.forEach((a, i) => {
			for (const b of SETS.slice(i + 1)) {
				const [dx, dz] = [b.x - a.x, b.z - a.z];
				if (Math.hypot(dx, dz) > 3) continue;
				const [c, s] = [Math.cos(a.turn), Math.sin(a.turn)];
				const free = Math.abs(dx * c + dz * s) > 2.2 || Math.abs(-dx * s + dz * c) > 1.52;
				expect(free).toBe(true);
			}
		});
	});

	test('turns the tables by the water end-on to it', () => {
		const front = SETS.filter((t) => t.zone === 'front');
		expect(front.length).toBeGreaterThan(25);
		for (const t of front) {
			const [near, far] = [place(t, -1.1, 0), place(t, 1.1, 0)];
			expect(toBank(...far) - toBank(...near)).toBeGreaterThan(1.6);
		}
	});

	test('serves on the terrace and nowhere else', () => {
		expect(SERVED.length).toBeGreaterThan(20);
		for (const t of SERVED) expect(inside(TERRACE, t.x, t.z)).toBe(true);
		for (const t of SETS) expect(inside(TERRACE, t.x, t.z)).toBe(false);
	});

	test('puts a lantern between benches, not on one, and strings over heads', () => {
		expect(LANTERNS.length).toBeGreaterThan(6);
		for (const l of LANTERNS) expect(toBank(l.x, l.z)).toBeGreaterThan(0.2);
		for (const { a, b, sag } of STRINGS) {
			const [x, z] = [(a[0] + b[0]) / 2, (a[2] + b[2]) / 2];
			expect((a[1] + b[1]) / 2 - sag - floorAt(x, z)).toBeGreaterThan(2.6);
		}
	});

	test('keeps its trees dry and out of the house', () => {
		for (const t of SEEHAUS_TREES) {
			expect(isWater(t.x, t.z)).toBe(false);
			for (const b of BLOCKS)
				expect(t.x > b.x0 && t.x < b.x1 && t.z > b.z0 && t.z < b.z1).toBe(false);
		}
		expect(FLOOR).toBeGreaterThan(groundAt(1671, -2570));
	});
});

describe('the gravel', () => {
	test('hides the ground under it everywhere', () => {
		let checked = 0;
		for (const { position, index } of groundPieces(plan, groundAt)) {
			settle(position);
			for (let i = 0; i < index.length; i += 3) {
				const corners = [0, 1, 2].map((k) => {
					const v = index[i + k]! * 3;
					return [position[v]!, position[v + 1]!, position[v + 2]!] as const;
				});
				const [x, y, z] = [0, 1, 2].map((k) => corners.reduce((sum, c) => sum + c[k]!, 0) / 3) as [
					number,
					number,
					number
				];
				if (toEdge(x, z) < 1.6 || toBank(x, z) < 0.8 || inside(TERRACE, x, z)) continue;
				checked++;
				expect(y).toBeLessThan(gravelAt(x, z) - 0.004);
			}
		}
		expect(checked).toBeGreaterThan(1000);
	});
});

describe('the ways to the stalls', () => {
	test('lead around every table and come back to where they began', () => {
		const { ways, people } = onTheirFeet();
		expect(ways.loops.length).toBeGreaterThan(3);
		for (const { start, count, step } of ways.loops)
			for (let i = 0; i < count; i++) {
				const [x, , z] = ways.at.slice((start + i) * 4, (start + i) * 4 + 3) as [
					number,
					number,
					number
				];
				const n = (start + ((i + 1) % count)) * 4;
				expect(Math.hypot(ways.at[n]! - x, ways.at[n + 2]! - z)).toBeLessThan(step * 1.7);
				for (const t of TABLES) {
					const [dx, dz] = [x - t.x, z - t.z];
					const [c, s] = [Math.cos(t.turn), Math.sin(t.turn)];
					const on = Math.abs(dx * c + dz * s) < 1.1 && Math.abs(-dx * s + dz * c) < 0.7;
					expect(on).toBe(false);
				}
			}
		expect(people.length).toBeGreaterThan(30);
	});
});

describe('the guests', () => {
	test('sit on a bench and look at their table', () => {
		for (const s of SEATS) {
			const t = TABLES[s.table]!;
			const way = [Math.sin(s.heading), -Math.cos(s.heading)] as const;
			// Straight ahead of them, a step away, is the table's top.
			const [ahead, side] = [s.x + way[0] * TABLE.bench, s.z + way[1] * TABLE.bench];
			const [dx, dz] = [ahead - t.x, side - t.z];
			expect(Math.abs(-dx * Math.sin(t.turn) + dz * Math.cos(t.turn))).toBeLessThan(0.3);
		}
	});

	test('come for the evening, stay away from rain and frost', () => {
		expect(crowdNow(day)).toBeGreaterThan(0.95);
		const noon = crowdNow({ ...day, hour: 12.5 });
		expect(noon).toBeGreaterThan(0.35);
		expect(noon).toBeLessThan(0.6);
		expect(crowdNow({ ...day, hour: 4 })).toBe(0);
		expect(crowdNow({ ...day, rain: 0.7, wet: 1 })).toBeLessThan(0.05);
		expect(crowdNow({ ...day, season: 'winter' })).toBe(0);
	});

	test('bring the mug from the table to the mouth and back', () => {
		const lip = (phase: number) => new Vector3(0, 0.19, 0.046).applyMatrix4(mugAt(phase));
		const mouth = (phase: number) => moved(solve(drinking(phase))[B.head]!, [0, 1.6, -0.1]);
		expect(new Vector3().applyMatrix4(mugAt(0)).y).toBeCloseTo(TABLE.high, 1);
		expect(lip(0.33).distanceTo(mouth(0.33))).toBeLessThan(0.09);
		expect(mugAt(0.999).elements[13]).toBeCloseTo(mugAt(0).elements[13]!, 2);
	});
});

/** The room a closed model encloses: positive only if its faces look outward. */
function volume(m: Mould): number {
	const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
	let sum = 0;
	for (let i = 0; i < m.index.length; i += 3) {
		a.fromArray(m.p, m.index[i]! * 3);
		b.fromArray(m.p, m.index[i + 1]! * 3);
		c.fromArray(m.p, m.index[i + 2]! * 3);
		sum += a.dot(b.cross(c)) / 6;
	}
	return sum;
}
/** Share of the triangles whose winding and stored normal agree. */
function agreed(m: Mould): number {
	const [a, b, c, n] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
	let [good, all] = [0, 0];
	for (let i = 0; i < m.index.length; i += 3) {
		a.fromArray(m.p, m.index[i]! * 3);
		b.fromArray(m.p, m.index[i + 1]! * 3).sub(a);
		c.fromArray(m.p, m.index[i + 2]! * 3).sub(a);
		if (b.cross(c).length() < 1e-9) continue;
		n.fromArray(m.n, m.index[i]! * 3);
		all++;
		if (b.dot(n) > 0) good++;
	}
	return good / all;
}

describe('the models', () => {
	test('look outward', () => {
		expect(volume(new Mould().box([0, 0, 0], [1, 2, 3], 0.4))).toBeCloseTo(6, 5);
		// Round corners take less than a hundredth of a table's top away.
		expect(volume(new Mould().slab([0, 0, 0], 2.2, 0.03, 0.7, 0.055))).toBeCloseTo(0.0459, 3);
		const all = {
			wood: setWood(true),
			steel: setSteel(true),
			mug: vessel('mug', 12),
			half: vessel('half', 12),
			beer: drink('mug', 12),
			pretzel: pretzel(true),
			tray: tray(),
			plate: plate(0),
			mast: umbrella().mast,
			canopy: umbrella().roof,
			folded: folded(),
			chair: chair().wood,
			frame: chair().frame,
			linen: served().linen,
			iron: lantern().iron,
			mats: setting(0),
			phone: setting(1),
			cutlery: setting(2)
		};
		const wrong = Object.entries(all).filter(([, m]) => agreed(m) < 0.97 || volume(m) < 0);
		// Tubs stand open below, far from the origin: for them the winding alone tells.
		expect(agreed(greenery().pots)).toBe(1);
		expect(wrong.map(([name, m]) => `${name} ${agreed(m).toFixed(2)} ${volume(m)}`)).toEqual([]);
	});

	test('close the roof over every block, higher in the middle than at the eaves', () => {
		for (const b of BLOCKS) {
			const m = new Mould();
			roofOver(m, b, {});
			expect(agreed(m)).toBeGreaterThan(0.95);
			const tops = m.p.filter((_, i) => i % 3 === 1);
			expect(Math.max(...tops)).toBeGreaterThan(FLOOR + b.eaves + b.climb);
			expect(Math.min(...tops)).toBeGreaterThan(FLOOR + b.eaves - 0.3);
		}
	});

	test('cost little from afar', () => {
		expect(setWood(false).index.length / 3).toBeLessThan(40);
		expect(drink('half', 7).index.length / 3).toBeLessThan(150);
	});
});
