// What makes the ways down believable: daylight reaches the steps, one eye does for the street and
// the station, and the people below stand where people can stand.
import { describe, expect, test } from 'bun:test';
import { Color, DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Scene, Vector3 } from 'three';
import type { Arrays } from '../city/pack';
import { RoomLight } from '../engine/rooms/mix';
import { Sheet } from '../engine/rooms/shapes';
import { airFor } from '../engine/air';
import { Light } from '../engine/sky/light';
import { DAY, sunAt } from '../engine/sun';
import type { LightFile, LightMeta } from '../engine/rooms/store';
import { readWays, type UnderMeta } from '../engine/under/data';
import { evenly } from '../engine/under/evenly';
import { fullAt } from '../engine/under/folk';
import { on, whoIsBelow } from '../engine/under/folk/who';
import { luxBelow, luxSeen, StationHall, USED } from '../engine/under/lit';
import { EDGE } from '../engine/under/places';
import { ROOF, underRoof } from '../engine/under/roof';
import { openingsOf, through } from '../engine/under/stations/opening';
import { roomFor } from '../engine/under/stations';
import { frameOf, wallsOf } from '../engine/under/stations/plain';
import { shaft, upright, wellFrame } from '../engine/under/stations/shape';
import { asset } from './read';

const ways = readWays(asset('under') as unknown as { meta: UnderMeta; arrays: Arrays });
const squares = ways.floors.find((f) => f.name === 'marienplatz-1')!;

function lightOf(name: string, set: string): RoomLight {
	const file = asset(`under-${name}`) as unknown as { meta: LightMeta; arrays: Arrays };
	const light = new RoomLight(file as LightFile);
	file.meta.sets.forEach((s, i) => {
		if (s.name === set) light.colours.fill(1, i * 3, i * 3 + 3);
	});
	light.update(0);
	return light;
}

describe('the picture above', () => {
	// render/compose.ts puts the light of sunny walls where a point sees no sky; a ceiling is one.
	test('puts no warm light of sunny walls under a ceiling', () => {
		for (const walls of [new Color(0.95, 0.72, 0.5), new Color(0.5, 0.42, 0.33)]) {
			const strength = underRoof(true, walls);
			const { x, y, z } = ROOF.value;
			const left = [x * walls.r, y * walls.g, z * walls.b].map((v) => v * strength);
			for (const v of left) expect(v).toBeCloseTo(1, 5);
		}
	});
	test('leaves the night and the deep floors alone', () => {
		expect(underRoof(true, new Color(0.12, 0.12, 0.12))).toBeCloseTo(1 / 0.3, 5);
		expect(underRoof(false, new Color(0.95, 0.72, 0.5))).toBe(1);
		expect(ROOF.value.toArray()).toEqual([1, 1, 1]);
	});
});

describe('a station that nobody has baked yet', () => {
	const file = asset('under-isartor-2') as unknown as LightFile;
	const last = (f: LightFile) => f.meta.sets[f.meta.sets.length - 1]!;
	const night = airFor('summer', 'clear', 22, sunAt(DAY.summer, 22));
	const shown = (f: LightFile, name: string) => {
		const hall = new StationHall(roomFor(ways.floors.find((g) => g.name === name)!, ways), () => 0);
		hall.deep = 14;
		hall.lit(f);
		hall.shine(new Light(new Scene()), night);
		return hall;
	};

	test('is as bright as the others for an eye that is used to it, floor and ceiling', () => {
		const real = shown(file, 'isartor-2');
		for (const name of ['rosenheimer-platz', 'hauptbahnhof-s', 'giselastrasse']) {
			const room = roomFor(ways.floors.find((g) => g.name === name)!, ways);
			const even = evenly(room);
			expect(last(even).name).toBe(last(file).name);
			const hall = shown(even, name);
			expect(hall.light!.key / real.light!.key).toBeWithin(0.7, 1.4);
			const { min, size, cell } = even.meta;
			const mid = [0, 2].map((k) => min[k]! + (size[k]! * cell) / 2) as [number, number];
			for (const y of [0.1, 1.6, room.height - 0.1]) {
				const seen = hall.light!.at([mid[0], y, mid[1]]).y / hall.light!.key;
				expect(seen).toBeWithin(0.6, 2.4);
			}
		}
	});
});

