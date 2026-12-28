// Cars, trams and buses are there wherever one goes in a small city, as many and the same ones as in
// the whole one, out of a pool that is no larger than what stands around one place. Nothing of it
// asks where the page was opened.
import { afterAll, beforeAll, expect, test } from 'bun:test';
import type { Turn } from '../engine/part';
import type { Kit } from '../engine/parts';
import { townOf } from '../engine/people/plan/kept';
import { lighten } from '../engine/render/carry';
import { Queue } from '../engine/render/queue';
import { GROWN } from '../engine/small';
import { BOUND } from '../engine/stream/budget';
import { BUS_LINES } from '../engine/traffic/look/paper';
import { INKS } from '../engine/traffic/look/sheet';
import {
	AWAY,
	type At,
	drawnBy,
	HOME,
	mapOf,
	near,
	opened,
	pageOf,
	sees,
	type Streets,
	streetsOf
} from './stream-moving/town';
import { paperPage } from '../film/weight/paper';

const back = paperPage();
lighten(true, 'pocket');
type Land = Pick<Kit, 'baked' | 'height' | 'walls'>;
/** The map as a computer has it, and as a phone's page has cut it. */
let [kit, page] = [] as unknown as [Land, Land];
/** Milliseconds of each piece in which the traffic and the town around it were laid. */
const pieces: number[] = [];
/** What a page works off beside its pictures. */
const queue = new Queue();
let [phone, computer] = [] as unknown as [Streets, Streets];
beforeAll(async () => {
	kit = await mapOf();
	const small = opened(HOME);
	const turn: Turn = async (work) => {
		let made: unknown;
		await queue.add(
			(function* () {
				made = yield* work();
			})()
		);
		return made as never;
	};
	page = pageOf(kit, small);
	phone = streetsOf(page, small, turn, pieces);
	computer = streetsOf(kit);
}, 100_000);
afterAll(() => {
	lighten(false);
	back();
});
/** Metres up to which everything has to be there: farther out it comes and goes. */
const ALL = GROWN.pocket - 100;
const time = 1260;
/** Looks round in all four directions, for as many pictures as it takes until everything has come:
 * who drives or is parked there, or what people have left beside the cars. */
function look(streets: Streets, at: At, metres = ALL, left = false, pictures = 60) {
	const all = new Set<string>();
	for (let k = 0; k < pictures; k++) streets.update(sees(at, kit.height, { time, dt: 0 }));
	while (queue.work(0));
	for (const yaw of [0, 1.5, 3, 4.5]) {
		streets.update(sees(at, kit.height, { time, yaw, dt: 0 }));
		const drawn = drawnBy(streets).filter((it) => it.left === left);
		for (const it of near(drawn, at, metres)) all.add(it);
	}
	return [...all].sort();
}

test('nothing that moves is bound to the place where the page opened', () => {
	for (const name of ['people', 'stops', 'traffic']) expect(BOUND).not.toContain(name);
});

test('the plan of everybody who moves is laid in small pieces, none of which holds up the picture', () => {
	const all = pieces.reduce((sum, ms) => sum + ms, 0);
	const [longest, second] = pieces.toSorted((a, b) => b - a) as [number, number];
	console.log('laid in', pieces.length, { all, longest, second });
	expect(pieces.length).toBeGreaterThan(5000);
	// In one go a single step of it took a quarter of the whole. The machine of a gate has others to
	// serve too, so one piece may be interrupted.
	expect(second / all).toBeLessThan(0.02);
});

test('on a phone the ground of the streets lies folded as soon as the cars have their places', () => {
	const { floor } = townOf({ baked: page.baked, height: page.height, list: page.walls.list });
	// All others are still to come then, and the page has the least room of all while it opens.
	expect(floor.bytes).toBeLessThan(5e6);
});

test('the inks of the cockpits lie on a line of the sheet that no tram and no bus has', () => {
	const boards = phone.road.world.plan.tramSigns.length + BUS_LINES.length;
	expect([boards > 20, boards <= INKS]).toEqual([true, true]);
});

