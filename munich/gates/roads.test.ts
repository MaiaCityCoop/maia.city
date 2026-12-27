// Trams, buses and cars on a phone. Without them the streets of a small city are empty, so they
// drive there too, wherever a phone can carry them: lighter than on a computer, and only where that
// city has streets of its own.
import { afterAll, afterEach, beforeAll, expect, setDefaultTimeout, test } from 'bun:test';
import { type BufferAttribute, type CanvasTexture, PerspectiveCamera } from 'three';
import { Walls } from '../city/outlines';
import { Ahead, STEP } from '../engine/guest/ahead';
import { Company } from '../engine/guest/kinds/company';
import type { Lift } from '../engine/guest/lift';
import type { Rides } from '../engine/move/ride';
import type { Cam } from '../engine/move/wish';
import { layStreets } from '../engine/guest/streets';
import { readStands } from '../engine/lines';
import { Stops } from '../engine/lines/stops';
import type { Frame, Part } from '../engine/part';
import { type Kit, PARTS } from '../engine/parts';
import { LAKE, needed, split } from '../engine/pocket';
import { lighten } from '../engine/render/carry';
import { slim } from '../engine/render/slim';
import { type Rung, tooFar } from '../engine/small';
import { Fleet } from '../engine/traffic/fleet';
import { writePaper } from '../engine/traffic/look/paper';
import { buildModels } from '../engine/traffic/models/library';
import { buildPlan, type Plan } from '../engine/traffic/network/plan';
import { parkedIn } from '../engine/traffic/folk/town';
import { bareOf, bridged } from '../engine/riverside/decks';
import type { Place } from '../engine/traffic/parked';
import { World } from '../engine/traffic/sim/world';
import { paperPage } from '../film/weight/paper';
import { Travel } from '../ui/travel';
import { PLACES } from '../ui/places';
import { asset, ground, outlines } from './read';

setDefaultTimeout(200_000);
const at = (name: string) => PLACES.find(({ label }) => label === name)!.at;
const eyeAt = (name: string) => ({ x: at(name)[0], z: at(name)[1] });
const names = (eye: { x: number; z: number }, rung?: Rung) =>
	needed(PARTS, eye, rung).map(({ name }) => name);
/** Where everybody expects to see something drive past. */
const BUSY = [
	...['Marienplatz', 'Odeonsplatz', 'Karlsplatz', 'Sendlinger Tor', 'Isartor', 'Isar bridges'],
	...['Hackerbrücke', 'Oktoberfest', 'Football ground']
];
/** Where the lake or the wave is part of the city that opens: with traffic the wave would weigh 297
 * MB on the card, and a phone gets 290. */
const QUIET = ['Kleinhesseloher See', 'Chinese Tower', 'Eisbach wave'];

test('a phone has traffic and stops wherever it opens, but not at the lake or the wave', () => {
	expect([...BUSY, ...QUIET, 'Viktualienmarkt'].sort()).toEqual(
		PLACES.map(({ label }) => label).sort()
	);
	for (const name of BUSY)
		for (const part of ['traffic', 'stops'] as const)
			expect([name, names(eyeAt(name), 'pocket').includes(part)]).toEqual([name, true]);
	for (const name of QUIET) {
		const here = names(eyeAt(name), 'pocket');
		expect([name, here.includes('traffic'), here.includes('stops')]).toEqual([name, false, false]);
		const wave = PARTS.find((part) => part.name === 'Eisbach wave')!;
		expect(needed([LAKE, wave], eyeAt(name), 'pocket')).toHaveLength(1);
		expect(names(eyeAt(name))).toContain('traffic');
	}
	// Isartor lies between the two walks along the Isar, and has room for one of them.
	const isartor = names(eyeAt('Isartor'), 'pocket');
	expect(isartor).toContain('Isar walk, north');
	expect(isartor).not.toContain('Isar walk, south');
	expect(names(eyeAt('Isar bridges'), 'pocket')).toContain('Isar walk, south');
	for (const { label } of PLACES)
		for (const part of ['traffic', 'stops'] as const)
			expect([label, names(eyeAt(label), 'bare').includes(part)]).toEqual([label, false]);
});

