// Holds the people and the street furniture to the city: human measures, feet that do not slide,
// nobody in a wall or wandering on the road, every mapped lamp in place, and the same second
// always the same picture. An empty street fails every one of these.
import { beforeAll, expect, test } from 'bun:test';
import { PerspectiveCamera, Vector3 } from 'three';
import { Walls } from '../city/outlines';
import { airFor } from '../engine/air';
import type { Frame } from '../engine/part';
import type { Baked, Kit } from '../engine/parts';
import { CATALOG } from '../engine/people/catalog';
import { crowdAt, SCENES } from '../engine/people/crowd';
import { Shown } from '../engine/people/far';
import { thrown } from '../engine/people/lamplight';
import { Library } from '../engine/people/library';
import { PACE } from '../engine/people/loops';
import { B, moved, solve } from '../engine/people/motion/bones';
import { STRIDES, strideFor, walkPose } from '../engine/people/motion/gait';
import { Near, wear } from '../engine/people/near';
import { populate, type Town } from '../engine/people/plan';
import { aspectAt, CYCLE, walks } from '../engine/people/signals';
import { People } from '../engine/people/table';
import { Things } from '../engine/people/things';
import { lookOf, Wardrobe } from '../engine/people/wardrobe';
import { DAY, sunAt } from '../engine/sun';
import { asset, ground, outlines } from './read';

const SEASONS = ['spring', 'summer', 'autumn', 'winter'] as const;
const dry = { rain: 0, snowfall: 0 };
let town: Town;
let people: People;
let walls: Walls;
let baked: Baked;
const height = ground();

beforeAll(() => {
	walls = new Walls(outlines().list);
	baked = {
		ground: asset('ground'),
		buildings: asset('buildings'),
		props: asset('props'),
		streets: asset('streets'),
		lines: asset('lines')
	};
	town = populate({ baked, height, walls } as Kit);
	people = new People(town.people, town.ways, height);
}, 180000);

const place = () => ({ x: 0, y: 0, z: 0, heading: 0 });
/** Everyone who is out at an hour, by number. */
const outAt = (hour: number, season = 'summer', sky = dry) => {
	const crowd = crowdAt({ hour, season, ...sky });
	return town.people.flatMap((_, i) => (people.rank(i) < crowd[people.scene[i]!]! ? [i] : []));
};
const around = (list: number[], x: number, z: number, r: number, time = 0) => {
	const p = place();
	return list.filter((i) => {
		people.whereIs(i, time, p);
		return Math.hypot(p.x - x, p.z - z) < r;
	}).length;
};

test('bodies have human measures in every season', () => {
	for (const season of SEASONS) {
		const adults = town.people.filter((p) => p.kind === 'adult').slice(0, 3000);
		expect(adults.length).toBe(3000);
		const tall = adults.map((p) => lookOf(p, season).scale * 1.77);
		expect(Math.min(...tall)).toBeGreaterThan(1.5);
		expect(Math.max(...tall)).toBeLessThan(1.95);
		const mean = tall.reduce((a, b) => a + b, 0) / tall.length;
		expect(mean).toBeGreaterThan(1.68);
		expect(mean).toBeLessThan(1.77);
	}
});

test('most people come without a pram, a dog or a wheelchair, but some of each are there', () => {
	const share = (kind: string) =>
		town.people.filter((p) => p.kind === kind).length / town.people.length;
	for (const [kind, least, most] of [
		['pram', 0.01, 0.05],
		['dog', 0.01, 0.05],
		['wheelchair', 0.002, 0.02],
		['child', 0.01, 0.08]
	] as const) {
		expect(share(kind)).toBeGreaterThan(least);
		expect(share(kind)).toBeLessThan(most);
	}
});

test('people walk 1.1 to 1.7 metres a second and their feet stay where they step', () => {
	expect(town.ways.loops.length).toBeGreaterThan(500);
	for (const { pace } of town.ways.loops) {
		expect(pace).toBeGreaterThanOrEqual(PACE.least);
		expect(pace).toBeLessThanOrEqual(PACE.most);
		const steps = (pace / STRIDES[strideFor(pace)]!) * 120;
		expect(steps).toBeGreaterThan(95);
		expect(steps).toBeLessThan(140);
	}
	for (const stride of STRIDES) {
		// The ball of the left foot while it is flat: its place on the pavement as the body moves on.
		const spots = Array.from({ length: 9 }, (_, k) => {
			const phase = 0.1 + k * 0.025;
			const bones = solve(walkPose(phase, stride));
			const ball = moved(bones[B.footL]!, [-0.095, 0.01, -0.147]);
			return { z: ball.z - phase * stride, y: ball.y };
		});
		const z = spots.map((s) => s.z);
		expect(Math.max(...z) - Math.min(...z)).toBeLessThan(0.03);
		for (const { y } of spots) expect(Math.abs(y)).toBeLessThan(0.035);
	}
});