describe('a station that a train rolls into at night', () => {
	test('never burns out: the first light one sees is as weak as every one after it', () => {
		const floor = ways.floors.find((f) => f.name === 'marienplatz-2')!;
		const hall = new StationHall(roomFor(floor, ways), () => 0);
		const file = asset('under-marienplatz-2') as unknown as LightFile;
		hall.deep = 14;
		const [light, air] = [
			new Light(new Scene()),
			airFor('summer', 'clear', 22, sunAt(DAY.summer, 22))
		];
		hall.lit(file);
		const { min, size, cell } = file.meta;
		const at = [0, 1, 2].map((k) => min[k]! + (k === 1 ? 1.6 : (size[k]! * cell) / 2));
		const seen = () => hall.light!.at(at as [number, number, number]).y;
		hall.shine(light, air);
		const first = seen();
		for (let i = 0; i < 20; i++) hall.shine(light, air);
		expect(first).toBeGreaterThan(0);
		expect(first / seen()).toBeWithin(0.97, 1.03);
		// So weak that the eye's own exposure for this room shows it, and does not wash it out.
		expect(first).toBeLessThan(hall.light!.key * 6);
	});
});

describe('the ways down', () => {
	test('have the sky on their upper steps and only a little of it at their foot', () => {
		const sky = lightOf(squares.name, 'sky');
		for (const o of openingsOf(frameOf(squares, ways))) {
			const at = (along: number) => {
				const y = (o.high * along) / o.run + 0.7;
				return sky.at([o.foot[0] + o.up[0] * along, y, o.foot[1] + o.up[1] * along]).y;
			};
			expect(at(o.run - 0.6), 'top').toBeGreaterThan(0.2);
			expect(at(0), 'foot').toBeLessThan(at(o.run - 0.6) / 4);
		}
	});

	test('let a ray out through the hole and nowhere else', () => {
		const [o] = openingsOf(frameOf(squares, ways));
		const under = (along: number, y: number): [number, number, number] => [
			o!.foot[0] + o!.up[0] * along,
			y,
			o!.foot[1] + o!.up[1] * along
		];
		expect(through(o!, under(o!.run - 2, o!.high - 1), [0, 1, 0])).toBe(true);
		expect(through(o!, under(0, 1.6), [0, 1, 0])).toBe(false);
		expect(through(o!, under(-6, 1.6), [-o!.up[0], 0.5, -o!.up[1]])).toBe(false);
	});

	test('show the lamps below from the sunny street, and nothing is lifted at night', () => {
		const lamps = lightOf(squares.name, 'candles').key;
		// The meter wants 0.19; the street by day stands at 0.31.
		const below = 0.19 / (lamps * luxBelow(0));
		expect(below / 0.31, 'by day').toBeLessThan(10);
		expect(below / 0.31, 'by day').toBeGreaterThan(2.5);
		expect(luxBelow(1) / 0.016).toBeCloseTo(1, 1);
		for (let n = 0; n < 1; n += 0.05) expect(luxBelow(n + 0.05)).toBeGreaterThan(luxBelow(n));
	});

	test('let an eye in the sun see into the hall, and lose nothing on the way down', () => {
		// Linear light of the hall's pale floor in the street's picture, before the film's curve.
		const lamps = lightOf(squares.name, 'candles').key;
		expect((lamps * luxSeen(0, 0) * 0.33 * 0.31) / 0.6).toBeGreaterThan(0.08);
		expect(luxSeen(0, USED[1])).toBe(luxBelow(0));
		expect(luxSeen(1, 0)).toBe(luxBelow(1));
		for (let deep = 0; deep < 2.2; deep += 0.1)
			expect(luxSeen(0, deep + 0.1)).toBeLessThanOrEqual(luxSeen(0, deep));
	});

	test('have walls up to the pavement on both sides of the lintel', () => {
		const { turn, wells, floor } = frameOf(squares, ways);
		const skin = new MeshBasicMaterial({ side: DoubleSide });
		for (const w of wells.up) {
			const mesh = new Mesh(shaft(w, turn, floor.y, 2.75), skin);
			const { at, up, run, high } = wellFrame(w, turn, floor.y);
			for (const along of [w.hole + 0.08, w.hole + 0.4, run - 0.4])
				for (const side of [-1, 1]) {
					const [x, z] = at(along, 0);
					const way = new Vector3(-up[1] * side, 0, up[0] * side);
					const [hit] = new Raycaster(new Vector3(x, high - 0.08, z), way).intersectObject(mesh);
					expect(hit?.distance ?? 99, `${along} ${side}`).toBeLessThan(w.wide / 2 + 0.005);
				}
		}
	});
});

