// Whoever walks or flies round a famous building of a phone's city is stopped by the same stone as in
// the whole city, goes through the same arches, and meets the map's outline again once the building's
// own shape has gone.
import { afterAll, expect, setDefaultTimeout, test } from 'bun:test';
import { PerspectiveCamera, WebGLRenderer } from 'three';
import { hungOver, type Outline, readOutlines } from '../city/outlines';
import { mouldsOf } from '../engine/landmarks/bodies';
import { MODELS } from '../engine/landmarks/models';
import { openingPassages, openPassages, WAYS } from '../engine/landmarks/passages';
import { bodiesByName, bodiesOf as outlinesOf, PATCHES } from '../engine/landmarks/replaced';
import { Moulds } from '../engine/mould';
import { newTouch } from '../engine/move/solids';
import { Space } from '../engine/move/space';
import { bodiesOf } from '../engine/solid/register';
import { paperCanvas, paperPage } from '../film/weight/paper';
import { asset } from './read';
import { type Town, townAt } from './stream-landmarks/town';

setDefaultTimeout(400_000);
const back = paperPage();
afterAll(back);
const renderer = new WebGLRenderer({ canvas: paperCanvas(402, 714) });

/** The houses and landmarks of the whole city, every one of these cut out of its own shape. */
function whole({ height }: Pick<Town, 'height'>): Space {
	const list = readOutlines(asset('buildings').arrays);
	openPassages(list);
	const all = bodiesOf({ height, list }).filter(({ of }) => of === 'houses' || of === 'landmarks');
	const space = new Space(height, list, undefined, all);
	const moulds = new Moulds(mouldsOf(MODELS, height), height);
	const camera = new PerspectiveCamera();
	for (const { at } of MODELS) {
		camera.position.set(at[0], 0, at[1]);
		moulds.near({ camera, above: 1.7, dt: 0 });
	}
	space.enter(moulds.indoors);
	return space;
}

/** Millimetres a body in a file may lie off (stone/data.ts), and a little for the reckoning. */
const OFF = 0.004;
const TALL = 1.75;
let seed = 5;
const dice = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

test('round every landmark a body fits where it fits in the whole city, on foot and in the air', async () => {
	const town = await townAt(renderer, { x: 0, z: 40 });
	const [mine, all] = [town.space, whole(town)];
	const [a, b] = [newTouch(), newTouch()];
	const wrong: string[] = [];
	const met = { free: 0, shut: 0, air: 0 };
	for (const { name, at, reach } of MODELS) {
		await town.rests(at[0], at[1]);
		for (let k = 0; k < 160; k++) {
			const [turn, far] = [dice() * Math.PI * 2, reach * Math.sqrt(dice()) + 1];
			const [x, z] = [at[0] + Math.cos(turn) * far, at[1] + Math.sin(turn) * far];
			const y = town.height(x, z);
			const fits = (r: number) => all.free(x, y, z, r, TALL);
			const free = mine.free(x, y, z, 0.3, TALL);
			if (free !== fits(0.3) && fits(0.3 - OFF) === fits(0.3 + OFF))
				wrong.push(`${name}: ${free ? 'open' : 'shut'} at ${x.toFixed(2)}, ${z.toFixed(2)}`);
			met[free ? 'free' : 'shut']++;
			const up = { x, y: y + 1 + dice() * 30, z };
			all.nearest(up, 0.5, a);
			mine.nearest(up, 0.5, b);
			if (Math.abs(a.depth - b.depth) > OFF)
				wrong.push(`${name}: ${b.depth.toFixed(3)} for ${a.depth.toFixed(3)} deep in the air`);
			if (b.depth > 0) met.air++;
		}
	}
	expect(wrong).toEqual([]);
	console.log(met);
	expect(Math.min(met.free, met.shut, met.air)).toBeGreaterThan(400);
	town.stream.dispose();
});

test('every arch is open for whoever walks through it, and shut above', async () => {
	const town = await townAt(renderer, { x: 0, z: 40 });
	const all = whole(town);
	const shut: string[] = [];
	let ways = 0;
	for (const [name, list] of Object.entries(WAYS))
		for (const [k, { from, to }] of list.entries()) {
			await town.rests(...from);
			ways++;
			for (let t = 0; t <= 1; t += 0.05) {
				const [x, z] = [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
				const ask = [x, town.height(x, z), z, 0.3, TALL] as const;
				if (town.space.free(...ask) !== all.free(...ask)) shut.push(`${name} ${k} at ${t}`);
			}
			const [x, z] = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
			const y = town.height(x, z);
			expect([name, k, town.space.free(x, y, z, 0.3, TALL)]).toEqual([name, k, true]);
		}
	expect(shut).toEqual([]);
	expect(ways).toBeGreaterThan(30);
	town.stream.dispose();
});

test('a landmark that is behind gives its bodies back, and its outline stands again', async () => {
	const town = await townAt(renderer, { x: 494, z: -1662 });
	const { space, landmarks, height, rests } = town;
	const names = () => landmarks.indoors.moulded!;
	const { ring } = outlinesOf('Siegestor', town.walls.list)[0]!;
	const inside = ring.map(([x, z]) => {
		const [mx, mz] = [494.2, -1662.4];
		return [x + (mx - x) * 0.04, z + (mz - z) * 0.04] as const;
	});
	const stops = () => inside.filter(([x, z]) => !space.free(x, height(x, z), z, 0.3, TALL)).length;
	await rests(494, -1640);
	expect(names()).toContain('Siegestor');
	const near = stops();
	// Behind the last row of its small parts, where the houses round it are still walls.
	await rests(494, -1400);
	expect(names()).not.toContain('Siegestor');
	// The house that is drawn then has no gate: it stands as in the map, before anybody opened a way.
	const list = readOutlines(asset('buildings').arrays);
	const plain = new Space(height, list, undefined, [
		...bodiesOf({ height, list }).filter(({ of }) => of === 'houses')
	]);
	const outline = inside.filter(([x, z]) => !plain.free(x, height(x, z), z, 0.3, TALL)).length;
	expect(stops()).toBe(outline);
	expect(outline).toBeGreaterThan(near);
	await rests(494, -1640);
	expect(stops()).toBe(near);
	town.stream.dispose();
});

test('the arches open in small steps, and one look at each house finds what many looks found', () => {
	const [all, own] = [0, 1].map(() => readOutlines(asset('buildings').arrays)) as [
		Outline[],
		Outline[]
	];
	const by = bodiesByName(all);
	for (const { name } of PATCHES)
		expect([name, by.get(name)!.map(({ i }) => i)]).toEqual([
			name,
			outlinesOf(name, all).map(({ i }) => i)
		]);
	openPassages(all);
	let steps = 0;
	for (const _ of openingPassages(own)) steps++;
	expect(steps).toBeGreaterThan(1000);
	expect(own).toEqual(all);
	expect(hungOver(own)).toEqual(hungOver(all));
});
