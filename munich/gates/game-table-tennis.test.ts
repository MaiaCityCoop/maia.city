// Table tennis by the Isar: Rundlauf with its rules, a duel, the same game out of the same hands, a
// whole evening of a simple robot, and a place one can walk to and nobody stands inside anything.
import { expect, test } from 'bun:test';
import { airFor } from '../engine/air';
import { bodiesOf } from '../engine/solid/register';
import { Space } from '../engine/move/space';
import { DAY, sunAt } from '../engine/sun';
import { around, isPost } from '../engine/body';
import { TABLE, TABLES, planeOf, played, PLACE, toBare } from '../games/table-tennis/place/plan';
import { NAME, Visit } from '../games/table-tennis/robot';
import { MOST, OPS, PIECES } from '../modules/door/contract';
import { game } from '../modules/hostile/bench';
import { GAMES } from '../modules/list';
import { opens } from '../modules/play';
import { blocked, groundOf, toCity } from '../modules/play/place';
import { asset, ground, outlines } from './read';

const { manifest } = game(NAME);
/** How far off a good hand is: a twentieth of a second and a few degrees. */
const GOOD = { late: 0.03, off: 0.06 };

/** Everybody on their feet stands on the ground, beside the tables and beside each other. */
function wrongPlaces(visit: Visit): string[] {
	const out: string[] = [];
	const all = [...visit.people.values()];
	all.forEach((a, i) => {
		const near = Math.abs(a.x - 4) < 0.75 && Math.abs(a.z - 3) < 1.6;
		// Whoever is out sits down on the bench, and a bench is there to be sat on.
		if (a.clip !== 'sit' && !near && blocked(manifest, a, 0.12)) out.push(`${a.clip} in something`);
		if (Math.abs(a.x) > 10.6 || Math.abs(a.z) > 11.6) out.push(`${a.clip} outside`);
		for (const b of all.slice(i + 1))
			if (Math.hypot(a.x - b.x, a.z - b.z) < 0.24) out.push(`${a.clip} in a ${b.clip}`);
	});
	return out;
}

test('six run round the table: two misses and out, the last two play to three', async () => {
	const visit = await Visit.open(3, GOOD);
	visit.takes();
	const wrong: string[] = [];
	for (let i = 0; i < 500 * 60 && !visit.gifts; i++) {
		visit.plays();
		if (i % 6 === 0) wrong.push(...wrongPlaces(visit));
	}
	expect([...new Set(wrong)]).toEqual([]);
	expect(visit.gifts).toBe(1);
	expect(visit.strokes).toBeGreaterThan(4);
	// Nobody goes out who has not missed once before.
	const missed = new Map<string, number>();
	const outs: string[] = [];
	for (const [, text] of visit.told) {
		const [, name, what] = /^(\w+) (misses|is out)/.exec(text) ?? [];
		if (name && what === 'misses') missed.set(name, (missed.get(name) ?? 0) + 1);
		if (name && what === 'is out') outs.push(name);
	}
	for (const name of outs) expect([name, missed.get(name)]).toEqual([name, 1]);
	for (const [name, times] of missed) expect([name, times]).toEqual([name, 1]);
	const last = visit.told.at(-1)![1];
	if (/won|wins/.test(last)) {
		expect(outs).toHaveLength(4);
		expect(Math.max(...visit.scores.at(-1)!)).toBe(3);
	} else expect(last).toMatch(/^You are out, number [3-6] of six$/);
	expect(visit.most.broken).toBe(0);
	expect(visit.porter.told).toEqual([]);
}, 120_000);

test('a match at the last table goes to five, and one can play again', async () => {
	const visit = await Visit.open(5, GOOD);
	visit.takes(true);
	for (let i = 0; i < 400 * 60 && !visit.gifts; i++) visit.plays();
	expect(visit.gifts).toBe(1);
	const [mine, hers] = visit.scores.at(-1)!;
	expect(Math.max(mine, hers)).toBe(5);
	expect(visit.told.at(-1)![1]).toMatch(mine > hers ? /^You have won$/ : /^Vroni wins/);
	// Not a word of the five who run round the other table all the while.
	const news = visit.told.filter(([, text]) => /Lena|Toni|Mira|Jakob|Samira/.test(text));
	expect(news).toEqual([]);
	// The points came one by one.
	let was = 0;
	for (const [a, b] of visit.scores) {
		expect([0, 1]).toContain(a + b - was);
		was = a + b;
	}
	expect(visit.bound).toBe(false);
	for (let i = 0; i < 60; i++) visit.next();
	expect(visit.offer).toMatch(/^(Play a match|Join them)/);
	visit.leaves();
	for (let i = 0; i < 600; i++) visit.next();
	expect(visit.most.broken).toBe(0);
}, 120_000);