test('the traffic of a phone comes to its second in small steps, beside the picture', () => {
	const { world } = phone.road;
	const see = (at: number) => phone.update(sees(HOME, kit.height, { time: at }));
	let from = performance.now();
	see(time);
	const first = performance.now() - from;
	const driving = () => world.now.path.some((path) => path !== -1);
	expect([world.there, drawnBy(phone).some(({ left }) => !left)]).toEqual([false, true]);
	const steps: number[] = [];
	let now = time;
	for (let more = true; more; now += 1 / 30) {
		see(now);
		from = performance.now();
		more = queue.work(0);
		steps.push(performance.now() - from);
	}
	see(now);
	expect([world.there, driving()]).toEqual([true, true]);
	expect(world.now.clock[0]).toBe(Math.floor(now / 0.2 + 1e-4));
	expect(steps.length).toBeGreaterThan(400);
	expect(steps.length).toBeLessThan(1500);
	const sorted = steps.toSorted((a, b) => a - b);
	const [half, most] = [0.5, 0.99].map((share) => sorted[Math.floor(share * steps.length)]!);
	console.log('comes in', steps.length, { first, half, most, longest: sorted.at(-1) });
	expect(most! / half!).toBeLessThan(12);
}, 100_000);

test('wherever one jumps to, the same cars, trams and buses are there as in the whole city', () => {
	const many: Record<string, number> = {};
	for (const [name, at] of [...Object.entries(AWAY), ['home again', HOME] as const]) {
		const [here, there] = [look(phone, at), look(computer, at)];
		many[name] = there.length;
		expect([name, here]).toEqual([name, there]);
	}
	console.log('drawn within 900 m', many);
	for (const [name, all] of Object.entries(many)) expect([name, all > 3]).toEqual([name, true]);
}, 100_000);

test('bicycles and scooters lean beside the cars there, all that a computer has and more', () => {
	// A computer has room for the first so many of the whole city.
	let many = 0;
	for (const [name, at] of [...Object.entries(AWAY), ['Glockenbach', [-430, 880]] as const]) {
		const here = new Set(look(phone, at, 150, true));
		const there = look(computer, at, 150, true);
		expect([name, there.filter((it) => !here.has(it))]).toEqual([name, []]);
		many += here.size;
	}
	expect(many).toBeGreaterThan(20);
}, 100_000);

test('a body that has been another car before does not mirror the houses that stood beside that one', () => {
	const { cards } = phone.drawn.fleet;
	const [x, z] = AWAY.Isartor!;
	look(phone, AWAY.Isartor!);
	const { ids } = phone.drawn;
	// Farther out nobody has looked for the houses yet, and a computer's cars know of none there.
	const far = phone.road.parked.flatMap((p, i) =>
		ids[i]! >= 0 && Math.hypot(p.x - x, p.z - z) > 100 ? [cards.at(ids[i]!) + 12] : []
	);
	const wrong = far.filter((at) => cards.data.subarray(at, at + 4).some((side) => side !== 0));
	expect([far.length > 300, wrong.length]).toEqual([true, 0]);
}, 100_000);

test('the pool never runs dry, wherever one is, and gives back what one leaves behind', () => {
	const { drawn, road } = phone;
	const { mesh } = drawn.fleet;
	const most = { bodies: 0, seen: 0 };
	const count = () => drawn.ids.reduce((n, id) => n + (id >= 0 ? 1 : 0), 0);
	const go = (at: At) => {
		for (let k = 0; k < 14; k++) phone.update(sees(at, kit.height, { time, dt: 0 }));
		expect([at, drawn.lost()]).toEqual([at, 0]);
		const seen = drawnBy(phone).length;
		[most.bodies, most.seen] = [Math.max(most.bodies, count()), Math.max(most.seen, seen)];
		return [count(), mesh.instanceCount];
	};
	// A body stays a little longer with a car that falls behind, so who comes home comes the same way.
	go(Object.values(AWAY).at(-1)!);
	const home = go(HOME);
	for (let round = 0; round < 3; round++) {
		for (let x = -1200; x <= 1200; x += 400) for (let z = -1200; z <= 1200; z += 400) go([x, z]);
		for (const at of Object.values(AWAY)) go(at);
		expect(go(HOME)).toEqual(home);
	}
	console.log('at most', most, 'of', road.parked.length, 'at home', home);
}, 100_000);
