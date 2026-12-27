// Everything fixed that one meets on foot: somebody is sent against two thousand things of every
// kind and from four sides, and has to be stopped, to slide along and to get away. And whoever
// reached a door, a stop, a stair, a gateway or a bench before the things had bodies still does.
import { expect, test } from 'bun:test';
import { bodiesOf } from '../engine/solid/register';
import { around, box, post } from '../engine/body';
import { riverOf } from '../engine/move/river';
import { Space } from '../engine/move/space';
import { LIST } from '../engine/rooms/list';
import { readStands } from '../engine/lines';
import { readWays, type UnderMeta } from '../engine/under/data';
import { Floors } from '../engine/under/floors';
import { ringOf } from '../engine/under/mouths';
import { bodiesOf as rimsOf, solidsOf } from '../engine/under/rims';
import { BENCHES } from '../engine/lake/place';
import { waysIn } from '../engine/yards/plan';
import { asset } from './read';
import { once } from './standing/town';
import { holds, meets, reached } from './solid/afoot';
import { cut } from '../engine/mould/cut';
import { around as near } from './solid/fixed';
import { depth } from './solid/shape';
import { baked, height, type Near, town, walls } from './solid/town';

const MANY = 2000;
const ground = { height, list: walls.list, baked };
const ways = once(() => readWays(asset<UnderMeta>('under') as Parameters<typeof readWays>[0]));
const rims = once(() => [
	...ways().plans.flatMap((p) => p.entrances.filter((e) => !e.indoors)),
	...ways().mouths.map((mouth) => ({ ...mouth, ring: ringOf(mouth) }))
]);
const all = once(() => bodiesOf(ground, true));
const spaceOf = (bodies: ReturnType<typeof bodiesOf>) => {
	const space = new Space(height, walls.list, baked, bodies);
	space.rooms.push(riverOf(height));
	return space;
};
/** The city with every body, and as it was before moulded things and the stairs' walls had any. */
const now = once(() => {
	const space = spaceOf(all());
	space.rooms.push(new Floors(ways()), {
		...{ floor: () => null, free: () => null },
		solids: once(() => solidsOf(rims()))
	});
	return space;
});
const before = once(() => {
	const space = spaceOf(bodiesOf(ground));
	space.rooms.push(Object.assign(new Floors(ways()), { solids: undefined }));
	return space;
});

/** The same numbers for the same seed. */
function dice(seed: number): () => number {
	let s = seed;
	return () => (s = (s * 48271) % 2147483647) / 2147483647;
}

test('a shape is cut into what stands in the way, and a step or a lintel is none of it', () => {
	const flat = () => 0;
	const slab = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => {
		const p = (i: number) => [i & 1 ? x1 : x0, i & 2 ? y1 : y0, i & 4 ? z1 : z0];
		const faces = [
			...[0, 1, 3, 0, 3, 2, 4, 6, 7, 4, 7, 5, 0, 4, 5, 0, 5, 1],
			...[2, 3, 7, 2, 7, 6, 0, 2, 6, 0, 6, 4, 1, 5, 7, 1, 7, 3]
		];
		return faces.flatMap(p);
	};
	const shape = {
		position: [
			...slab(0, 0.4, 0, 5, 0, 0.4),
			...slab(3, 5, 0, 0.35, 0, 2),
			...slab(0, 5, 2.4, 3, 0, 0.4)
		]
	};
	const bodies = cut(shape, 'gate', flat);
	const space = new Space(flat, [], undefined, bodies);
	expect(space.free(0.2, 0, 0.2, 0.3, 1.8)).toBe(false);
	expect(space.free(4, 0, 1, 0.3, 1.8)).toBe(true);
	expect(space.free(2, 0, 0.2, 0.3, 1.8)).toBe(true);
	expect(space.free(2, 1, 0.2, 0.3, 1.8)).toBe(false);
	// Nothing is wider than what was drawn.
	const wide = bodies.flatMap((b) => ('rings' in b ? b.rings.flat() : []));
	expect(Math.max(...wide.map(([x]) => x))).toBeLessThan(5.05);
	expect(Math.min(...wide.map(([x]) => x))).toBeGreaterThan(-0.05);
	const at = { ...post('post', 1, 0, 1, 0.1, 2), of: 'test' };
	expect(holds(at, 1.05, 1)).toBe(true);
	expect(holds({ ...box('box', [0, 0, 0], [1, 0.2, 1], 0.5), of: 'test' }, 0.8, 0.44)).toBe(true);
});

