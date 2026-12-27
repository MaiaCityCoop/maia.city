// Every fixed thing of the whole city against every other and against the ways of whoever moves.
// The bodies come from the one register (engine/solid/register.ts), so a new asset is in here from
// its first day. The limits are the counts of the day they were written down: they may only go
// down, and the goal of every one of them is zero. The lists: gates/solid/lists.ts.
import { expect, test } from 'bun:test';
import { PARTS } from '../engine/parts';
import { type Entry, REGISTER } from '../engine/solid/register';
import { around, box, post } from '../engine/body';
import { crossing, inGateways, onFoot, onLanes } from './solid/fixed';
import { GAMES } from '../modules/list';
import { birds, boats } from './solid/lake';
import { hold } from './solid/lists';
import { depth, meet, type Turned } from './solid/shape';
import { bodies, height, space } from './solid/town';

/** Parts that show something which stands there and has no body yet. The goal is that none does. */
const OWING = 13;

test('every part of the city names its bodies, or says who does or why it has none', () => {
	const entries = Object.entries(REGISTER) as [string, Entry][];
	const names = new Set(entries.map(([name]) => name));
	expect(PARTS.map((p) => p.name).filter((name) => !names.has(name))).toEqual([]);
	const silent = entries.filter(([, e]) => !e.solids && !e.rule && !e.none && !e.owes);
	expect(silent.map(([name]) => name)).toEqual([]);
	const owing = entries.filter(([, e]) => e.owes).map(([name, e]) => `${name}: ${e.owes}`);
	console.log([`${owing.length} parts owe bodies, the goal is none:`, ...owing].join('\n   '));
	expect(owing.length).toBeLessThanOrEqual(OWING);
	// Whoever says it has bodies has some, in a city that is really there.
	const count = (of: string) => bodies().filter((b) => b.body.of === of).length;
	const empty = entries.filter(([name, e]) => e.solids && !count(name)).map(([name]) => name);
	// While nobody has brought a game there is none that stands anywhere.
	expect(empty).toEqual(GAMES.length ? [] : ['games']);
});

test('the measure finds what stands in each other, and nothing where all is well', () => {
	const near = (body: ReturnType<typeof post>) => ({
		body: { ...body, of: 'test' },
		...around(body)
	});
	const [bench, lamp] = [box('bench', [0, 0, 0], [0.9, 0.3, 0.9]), post('lamp', 0.8, 0, 0, 0.1, 5)];
	expect(depth(near(bench), near(lamp))).toBeCloseTo(0.2, 2);
	expect(depth(near(bench), near(post('lamp', 1.2, 0, 0, 0.1, 5)))).toBe(0);
	expect(depth(near(bench), near(post('lamp', 0.8, 9, 0, 0.1, 5)))).toBe(0);
	expect(depth(near(bench), near(box('bench', [0.5, 0, 0.1], [0.9, 0.3, 0.9])))).toBeGreaterThan(
		0.1
	);
	const car: Turned = { x: 0, z: 0, fx: 1, fz: 0, half: 2, wide: 0.9, low: 0, high: 1.5 };
	expect(meet(car, { ...car, x: 3.5 })).toBeCloseTo(0.5, 5);
	expect(meet(car, { ...car, x: 4.1 })).toBe(0);
	expect(meet(car, { ...car, z: 1.9 })).toBe(0);
});

test('a body stops the walker who asks: nobody walks through a lamp, a bench or a trunk', () => {
	const town = space();
	for (const what of ['lamp', 'bench', 'trunk', 'bicycle', 'railing', 'table']) {
		const some = bodies().filter((b) => b.body.what === what);
		expect(some.length, what).toBeGreaterThan(5);
		const through = some.filter(({ x, z }) => town.free(x, height(x, z), z, 0.25, 1.7));
		// A room or a deck may overrule one, never most of them.
		expect(through.length / some.length, what).toBeLessThan(0.1);
	}
});

test('no fixed thing stands in another', () => {
	const { houses, others } = crossing(0.05);
	const counted = `Counted on all ${bodies().length} bodies of the register, whole city, all year.`;
	hold(
		['houses in houses', houses, `${counted} Deeper than 25 cm.`],
		['fixed in fixed', others, `${counted} Of different assets, deeper than 5 cm.`]
	);
}, 110000);

test('nothing fixed stands where somebody drives', () => {
	const { cars, bikes, trams, buses } = onLanes();
	const counted = 'Each body once, whole city, deeper than 5 cm';
	hold(
		['fixed in lanes', cars, `${counted}, in 1.9 m of every lane and turn of cars.`],
		['fixed in cycle lanes', bikes, `${counted}, in 0.7 m of every lane of bicycles alone.`],
		['fixed in tracks', trams, `${counted}, in 2.3 m of every way of the trams.`],
		['fixed in bus ways', buses, `${counted}, in 2.55 m of all bus ways but in the tunnel.`]
	);
}, 110000);

test('nothing fixed stands in a gateway or where people walk', () => {
	const { faults, ways } = inGateways();
	const foot = onFoot();
	const km = (foot.metres / 1000).toFixed(0);
	hold(
		['fixed in gateways', faults, `The middle 60 cm of all ${ways} gateways into the yards.`],
		['fixed in the way of people', foot.faults, `40 cm of all ${km} km people walk in the centre.`]
	);
}, 110000);

test('boats and birds of the lake keep clear of the bank, of what stands there and of each other', () => {
	const { faults, out, seconds } = boats();
	const own = birds();
	hold(
		['boats', faults, `${out} boats out and all at rest, ${seconds} s, every second.`],
		['birds', own.faults, `${own.count} birds of the lake, 480 s, every second, no swallows.`]
	);
}, 110000);