test('hands like most people have win a match now and then, and very good ones mostly', async () => {
	const won = async (late: number, off: number, seeds: number[]) => {
		let sum = 0;
		for (const seed of seeds) {
			const visit = await Visit.open(seed, { late, off });
			visit.takes(true);
			for (let i = 0; i < 400 * 60 && !visit.gifts; i++) visit.plays();
			sum += Number(visit.told.some(([, text]) => text === 'You have won'));
		}
		return sum;
	};
	expect(await won(0.09, 0.14, [1, 2, 3, 4])).toBeWithin(1, 4);
}, 240_000);

test('whoever never strikes is out after two misses', async () => {
	const visit = await Visit.open(8, { late: 0, off: 0 });
	visit.takes();
	for (let i = 0; i < 200 * 60 && !visit.gifts; i++) visit.next();
	expect(visit.told.filter(([, t]) => t.startsWith('Missed'))).toHaveLength(1);
	expect(visit.told.at(-1)![1]).toMatch(/^You are out, number [56] of six$/);
}, 60_000);

test('the same hands play the same game twice, to the last bit', async () => {
	const run = async () => {
		const visit = await Visit.open(21, GOOD);
		visit.takes();
		for (let i = 0; i < 1500; i++) visit.plays();
		const all = new Bun.CryptoHasher('sha256');
		for (const out of visit.out)
			all.update(new Uint8Array(out.buffer, out.byteOffset, out.byteLength));
		return all.digest('hex');
	};
	expect(await run()).toBe(await run());
}, 60_000);

test('friends play on their own, and asking little', async () => {
	const visit = await Visit.open(11);
	const wrong: string[] = [];
	for (let i = 0; i < 90 * 60; i++) {
		visit.next();
		if (i % 6 === 0) wrong.push(...wrongPlaces(visit));
	}
	expect([...new Set(wrong)]).toEqual([]);
	// Nobody who only walks past reads a word of it.
	expect(visit.told).toEqual([]);
	// The clue: a ball is heard twice in three seconds and more.
	const clicks = [...visit.sounds.values()].reduce((a, b) => a + b, 0);
	expect(clicks).toBeGreaterThan(90);
	expect(visit.most.broken).toBe(0);
	expect(visit.most.requests).toBeLessThan(MOST.requests / 4);
	expect(visit.most.numbers).toBeLessThan(MOST.answer / 4);
}, 60_000);

test('the ball obeys: it falls, slows down in the air and never comes back higher', async () => {
	const visit = await Visit.open(2, GOOD);
	visit.takes();
	let [free, falls, high] = [0, 0, 0];
	for (let i = 0; i < 40 * 60; i++) {
		const was = { ...visit.balls.get(7)! };
		visit.plays();
		const b = visit.balls.get(7)!;
		const [ax, ay] = [(b.vx - was.vx) * 60, (b.vy - was.vy) * 60];
		high = Math.max(high, b.y);
		// Not while it rolls on the ground, which rises to the east.
		if (b.y < 0.25 || b.x === was.x || Math.abs(b.vx) < 1 || Math.abs(ax) > 14 || Math.abs(ay) > 25)
			continue;
		free++;
		if (ay < -3) falls++;
	}
	expect(free).toBeGreaterThan(400);
	expect(falls / free).toBeGreaterThan(0.97);
	expect(high).toBeLessThan(4.5);
}, 60_000);

const height = ground();
test('the tables of the city are the tables of the game', async () => {
	const start = await groundOf(manifest, 7, height);
	const visit = await Visit.open(7, {}, start);
	const plane = planeOf(height);
	for (let i = 0; i < 20 * 60; i++) visit.next();
	for (const p of visit.people.values()) {
		const c = toCity(PLACE, p.x, p.z);
		const real = height(c.x, c.z) - height(...PLACE.at);
		expect(Math.abs(p.y - real)).toBeLessThan(0.06);
		expect(Math.abs(p.y - plane(p.x, p.z))).toBeLessThan(0.01);
	}
	const stands = manifest.stands!.filter(({ what }) => what === 'table');
	expect(stands.map(({ at }) => at[1])).toEqual([...TABLES]);
	for (const { size } of stands) expect(size[0]).toBe(TABLE.long);
}, 60_000);