test('one is taken to a tram, a bus and a taxi, from the lake to the middle of the city', () => {
	const was = Object.getOwnPropertyDescriptor(globalThis, 'document');
	const value = { createElement: () => ({ append() {} }) };
	Object.defineProperty(globalThis, 'document', { value, configurable: true });
	try {
		const page = (home: { x: number; z: number }, rung?: Rung) => {
			const went: string[][] = [];
			const stay = { rung, travels: (...to: string[]) => void went.push(to) };
			const world = { hour: 10, season: 'summer', weather: 'clear' };
			const kit = { left: split(PARTS, home, rung).left };
			return { went, travel: new Travel(stay as never, world as never, home, { kit } as never) };
		};
		for (const wish of ['tram', 'bus', 'lift'] as const) {
			const middle = page(eyeAt('Marienplatz'), 'pocket');
			expect([middle.travel.grants(wish, true), middle.travel.for(wish)]).toEqual([true, false]);
			const lake = page(eyeAt('Kleinhesseloher See'), 'pocket');
			expect([lake.travel.grants(wish, false), lake.travel.for(wish)]).toEqual([true, true]);
			expect(lake.went[0]![1]).toBe(wish);
			expect(page(eyeAt('Marienplatz'), 'bare').travel.grants(wish, false)).toBe(false);
			const computer = page(eyeAt('Kleinhesseloher See'));
			expect([computer.travel.grants(wish, true), computer.travel.for(wish)]).toEqual([
				true,
				false
			]);
		}
		// No car drives by the football ground. The nearest that does is in the middle, too far for the
		// small city around it, so the page opens there and has not forgotten what one wanted.
		const south = page(eyeAt('Football ground'), 'pocket');
		expect(south.travel.to(eyeAt('Isar bridges'), {}, 'lift')).toBe(true);
		expect(south.went[0]![1]).toBe('lift');
		expect(south.travel.to(eyeAt('Football ground'), {}, 'tram')).toBe(false);
		// Nobody at the lake is asked whether the streets shall be loaded: they are nowhere and everywhere.
		const { travel } = page(eyeAt('Kleinhesseloher See'), 'pocket');
		travel.show({ ...eyeAt('Kleinhesseloher See'), zoom: 0 });
		expect(travel.button.hidden).toBe(true);
	} finally {
		if (was) Object.defineProperty(globalThis, 'document', was);
		else delete (globalThis as Record<string, unknown>).document;
	}
});

afterEach(() => lighten(false));

test('a small city builds its cars without the degree that is for whoever stands beside one', () => {
	const bytes = (
		list: Iterable<ReturnType<typeof buildModels> extends Map<unknown, infer L> ? L : never>
	) => {
		let sum = 0;
		for (const g of new Set([...list].flat()))
			for (const a of [...Object.values(g.attributes), g.index!]) sum += a.array.byteLength;
		return sum;
	};
	const [whole, small] = [buildModels(), buildModels(1)];
	expect(bytes(small.values())).toBeLessThan(bytes(whole.values()) * 0.45);
	for (const [model, list] of small) {
		const full = whole.get(model)!;
		expect([model, list.length]).toEqual([model, full.length]);
		// Everything but a car is as it was: a tram is large, and light for its size.
		const same = list.map((g, i) => g.index!.count === full[i]!.index!.count);
		const car = full[0]!.index!.count > 25_000 && full.length === 5;
		expect([model, same]).toEqual([model, full.map((_, i) => !(car && i === 0))]);
		// From two steps away it is still a car: wheels, panes and lamps.
		expect(list[0]!.index!.count / 3).toBeGreaterThan(1200);
	}
	const corners = (fleet: Fleet) => fleet.mesh.geometry.index!.count;
	const computer = corners(new Fleet(4));
	lighten(true, 'pocket');
	expect(corners(new Fleet(4))).toBeLessThan(computer * 0.45);
});

const bare = (rung?: Rung) => tooFar(rung && { rung, x: 0, z: 0 });
test('beyond the last kerb of a small city nothing drives, unless one is beside it', () => {
	const camera = new PerspectiveCamera(42, 1);
	const look = (fleet: Fleet, x: number) => {
		camera.position.set(x, 300, 0);
		camera.lookAt(x, 0, -300);
		camera.updateMatrixWorld();
		fleet.look({ camera, quality: 'low' } as Frame);
	};
	for (const small of [undefined, { rung: 'pocket', x: 0, z: 0 } as const]) {
		const fleet = new Fleet(2, small);
		const id = fleet.add('head');
		look(fleet, 0);
		expect(fleet.show(id, 0, 0, -900)).toBe(true);
		expect(fleet.show(id, 0, 0, -1100)).toBe(!small);
		// Whoever has ridden out there in it sees the tram they sit in.
		look(fleet, 1500);
		expect(fleet.show(id, 1500, 250, -60)).toBe(true);
	}
	expect(bare()(0, 9000)).toBe(false);
});

test('what is written is drawn half as wide and high, and its canvas is let go', () => {
	const back = paperPage();
	try {
		const size = ({ image }: CanvasTexture) => [image.width, image.height];
		const whole = writePaper([]) as CanvasTexture;
		expect(size(whole)).toEqual([768, 3840]);
		lighten(true, 'pocket');
		const small = writePaper([]) as CanvasTexture;
		for (const _ of slim(small, 256));
		// Drawn at the size it stays at, and not halved a second time.
		expect(size(small)).toEqual([384, 1920]);
		small.onUpdate!(small);
		expect(size(small)).toEqual([0, 0]);
	} finally {
		back();
	}
});

