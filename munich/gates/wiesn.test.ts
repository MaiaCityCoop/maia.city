// The Theresienwiese against the real one: how large the field is, how high the Bavaria and her
// hall are, that tents, booths and rides keep out of each other's way and out of the lanes, that
// nothing floats, that nobody walks through a wall, and what all of it costs.
import { describe, expect, test } from 'bun:test';
import { MeshStandardMaterial, ShaderLib, Vector3 } from 'three';
import { Near } from '../engine/people/near';
import { everybody, STREAMS } from '../engine/wiesn/crowd/places';
import { bakePoses, CLIPS, WIDTH } from '../engine/people/motion/clips';
import { fairPoses } from '../engine/wiesn/crowd';
import { inTracht } from '../engine/wiesn/crowd/tracht.glsl';
import { crowdAt, isOpen, lampsAt } from '../engine/wiesn/fest';
import { isBare, open, toTar } from '../engine/wiesn/field/plan';
import { sheet } from '../engine/wiesn/field/ground';
import { bavariaTop } from '../engine/wiesn/hill/bavaria';
import { columns } from '../engine/wiesn/hill/hall';
import { CHEEK, stairs } from '../engine/wiesn/hill/stairs';
import { fairThings, gardens, hillThings, onField } from '../engine/wiesn/layout';
import { skyFill } from '../engine/wiesn/look/light';
import { letterOf } from '../engine/wiesn/look/script';
import { GOODS, SHOWS } from '../engine/wiesn/look/signs';
import { Yard } from '../engine/wiesn/look/yard';
import { Rides } from '../engine/wiesn/rides';
import { flumeTrack, loopTrack } from '../engine/wiesn/rides/coaster';
import { DROP, dropHeight } from '../engine/wiesn/rides/towers';
import { AXLE } from '../engine/wiesn/rides/wheel';
import { atWiesn, clearOfWiesn, LEVEL, onHill, wiesnBodies, wiesnLand } from '../engine/wiesn/seam';
import { backyards, roofed } from '../engine/wiesn/stalls/yards';
import { caravan, lorry } from '../engine/wiesn/stalls/sheds';
import {
	BAVARIA,
	BOOTHS,
	HALL,
	inTent,
	LANES,
	MASTS,
	offField,
	RIDES,
	STAIRS,
	TENTS,
	toCity,
	toField,
	toLane,
	WHEEL
} from '../engine/wiesn/site';
import { asset, ground, outlines } from './read';

const plain = ground();
const height = wiesnLand(plain);
const field = onField(height);

describe('the field', () => {
	test('is an oval of about 42 hectares, a kilometre long at most', () => {
		let cells = 0;
		let [north, south] = [0, 0];
		for (let a = -300; a < 400; a += 4)
			for (let b = -650; b < 500; b += 4)
				if (offField(a, b) < 0) {
					cells++;
					[north, south] = [Math.min(north, b), Math.max(south, b)];
				}
		const hectares = (cells * 16) / 10_000;
		expect(hectares).toBeGreaterThan(33);
		expect(hectares).toBeLessThan(44);
		expect(south - north).toBeGreaterThan(850);
		expect(south - north).toBeLessThan(1000);
	});
	test('its own metres and the city’s are the same place', () => {
		for (const [a, b] of [
			[0, 0],
			[120, -300],
			[-200, 40]
		] as const) {
			const back = toField(...toCity(a, b));
			expect(Math.hypot(back[0] - a, back[1] - b)).toBeLessThan(1e-6);
		}
	});
	test('is level, and the land around meets it without a step', () => {
		for (const t of TENTS) expect(field(t.side * 60, t.b)).toBeCloseTo(LEVEL.field, 2);
		let steepest = 0;
		for (let x = -2330; x < -1560; x += 3)
			for (let z = 60; z < 1260; z += 3) {
				const [a] = toField(x, z);
				// The whole west is a slope as steep as grass can be mown, ten metres in thirty.
				const most = a < -135 ? 0.75 : 0.42;
				const rise = Math.abs(height(x + 1, z) - height(x, z));
				steepest = Math.max(steepest, rise / most);
			}
		expect(steepest).toBeLessThan(1);
		expect(height(-1200, 300)).toBe(plain(-1200, 300));
	});
	test('the hall stands a good ten metres over it', () => {
		expect(field(HALL.a, 0) - field(0, 0)).toBeGreaterThan(9);
	});
	test('what stood there on the map makes room, and nothing else does', () => {
		const { list } = outlines();
		const gone = wiesnBodies(list);
		expect(gone.size).toBeGreaterThan(5);
		expect(gone.size).toBeLessThan(60);
		const { arrays } = asset('props');
		const kept = clearOfWiesn(arrays);
		const count = (all: typeof arrays) => Object.values(all).reduce((n, v) => n + v.length, 0);
		expect(count(kept)).toBeGreaterThan(count(arrays) * 0.95);
	});
});