test('one stride of the picture is as long as the way walked meanwhile', () => {
	const [a, b] = [place(), place()];
	let tested = 0;
	town.people.forEach((p, i) => {
		if (!p.loop || i % 37) return;
		people.whereIs(i, 500, a);
		people.whereIs(i, 500.1, b);
		const speed = Math.hypot(b.x - a.x, b.z - a.z) / 0.1;
		// On a bend whoever walks on the inside is slower and on the outside faster.
		if (Math.abs(b.heading - a.heading) > 0.01) return;
		expect(speed).toBeGreaterThan(p.loop.pace * 0.9);
		expect(speed).toBeLessThan(p.loop.pace * 1.1);
		tested++;
	});
	expect(tested).toBeGreaterThan(100);
});

test('nobody stands in a wall, and on a road only where a way crosses it', () => {
	const p = place();
	let [inside, driven, all] = [0, 0, 0];
	for (const time of [0, 421, 7777.7])
		for (let i = 0; i < town.people.length; i++) {
			people.whereIs(i, time, p);
			all++;
			if (walls.blocks(p.x, p.z, 0.1)) inside++;
			else if (town.floor.driven(p.x, p.z) && !nearWay(p.x, p.z)) driven++;
		}
	expect(all).toBeGreaterThan(30000);
	expect(inside).toBe(0);
	expect(driven).toBeLessThan(all * 0.0001);
});

/** Whether a mapped footway, square or flight of steps leads over this place. */
let ways: Set<string> | undefined;
function nearWay(x: number, z: number): boolean {
	const key = (a: number, b: number) => `${Math.floor(a / 4)},${Math.floor(b / 4)}`;
	if (!ways) {
		ways = new Set();
		const cars = /primary|secondary|tertiary|residential|service|unclassified|rail/;
		for (const s of town.streets.filter((s) => !cars.test(s.kind)))
			for (let i = 1; i < s.line.length; i++) {
				const [a, b] = [s.line[i - 1]!, s.line[i]!];
				const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2);
				for (let k = 0; k <= n; k++)
					ways.add(key(a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n));
			}
	}
	for (const dx of [-4, 0, 4])
		for (const dz of [-4, 0, 4]) if (ways.has(key(x + dx, z + dz))) return true;
	return false;
}

test('whoever crosses at a light does so while the cars wait', () => {
	const gated = town.people.filter((p) => p.loop?.gates.length);
	expect(gated.length).toBeGreaterThan(20);
	for (const person of gated) {
		const { loop, start } = person;
		const long = loop!.count * loop!.step;
		for (const { from, signal } of loop!.gates) {
			const when = ((from - start + long) % long) / loop!.pace;
			expect(walks(signal.turn, signal, when + (long / loop!.pace) * 3)).toBe(true);
			expect(['red', 'redamber']).toContain(aspectAt(signal.turn, signal, when));
		}
	}
});

test('two roads of one junction are never green together', () => {
	const junctions = new Map(town.signals.map((s) => [s.junction, s]));
	expect(junctions.size).toBeGreaterThan(40);
	for (const s of junctions.values())
		for (let t = 0; t < CYCLE; t += 0.5) {
			const open = [0, 1].filter((turn) => {
				const a = aspectAt(turn as 0 | 1, s, t);
				return (a === 'green' || a === 'amber') && !(turn === 1 && s.alone);
			});
			expect(open.length).toBeLessThan(2);
		}
});