test('whoever is next keeps their eyes on the table, even on the run', async () => {
	const visit = await Visit.open(7, GOOD);
	visit.takes();
	let most = 0;
	for (let i = 0; i < 4000; i++) {
		visit.next();
		const { me, balls, offer } = visit;
		if (offer !== 'Strike' || (balls.get(7)?.x ?? 0) * me.x <= 0) continue;
		most = Math.max(most, Math.abs(Math.sin(me.yaw) + Math.sign(me.x)));
	}
	expect(most).toBeLessThan(0.1);
});

test('the ball is as large as the rules say, 40 millimetres', async () => {
	const visit = await Visit.open(1);
	const out = visit.out[0]!;
	const sizes: number[][] = [];
	for (let at = 0; at < out.length; at += 2 + out[at + 1]!)
		if (out[at] === OPS.shape && out[at + 4] === PIECES.indexOf('ball'))
			sizes.push([...out.subarray(at + 8, at + 11)]);
	expect(sizes).toEqual([[0.04, 0.04, 0.04]]);
});

test('rain, snow and night leave nobody there but a forgotten ball', () => {
	const air = (season: 'summer' | 'winter', weather: 'clear' | 'rain' | 'snow', hour: number) =>
		airFor(season, weather, hour, sunAt(DAY[season], hour));
	expect(opens(manifest, air('summer', 'clear', 18))).toBe(true);
	expect(opens(manifest, air('summer', 'rain', 18))).toBe(false);
	expect(opens(manifest, air('winter', 'snow', 13))).toBe(false);
	expect(opens(manifest, air('summer', 'clear', 23.5))).toBe(false);
});

test('one gets there on foot from the street, and nothing grows where shoes have been', () => {
	const { list } = outlines();
	const baked = { props: asset('props'), streets: asset('streets') } as never;
	const [cx, cz] = PLACE.at;
	const all = bodiesOf({ height, list, baked }).filter((b) => {
		const { x, z, r } = isPost(b) ? b : around(b);
		return Math.hypot(x - cx, z - cz) < 130 + r;
	});
	expect(GAMES.some(({ name }) => name === NAME)).toBe(true);
	expect(all.filter(({ what }) => what === 'table').length).toBeGreaterThanOrEqual(5);
	const space = new Space(height, [], undefined, all);
	const free = (x: number, z: number) => space.free(x, height(x, z), z, 0.26, 1.8);
	const join = toCity(PLACE, ...manifest.join!.at);
	expect(free(join.x, join.z)).toBe(true);
	// From Claude-Lorrain-Straße in the south along anything one can walk on.
	const CELL = 0.5;
	const key = (i: number, k: number) => `${i},${k}`;
	const first = [Math.round(join.x / CELL), Math.round(join.z / CELL)] as const;
	const seen = new Set([key(...first)]);
	let [edge, arrived] = [[first] as (readonly [number, number])[], false];
	while (edge.length && !arrived) {
		const next: (readonly [number, number])[] = [];
		for (const [i, k] of edge)
			for (const [a, b] of [
				[1, 0],
				[-1, 0],
				[0, 1],
				[0, -1]
			] as const) {
				const [u, v] = [i + a, k + b];
				const [x, z] = [u * CELL, v * CELL];
				if (seen.has(key(u, v)) || Math.hypot(x - cx, z - cz) > 120) continue;
				seen.add(key(u, v));
				if (Math.abs(height(x, z) - height(i * CELL, k * CELL)) > 0.35 || !free(x, z)) continue;
				if (Math.hypot(x + 533, z - 2033) < 3) arrived = true;
				next.push([u, v]);
			}
		edge = next;
	}
	expect(arrived).toBe(true);
	for (const z of TABLES) {
		const c = toCity(PLACE, 2.2, z);
		expect(played(c.x, c.z)).toBe(true);
	}
	expect(played(-436.7, 1959.8)).toBe(false);
	expect(toBare(12, 0)).toBeGreaterThan(5);
}, 60_000);