/** The street side of a city around a place, as the page builds it. */
type Streets = Part & { street: Rides; road: { world: World; parked: Place[] } };
const list = outlines().list;
const walls = new Walls(list);
const baked = Object.fromEntries(
	['streets', 'props', 'lines', 'buildings', 'ground'].map((name) => [name, asset(name)])
) as unknown as Kit['baked'];
const home = eyeAt('Karlsplatz');
let streets: Streets;
let plan: Plan;
/** The same streets as a computer keeps them. */
let full: Plan;
beforeAll(() => {
	lighten(true, 'pocket');
	const small = { rung: 'pocket', ...home } as const;
	const making = layStreets({ baked, height: ground(), walls, small } as Kit);
	let step = making.next();
	while (!step.done) step = making.next();
	streets = step.value as unknown as Streets;
	plan = streets.road.world.plan;
	full = buildPlan(baked, bridged(bareOf(ground())), (x, z, r) => walls.blocks(x, z, r));
	lighten(false);
});
afterAll(() => streets.dispose());

test('cars stand at the kerbs of a small city and nowhere else', () => {
	const { parked } = streets.road;
	const far = parked.map(({ x, z }) => Math.hypot(x - home.x, z - home.z));
	expect(parked.length).toBeGreaterThan(300);
	expect(Math.max(...far)).toBeLessThan(1000);
	// None in the way of a bus either, whose ways a phone cuts short, but only after that.
	const whole = parkedIn(full, ground(), walls, { baked, height: ground(), list });
	const spot = ({ x, z }: Place) => `${x.toFixed(2)},${z.toFixed(2)}`;
	const known = new Set(whole.map(spot));
	expect(parked.filter((p) => !known.has(spot(p)))).toEqual([]);
});

test('a phone keeps the beginning of each bus line, and sends the same buses out', () => {
	const corners = (of: Plan) => of.buses.reduce((sum, { path }) => sum + path.length, 0);
	expect(corners(plan)).toBeLessThan(corners(full) * 0.1);
	const { pools } = streets.road.world.buses.depot;
	expect(pools).toEqual(new World(full).buses.depot.pools);
	expect(pools.some((lines) => lines.length > 1)).toBe(true);
});

test('trams or buses pass within a short walk of every place that has traffic', () => {
	const { paths, rails, busBase } = plan;
	const stands = readStands(baked.lines!);
	for (const name of BUSY) {
		const [x, z] = at(name);
		let near = Number.POSITIVE_INFINITY;
		for (let path = rails; path < busBase + plan.buses.length; path++)
			for (let k = 0; k < paths.samples[path]!; k++) {
				const i = paths.first[path]! + k;
				near = Math.min(near, Math.hypot(paths.x[i]! - x, paths.z[i]! - z));
			}
		expect([name, near < 500, Math.round(near)]).toEqual([name, true, Math.round(near)]);
		const stop = Math.min(...stands.map((s) => Math.hypot(s.x - x, s.z - z)));
		expect([name, stop < 600, Math.round(stop)]).toEqual([name, true, Math.round(stop)]);
	}
});

test('the stops of a small city keep two sheets to read, a quarter as large', () => {
	const back = paperPage();
	try {
		const sheets = () => {
			const part = new Stops({ baked, height: ground() } as never);
			const own = part.object.children.filter((o) => o.name === 'prints of a stop');
			const sizes = own.map((o) => {
				const { map } = (o as unknown as { material: { map: CanvasTexture } }).material;
				return map.image.width * map.image.height;
			});
			part.dispose();
			return sizes;
		};
		expect(sheets()).toEqual(Array(4).fill(1024 * 956));
		lighten(true, 'pocket');
		expect(sheets()).toEqual(Array(2).fill(512 * 478));
	} finally {
		back();
	}
});

test('nobody pays for a lift before they hold out a hand', () => {
	// What the traffic will do is 23 MB of tables, and it is asked for by a hand at the kerb.
	const { world } = streets.road;
	world.to(60, 10);
	const ahead = new Ahead(world);
	expect(ahead.bodies.length).toBe(0);
	ahead.rush(world.now.clock[0]! * STEP, 10);
	expect(ahead.bodies.length).toBeGreaterThan(1e6);
	expect([ahead.first, ahead.last > ahead.first]).toEqual([world.now.clock[0]!, true]);
	// The insides of cars are 11 MB: a phone sends them to its card with the first car that stops, a
	// computer at once, so that no picture comes late.
	const eye = { x: 0, y: 0, z: 0 } as Cam;
	for (const rung of [undefined, 'pocket'] as const) {
		lighten(!!rung, rung);
		const company = new Company();
		const { mesh } = company.garage;
		company.update([], 0, eye, 0);
		expect([rung, mesh.visible]).toEqual([rung, !rung]);
		company.update([{ pose: () => false } as unknown as Lift], 0, eye, 0);
		expect(mesh.visible).toBe(true);
		// Once they are there the page lets go of its own copy.
		const { position } = mesh.geometry.attributes as { position: BufferAttribute };
		position.onUploadCallback();
		expect(position.array.length).toBe(0);
		company.dispose();
	}
});