test('the crowd follows the hour, the season and the rain', () => {
	const [night, morning, evening] = [outAt(4), outAt(8), outAt(17)];
	expect(evening.length).toBeGreaterThan(6000);
	expect(morning.length).toBeLessThan(evening.length / 2);
	expect(night.length).toBeLessThan(evening.length / 50);
	expect(outAt(13, 'winter').length).toBeLessThan(outAt(13, 'summer').length);
	expect(outAt(13, 'summer', { rain: 1, snowfall: 0 }).length).toBeLessThan(outAt(13).length * 0.7);
	// Kaufingerstrasse: full at five, empty at four in the morning.
	expect(around(evening, -160, -26, 80)).toBeGreaterThan(300);
	expect(around(night, -160, -26, 80)).toBeLessThan(6);
	// People gather on Marienplatz and sit in the beer garden of the Viktualienmarkt.
	const still = evening.filter((i) => !town.people[i]!.loop);
	expect(around(still, 0, 0, 50)).toBeGreaterThan(40);
	expect(around(still, 62, 242, 40)).toBeGreaterThan(80);
});

test('the same second shows the same people in the same places', () => {
	const again = populate({ baked, height, walls } as Kit);
	const twin = new People(again.people, again.ways, height);
	expect(twin.list.length).toBe(people.list.length);
	const [a, b] = [place(), place()];
	for (let i = 0; i < people.list.length; i += 11) {
		// Other seconds in between must not matter.
		people.whereIs(i, 12, a);
		people.whereIs(i, 3601.25, a);
		twin.whereIs(i, 3601.25, b);
		expect(b).toEqual(a);
	}
	expect(again.things).toEqual(town.things);
}, 180000);

test('in winter the cafe chairs are put away, and nobody sits where they stood', () => {
	const table = SCENES.indexOf('table');
	const guests = (season: string) => outAt(13, season).filter((i) => people.scene[i] === table);
	expect(guests('summer').length).toBeGreaterThan(200);
	expect(guests('winter')).toEqual([]);
});

test('a street lamp lights the paving evenly and not only its own foot', () => {
	const HEIGHT = 4.2;
	const ground = (d: number) => {
		const way = Math.hypot(d, HEIGHT);
		return (thrown(HEIGHT / way) * (HEIGHT / way)) / way ** 2;
	};
	// Between two lamps of a street, eleven metres from each, a street is planned to have a fifth of
	// the light under the lamp; a bare bulb would leave it a twenty-fifth.
	expect((2 * ground(11)) / ground(0)).toBeGreaterThan(0.2);
	for (let d = 1; d < 14; d++) expect(ground(d) / ground(d - 1)).toBeWithin(0.6, 1.35);
	// It throws nothing over the roofs.
	expect(thrown(-0.6)).toBeLessThan(0.45);
});

test('nobody crosses a square of the old town in the dark', () => {
	const lamps = town.things.filter((t) => /^(mast|candelabra|cluster|hung)$/.test(t.kind));
	// Neuhauser Strasse, Marienplatz, Stachus, Viktualienmarkt, Odeonsplatz, Max-Joseph-Platz.
	const squares = [
		[-280, -55],
		[0, 0],
		[-690, -190],
		[62, 246],
		[130, -560],
		[130, -240]
	] as const;
	for (const [x, z] of squares) {
		const dark: number[] = [];
		let seen = 0;
		for (let dx = -28; dx <= 28; dx += 4)
			for (let dz = -28; dz <= 28; dz += 4) {
				if (!town.floor.free(x + dx, z + dz)) continue;
				seen++;
				const far = Math.min(...lamps.map((l) => Math.hypot(l.x - x - dx, l.z - z - dz)));
				if (far > 17) dark.push(far);
			}
		expect(seen).toBeGreaterThan(30);
		// A few of these places are yards behind the houses, which do stay dark.
		expect(dark.length / seen).toBeLessThan(0.08);
	}
	expect(lamps.length).toBeLessThan(2700);
});

test('every mapped lamp, light, bench and post box stands near its place on the map', () => {
	const near = (x: number, z: number, kinds: RegExp, r: number) =>
		town.things.some((t) => kinds.test(t.kind) && Math.hypot(t.x - x, t.z - z) <= r);
	const missing: string[] = [];
	const check = (kind: string, as: RegExp, r: number, least: number) => {
		const spots = town.spots.filter((s) => s.kind === kind);
		expect(spots.length).toBeGreaterThan(least);
		for (const s of spots)
			if (!near(s.x, s.z, as, r)) missing.push(`${kind} ${s.x.toFixed(0)},${s.z.toFixed(0)}`);
	};
	check('lamp', /^(mast|candelabra|cluster|hung)$/, 12, 400);
	check('signal', /^signal/, 17, 150);
	check('postbox', /^postbox$/, 6, 30);
	expect(missing).toEqual([]);
	const benches = town.things.filter((t) => t.kind === 'bench').length;
	expect(benches).toBeGreaterThan(town.spots.filter((s) => s.kind === 'bench').length * 0.97);
});