test('two thousand things of every kind stop whoever walks at them, and let go again', () => {
	const roll = dice(20261227);
	const kinds = new Map<string, Near[]>();
	const fixed = all().filter((b) => !/^house|^arch/.test(b.what));
	for (const body of [...fixed, ...rimsOf(rims()).map((b) => ({ ...b, of: 'stairs' }))]) {
		const kind = `${body.of}: ${body.what}`;
		const list = kinds.get(kind) ?? [];
		if (!list.length) kinds.set(kind, list);
		list.push({ body, ...around(body) });
	}
	// A thing of each kind in turn, so that a rare one is asked as often as a lamp.
	const list: Near[] = [];
	const names = [...kinds.keys()].sort();
	for (let i = 0; list.length < MANY; i++) {
		const own = kinds.get(names[i % names.length]!)!;
		list.push(own[Math.floor(roll() * own.length)]!);
	}
	const space = now();
	const met = { 'no room': 0, fine: 0, through: 0, stuck: 0 };
	const wrong: string[] = [];
	let shut = 0;
	for (const near of list) {
		space.season(near.body.seasons?.[0] ?? 'summer');
		let asked = 0;
		for (let side = 0; side < 4; side++)
			for (const slant of [0, 0.35]) {
				const way = (side * Math.PI) / 2 + 0.2;
				const how = meets(space, near, way, slant);
				met[how]++;
				if (how !== 'no room') asked++;
				if (how === 'through' || how === 'stuck')
					wrong.push(`${near.x.toFixed(1)},${near.z.toFixed(1)} ${near.body.what}: ${how}`);
			}
		if (!asked) shut++;
	}
	console.log(`${list.length} things of ${names.length} kinds:`, met, `${shut} no side is free of`);
	console.log(wrong.slice(0, 40).join('\n'));
	expect(met.fine).toBeGreaterThan(MANY * 2);
	expect(wrong).toEqual([]);
}, 200000);

test('a hedge ends at the wall it is drawn into', () => {
	const hedges = all().filter((b) => b.what === 'hedge' && b.of === 'trees');
	expect(hedges.length).toBeGreaterThan(1000);
	const inside = hedges.flatMap((body) => {
		const own = { body, ...around(body) };
		const houses = near(own.x, own.z, own.r).filter((b) => b.body.of === 'houses');
		return houses.flatMap((b) => {
			const much = depth(own, b);
			return much > 0.05 ? [`${own.x.toFixed(1)},${own.z.toFixed(1)}: ${much.toFixed(2)}`] : [];
		});
	});
	expect(inside).toEqual([]);
}, 100000);

test('nobody has lost the way to a door, a stop, a stair, a gateway or a bench', () => {
	const roll = dice(7);
	const some = <T>(list: readonly T[], n: number): T[] =>
		list.length <= n
			? [...list]
			: Array.from({ length: n }, () => list[Math.floor(roll() * list.length)]!);
	const things = town().things;
	type Goal = readonly [name: string, x: number, z: number];
	const goals: Goal[] = [
		...LIST.map(({ name, place: { door, heading }, doors: [main] }): Goal => {
			const a = (heading * Math.PI) / 180;
			const off = main!.porch + 0.6;
			return [`door of ${name}`, door[0] - Math.sin(a) * off, door[1] + Math.cos(a) * off];
		}),
		...readStands(baked.lines!).map((s): Goal => ['stop', s.x, s.z]),
		...rims().map((r): Goal => ['stair', r.top[0] - r.down[0] * 0.7, r.top[1] - r.down[1] * 0.7]),
		...some(waysIn(baked.buildings.arrays, height), 500).map(
			(w): Goal => ['gateway', w.from[0], w.from[1]]
		),
		...some(
			things.filter((t) => t.kind === 'bench'),
			400
		).map(({ x, z }): Goal => ['bench', x, z]),
		...BENCHES.map(({ x, z }): Goal => ['bench at the lake', x, z])
	];
	const [was, is] = [before(), now()];
	was.season('summer');
	is.season('summer');
	const open = goals.filter(([, x, z]) => reached(was, x, height(x, z), z));
	const lost = open.filter(([, x, z]) => !reached(is, x, height(x, z), z));
	console.log(`${goals.length} goals, ${open.length} of them within reach before`);
	expect(lost.map(([n, x, z]) => `${n} ${x.toFixed(1)},${z.toFixed(1)}`)).toEqual([]);
}, 200000);