describe('the walls of a hall', () => {
	test('close the edge of the upper floor behind the last step', () => {
		const skin = new MeshBasicMaterial();
		for (const floor of ways.floors) {
			const { turn, wells } = frameOf(floor, ways);
			for (const w of wells.up) {
				const mesh = new Mesh(shaft(w, turn, floor.y, 2.75), skin);
				const { at, up, run, high } = wellFrame(w, turn, floor.y);
				const [x, z] = at(run - 0.2, 0);
				const way = new Vector3(up[0], 0, up[1]);
				const [hit] = new Raycaster(new Vector3(x, high - 0.1, z), way).intersectObject(mesh);
				expect(hit?.distance ?? 99, `${floor.name} ${w.to}`).toBeLessThan(0.25);
			}
		}
	});

	test('never stand across the steps that lead out of it', () => {
		const skin = new MeshBasicMaterial({ side: DoubleSide });
		let seen = 0;
		for (const floor of ways.floors) {
			const b = frameOf(floor, ways);
			const sheet = new Sheet();
			for (const cell of floor.cells)
				for (const s of wallsOf(b, ways, cell).walls)
					upright(sheet, s.a, s.b, [s.low, s.low], [s.high, s.high], s.along);
			const mesh = new Mesh(sheet.geometry(), skin);
			for (const w of b.wells.up) {
				const { at, up, slope, low } = wellFrame(w, b.turn, floor.y);
				const way = new Vector3(up[0], slope, up[1]).normalize();
				for (const aside of [-0.35, 0, 0.35])
					for (const over of [0.4, 1.6]) {
						const [x, z] = at(0, aside * w.wide);
						const [hit] = new Raycaster(new Vector3(x, low + over, z), way).intersectObject(mesh);
						const along = (hit?.distance ?? 99) / Math.hypot(1, slope);
						expect(along, `${floor.name} ${w.to} ${aside}`).toBeGreaterThan(w.closes);
						seen++;
					}
			}
		}
		expect(seen).toBeGreaterThan(100);
	});
});

describe('people below', () => {
	const own = ways.floors.filter((f) => f.folder === 'marienplatz');
	const { people, lanes } = whoIsBelow(ways, own);

	test('stand on the floor, not over the rails and not in each other', () => {
		const still = people.filter((p) => !p.loop && !p.seated);
		expect(still.length).toBeGreaterThan(150);
		for (const p of still) {
			const floor = own.find((f) => f.y === p.y)!;
			const areas = floor.cells.flatMap((c) => c.floor);
			expect(on(areas, [p.x, p.z])).toBe(true);
			const tracks = ways.halls
				.filter((h) => floor.halls.includes(h.place))
				.flatMap((h) => h.rails.map((r) => ways.tracks.find((t) => t.name === r.track)!));
			for (const t of tracks)
				expect(t.line.nearest(p.x, p.z).off).toBeGreaterThan(EDGE[t.system] + 0.6);
			const near = still.filter((q) => q !== p && q.y === p.y);
			expect(Math.min(...near.map((q) => Math.hypot(p.x - q.x, p.z - q.z)))).toBeGreaterThan(0.6);
		}
	});

	test('walk through the hall under the square without leaving its floor', () => {
		expect(lanes.loops.length).toBeGreaterThan(8);
		const areas = squares.cells.flatMap((c) => c.floor);
		for (let i = 0; i < lanes.at.length; i += 4)
			expect(on(areas, [lanes.at[i]!, lanes.at[i + 2]!])).toBe(true);
	});

	test('are many when work begins and ends, and few at three in the morning', () => {
		expect(fullAt(8)).toBeGreaterThan(0.8);
		expect(fullAt(3)).toBeLessThan(0.1);
		for (let h = 0; h < 24; h += 0.25)
			expect(Math.abs(fullAt(h + 0.25) - fullAt(h))).toBeLessThan(0.12);
	});
});