describe('the Bavaria and her hall', () => {
	test('stand as high as the real ones', () => {
		expect(BAVARIA.foot + BAVARIA.tall).toBeCloseTo(27.44, 1);
		const { top, low } = bavariaTop();
		expect(top).toBeGreaterThan(27);
		expect(top).toBeLessThan(28);
		expect(low).toBeLessThan(0);
		expect(columns()).toHaveLength(48);
		expect(new Set(columns().map((c) => c.map((v) => v.toFixed(2)).join())).size).toBe(48);
	});
	test('the columns stand half their height apart, as on the photograph', () => {
		const front = columns().filter((c) => c[1] > HALL.deep / 2 - 1 && c[0] > 0);
		expect(front).toHaveLength(4);
		const court = columns().filter((c) => Math.abs(c[1] - columns()[10]![1]) < 0.01);
		for (const row of [front, court]) {
			const xs = row.map((c) => c[0]).sort((a, b) => a - b);
			for (const [i, x] of xs.slice(1).entries()) {
				const apart = (x - xs[i]!) / HALL.column.tall;
				expect(apart).toBeGreaterThan(0.42);
				expect(apart).toBeLessThan(0.56);
			}
		}
	});
	test('she stands on the terrace, clear of the hall', () => {
		expect(onHill(BAVARIA.a, 0)).toBe(true);
		expect(Math.abs(field(BAVARIA.a + 4, 0) - field(HALL.a, 0))).toBeLessThan(0.3);
		for (const [x, z] of columns())
			expect(Math.max(Math.abs(x), Math.abs(HALL.a + z - BAVARIA.a))).toBeGreaterThan(5);
	});
});

describe('the way up to her', () => {
	test('no grass grows on the stone walls beside it, and the lawn begins next to them', () => {
		for (const side of [-1, 1])
			for (let a = STAIRS.from + 1; a < STAIRS.to; a += 2) {
				expect(isBare(a, side * (STAIRS.half + CHEEK - 0.1))).toBe(true);
				expect(isBare(a, side * (STAIRS.half + CHEEK + 1.6))).toBe(false);
			}
	});
	test('is a flight of steps as wide as her stone, and no lawn covers it', () => {
		const { p, n } = stairs(field);
		const rise = field(STAIRS.from - 1, 0) - field(STAIRS.to + 2, 0);
		expect(rise).toBeGreaterThan(8);
		expect(rise).toBeLessThan(10.5);
		expect(2 * STAIRS.half).toBeLessThan(9);
		// The highest tread at a place against the drawn ground under the middle of the stairs.
		const land = sheet(height).getAttribute('position');
		const under = new Map<number, number>();
		for (let i = 0; i < land.count; i++) {
			const [a, b] = toField(land.getX(i), land.getZ(i));
			if (Math.abs(b) < 1) under.set(Math.round(a * 10), land.getY(i));
		}
		let seen = 0;
		for (let i = 0; i < p.length; i += 3) {
			const [a, y, b] = [p[i]!, p[i + 1]!, p[i + 2]!];
			// The side walls of the ramps reach into the ground on purpose.
			if (Math.abs(b) > STAIRS.half || Math.abs(n[i + 2]!) > 0.9) continue;
			for (const [at, low] of under)
				if (Math.abs(at / 10 - a) < 0.3) {
					expect(y).toBeGreaterThan(low);
					seen++;
				}
		}
		expect(seen).toBeGreaterThan(20);
	});
});