test('nothing on the pavement stands in a wall or on the road', () => {
	const wrong = town.things.filter(
		(t) =>
			CATALOG[t.kind].room > 0.25 &&
			t.kind !== 'counter' &&
			(walls.blocks(t.x, t.z, 0.02) || town.floor.driven(t.x, t.z))
	);
	expect(town.things.length).toBeGreaterThan(5000);
	expect(wrong.map((t) => `${t.kind} ${t.x.toFixed(1)},${t.z.toFixed(1)}`)).toEqual([]);
});

test('a full street at five fits the budget and nothing is dropped', () => {
	const library = new Library();
	const wardrobe = new Wardrobe(library);
	const looks = people.list.map((p) => lookOf(p, 'summer'));
	looks.forEach((look, i) => people.dress(i, look, 0, 0));
	const outfits = wear(looks, looks.length, wardrobe);
	const near = new Near(people, library, outfits, {}, wardrobe.id('umbrella'));
	const shown = new Shown(people);
	const things = new Things(town.things, library, town.floor, height, {});
	const camera = new PerspectiveCamera(50, 16 / 9, 0.1, 3000);
	const sun = sunAt(DAY.summer, 17);
	const air = airFor('summer', 'clear', 17, sun);
	const crowd = crowdAt({ hour: 17, season: 'summer', ...dry }, new Float32Array(SCENES.length));
	for (const [x, z] of [
		[0, 0],
		[-160, -26],
		[-330, -70],
		[60, 245],
		[155, -560],
		[-715, -180]
	] as const)
		for (let yaw = 0; yaw < 360; yaw += 45) {
			const y = height(x, z) + 1.7;
			const a = (yaw * Math.PI) / 180;
			const look = new Vector3(x + Math.sin(a) * 10, y, z - Math.cos(a) * 10);
			camera.position.set(x, y, z);
			camera.lookAt(look);
			camera.updateMatrixWorld();
			const frame: Frame = { dt: 0, time: 77, camera, look, above: 1.7, sun, air, quality: 'high' };
			near.update(frame, crowd, 0);
			things.update(frame);
			shown.update(frame, crowd);
			const meshes = [near.bodies, near.shadows, things.drawn, things.shadows];
			for (const m of meshes) expect(m.lost).toBe(0);
			// Near bodies throw one shadow, furniture two; everyone in view is a picture, its shadow
			// and the dark under the feet.
			const chunks =
				near.bodies.used + near.shadows.used + things.drawn.used + things.shadows.used * 2;
			const triangles = chunks * 32 + shown.count * 6;
			expect(triangles).toBeGreaterThan(40000);
			expect(triangles).toBeLessThan(400000);
		}
}, 180000);

test('at noon people walk on the pavements of every street, not only where no car drives', () => {
	const noon = outAt(12);
	// Maximilianstrasse and the ring at its corner, seen from the tram stop.
	expect(around(noon, 676, -88, 60)).toBeGreaterThan(35);
	const streets = town.streets.filter(
		({ kind, line }) =>
			/^(secondary|tertiary|residential)$/.test(kind) &&
			line.length > 1 &&
			Math.hypot(line[0]![0], line[0]![1]) < 1000
	);
	expect(streets.length).toBeGreaterThan(200);
	const empty = streets.filter(({ line }) => {
		const [x, z] = line[Math.floor(line.length / 2)]!;
		return around(noon, x, z, 50) < 3;
	});
	expect(empty.length / streets.length).toBeLessThan(0.12);
});

test('some have stopped before a shop window or with their back to a wall', () => {
	const still = town.people.filter((p) => !p.loop && !p.seated && p.place === 'square');
	const wall = (p: (typeof still)[number], way: 1 | -1, far: number) =>
		walls.blocks(p.x + Math.sin(p.heading) * way * far, p.z - Math.cos(p.heading) * way * far, 0.1);
	const looking = still.filter((p) => wall(p, 1, 1.5) && !walls.blocks(p.x, p.z, 0.2));
	const leaning = still.filter((p) => wall(p, -1, 0.7) && !walls.blocks(p.x, p.z, 0.1));
	expect(looking.length).toBeGreaterThan(400);
	expect(leaning.length).toBeGreaterThan(200);
	expect(leaning.filter((p) => p.arms === 'phone').length).toBeGreaterThan(100);
});