describe('the fair', () => {
	test('every name over a door can be written in full', () => {
		for (const name of [...TENTS.map((t) => t.name), ...GOODS, ...SHOWS])
			for (const sign of name)
				if (sign !== ' ') expect([sign, !!letterOf(sign)]).toEqual([sign, true]);
	});
	const crossing = LANES.filter((l) => l.name !== 'central' && l.name !== 'south');
	test('is there in autumn, and whenever it is asked for', () => {
		expect([isOpen('autumn'), isOpen('summer')]).toEqual([true, false]);
		expect(crowdAt(17)).toBeGreaterThan(0.9);
		expect(crowdAt(4)).toBeLessThan(0.1);
		expect([lampsAt(21, 1), lampsAt(14, 0)]).toEqual([1, 0]);
	});
	test('tents keep out of lanes, rides and each other', () => {
		for (const t of TENTS) {
			for (const lane of crossing)
				for (let k = 0; k <= 60; k++) {
					const [a, b] = [0, 1].map(
						(i) => lane.from[i]! + ((lane.to[i]! - lane.from[i]!) * k) / 60
					) as [number, number];
					expect(inTent(t, a, b, lane.wide / 2 - 0.5)).toBe(false);
				}
			for (const r of RIDES) expect(inTent(t, r.a - r.half[0], r.b, 1)).toBe(false);
			for (const u of TENTS)
				if (u !== t && u.side === t.side)
					expect(Math.abs(u.b - t.b)).toBeGreaterThan((u.wide + t.wide) / 2 + 8);
			for (const [a, b] of [
				[t.side * 21.5, t.b - t.wide / 2],
				[t.side * (21.5 + t.deep), t.b + t.wide / 2]
			] as const)
				expect(offField(a, b)).toBeLessThan(-3);
		}
	});
	test('booths and masts leave the lanes and each other alone', () => {
		expect(BOOTHS.length).toBeGreaterThan(90);
		for (const s of BOOTHS) {
			expect(TENTS.some((t) => inTent(t, s.a, s.b, s.long / 2))).toBe(false);
			expect(toLane(LANES[0]!, s.a, s.b)).toBeGreaterThan(12.4);
			for (const o of BOOTHS)
				if (o !== s && Math.abs(o.a - s.a) < 6)
					expect(Math.abs(o.b - s.b)).toBeGreaterThan((o.long + s.long) / 2);
		}
		for (const m of MASTS) expect(open(...m, 0.2)).toBe(true);
	});
	test('a tent has a roof of one colour: ten are cream, two are green', () => {
		for (const t of TENTS) expect(t.cloth[0]).toBe(t.cloth[1]);
		const rgb = TENTS.map(({ cloth: [c] }) => [c >> 16, (c >> 8) & 255, c & 255] as const);
		// Cream as on the photograph from the air: pale, and warmer than white.
		expect(rgb.filter(([r, g, b]) => r > 215 && r > g && g > b && b > 165)).toHaveLength(10);
		expect(rgb.filter(([r, g, b]) => g > r && g > b)).toHaveLength(2);
	});
	test('half of the ground lies under roofs, and the way to the statue is free', () => {
		const spots = backyards();
		const fronts = TENTS.reduce((n, t) => n + t.wide * t.deep, 0);
		const stalls = BOOTHS.reduce((n, s) => n + s.long * 4, 0);
		const rides = RIDES.reduce((n, r) => n + 4 * r.half[0] * r.half[1], 0);
		expect(roofed(spots, fronts + stalls + rides)).toBeGreaterThan(0.5);
		for (const s of spots) if (s.a < -104) expect(Math.abs(s.b)).toBeGreaterThan(59);
	});
	test('caravans and lorries stand on wheels that touch the ground', () => {
		for (const make of [caravan, lorry]) {
			const { p } = make(true);
			const ys = p.filter((_, i) => i % 3 === 1);
			expect(ys.reduce((a, b) => Math.min(a, b))).toBeCloseTo(0, 2);
		}
	});
	test('the shade under a clear sky is as bright as on a photograph, and the night dark', () => {
		expect(skyFill({ night: 0, cover: 0.16, fog: 0 }, true)).toBeGreaterThan(2);
		// The empty field in summer: hardly more than the sky gives.
		expect(skyFill({ night: 0, cover: 0.16, fog: 0 }, false)).toBeLessThan(1.3);
		expect(skyFill({ night: 0, cover: 0.95, fog: 0 }, true)).toBe(1);
		expect(skyFill({ night: 1, cover: 0.16, fog: 0 }, true)).toBe(1);
	});
});

describe('the rides', () => {
	test('rides stand on the field and beside each other', () => {
		RIDES.forEach((r, i) => {
			for (const [u, v] of [
				[-1, -1],
				[1, -1],
				[1, 1],
				[-1, 1]
			] as const)
				expect(offField(r.a + u * r.half[0], r.b + v * r.half[1])).toBeLessThan(0);
			for (const o of RIDES.slice(i + 1)) {
				const [a, b] = [Math.abs(o.a - r.a), Math.abs(o.b - r.b)];
				expect(a >= o.half[0] + r.half[0] || b >= o.half[1] + r.half[1]).toBe(true);
			}
		});
	});
	test('the big wheel is 50 metres high and clears the ground', () => {
		expect(AXLE + WHEEL.r).toBeGreaterThan(48.5);
		expect(AXLE + WHEEL.r).toBeLessThan(50);
		expect(AXLE - WHEEL.r - 2.8).toBeGreaterThan(-0.4);
	});
	test('cars stay on their track and guests on their seats', () => {
		for (const track of [loopTrack(), flumeTrack()]) {
			const ys = track.spots.map((s) => s.p.y);
			expect(Math.min(...ys)).toBeGreaterThan(0.9);
			track.spots.forEach((s, i) => {
				const next = track.spots[(i + 1) % track.spots.length]!;
				expect(s.p.distanceTo(next.p)).toBeLessThan(track.step * 1.6);
				expect(s.way.dot(next.way)).toBeGreaterThan(0.75);
			});
		}
		for (let t = 0; t < 104; t += 0.05) {
			expect(dropHeight(t)).toBeGreaterThan(0.8);
			expect(dropHeight(t)).toBeLessThan(DROP);
			if (t % 52 < 51.9) expect(Math.abs(dropHeight(t + 0.05) - dropHeight(t))).toBeLessThan(1.7);
		}
	});
});

describe('the people', () => {
	const { ways, people } = everybody(height);
	test('are thousands, on their feet and on benches', () => {
		expect(people.length).toBeGreaterThan(6000);
		expect(people.length).toBeLessThan(14_000);
		expect(people.filter((p) => p.seated).length).toBeGreaterThan(1500);
	});
	test('sit on benches only: who talks in the lanes stands upright', () => {
		const [fair, city] = [fairPoses(), bakePoses()];
		const { row, poses } = CLIPS.find(({ name }) => name === 'talk')!;
		const [from, to] = [row * WIDTH * 4, (row + poses) * WIDTH * 4];
		expect(fair.subarray(from, to)).toEqual(city.subarray(from, to));
		for (const p of people) {
			if (p.place === 'table') expect(p.doing).not.toBe('talk');
			else if (!p.loop) expect(['stand', 'talk']).toContain(p.doing);
		}
	});
	test('walk in the open, never through a tent, a booth or a ride', () => {
		for (let i = 0; i < ways.at.length; i += 4) {
			const [x, y, z] = [ways.at[i]!, ways.at[i + 1]!, ways.at[i + 2]!];
			expect(open(...toField(x, z), 0.1)).toBe(true);
			expect(Math.abs(y - height(x, z))).toBeLessThan(0.01);
		}
		expect(ways.loops.length).toBeGreaterThan(STREAMS.length);
	});
	test('stand before the counters and not in them', () => {
		const standing = people.filter((p) => !p.loop && !p.seated);
		const above = standing.filter((p) => onHill(...toField(p.x, p.z)));
		const inside = standing.filter((p) => !above.includes(p) && !open(...toField(p.x, p.z), 0));
		expect(inside.length).toBe(0);
		// Up on the slope and the terrace they keep before her stone and the hall.
		expect(above.length).toBeGreaterThan(60);
		for (const p of above) expect(toField(p.x, p.z)[0]).toBeGreaterThan(BAVARIA.a + 6);
		for (const t of gardens().tables) expect(open(t.a, t.b, 0.2)).toBe(true);
	});
});

describe('what it costs', () => {
	const [hill, fair] = [new Yard(), new Yard()];
	for (const _ of hillThings(hill, field)) void _;
	for (const _ of fairThings(fair, field)) void _;
	const rides = new Rides(fair);
	for (const _ of rides.raise(field)) void _;
	const meshes = [hill, fair].map((y) => y.build(new MeshStandardMaterial(), 'yard'));

	test('nothing hangs in the air or sinks away', () => {
		for (const y of [hill, fair])
			for (const { x, z, low } of y.feet()) {
				if (low === null) continue;
				expect(low - field(x, z)).toBeLessThan(0.12);
				expect(low - field(x, z)).toBeGreaterThan(-3.5);
			}
	});
	test('two draw calls, few enough triangles near by and far away', () => {
		const seen = (at: [number, number, number]) => {
			for (const y of [hill, fair]) y.see(new Vector3(...at));
			return hill.shown() + fair.shown();
		};
		expect(meshes).toHaveLength(2);
		expect(seen([0, -5, -350])).toBeLessThan(400_000);
		expect(seen([-180, 6, 0])).toBeLessThan(400_000);
		expect(seen([700, 200, 700])).toBeLessThan(160_000);
	});
	test('is nowhere near anybody who is elsewhere', () => {
		expect(atWiesn(0, 0)).toBe(false);
		expect(toTar(0, -200)).toBeLessThan(0);
	});
});

describe('the clothes of the fair', () => {
	test('find what they hold on to in the city’s shader for people', () => {
		const nothing = {} as never;
		const near = new Near(nothing, nothing, nothing, {}, 0);
		const m = inTracht(near.bodies.material as MeshStandardMaterial);
		const { vertexShader, fragmentShader } = ShaderLib.standard;
		const shader = { vertexShader, fragmentShader, uniforms: {} };
		m.onBeforeCompile(shader as never, nothing);
		expect(shader.vertexShader).toContain('vWho = id;');
		expect(shader.vertexShader).toContain('flat varying int vWho;');
		expect(shader.fragmentShader).toContain('sew();\n');
		expect(shader.fragmentShader.match(/void sew\(\)/g)).toHaveLength(1);
		expect(shader.fragmentShader.match(/varying vec3 vTint;/g)).toHaveLength(1);
	});
});
