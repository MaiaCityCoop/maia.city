// A phone is given the city around the place its page opens at. Whatever is left out has to be left
// out whole: no hole where a plain house made room, no wall that nobody sees, and a computer still
// gets all of Munich.
import { expect, test } from 'bun:test';
import { LOD, type Mesh, MeshBasicMaterial, type Object3D } from 'three';
import { clearedBeds } from '../city/clear';
import { heightField, type HeightMeta } from '../city/height';
import { readOutlines } from '../city/outlines';
import { load } from '../city/pack';
import { meshes } from '../engine/ground/mesh';
import { type Person, someone } from '../engine/people/crowd';
import { outIn, THIRD } from '../engine/people/few';
import { forget, landOf, makeRoom, plainHouses, readMap } from '../engine/opening';
import { type Kit, PARTS } from '../engine/parts';
import { readPlots } from '../engine/plants/beds';
import { EVERY, leftOut, needed, reachOf, split, staying } from '../engine/pocket';
import { flat, tooFar } from '../engine/small';
import { bodiesOf, type PartName } from '../engine/solid/register';
import { STADIUM } from '../engine/stadium';
import { readFields, type WaterMeta } from '../engine/water/file';
import { cutWater } from '../engine/water/near';
import { Sheet } from '../engine/water/sheet';
import { onDisk } from '../film/weight/count';

const MIDDLE = { x: 0, z: 40 };
const names = (list: readonly { name: string }[]) => list.map(({ name }) => name);
const NONE: ReadonlySet<PartName> = new Set();

test('a computer gets every part there is, in the same order', () => {
	expect(needed(PARTS, MIDDLE)).toEqual(PARTS);
	expect(split(PARTS, MIDDLE).left.size).toBe(0);
	expect(leftOut(MIDDLE)).toEqual([]);
});

test('a phone gets what can be walked to from where it opens', () => {
	const middle = names(needed(PARTS, MIDDLE, 'pocket'));
	expect(middle).toContain('faces of the houses');
	expect(middle).toContain('people');
	expect(middle).toContain('riverside');
	for (const name of ['Stadium on Grünwalder Straße', 'Theresienwiese', 'Hackerbrücke'])
		expect(middle).not.toContain(name);
	// What is spread over the whole city and weighs most is on no phone, wherever it opens.
	for (const eye of [MIDDLE, { x: STADIUM[0], z: STADIUM[1] }])
		for (const name of ['games', 'gateways and yards'])
			expect(names(needed(PARTS, eye, 'pocket'))).not.toContain(name);
	const south = names(needed(PARTS, { x: STADIUM[0], z: STADIUM[1] }, 'pocket'));
	expect(south).toContain('Stadium on Grünwalder Straße');
	expect(south).not.toContain('Eisbach wave');
	expect(south).not.toContain('Isar walk, north');
});

test('a phone never carries the lake and the walk by the river at once, but the nearer of the two', () => {
	const [lake, walk] = ['lake and Seehaus', 'Isar walk, north'];
	const at = (x: number, z: number) => names(needed(EVERY, { x, z }, 'pocket'));
	for (let x = 600; x <= 2600; x += 100)
		for (let z = -2560; z <= 0; z += 100) {
			const here = at(x, z);
			expect([x, z, here.includes(lake!) && here.includes(walk!)]).toEqual([x, z, false]);
			expect(here.includes('people on the Isar walk, north')).toBe(here.includes(walk!));
		}
	// In the middle of the English Garden, and on the lake itself.
	expect([at(1149, -1388).includes(lake!), at(1149, -1388).includes(walk!)]).toEqual([false, true]);
	expect([at(1537, -2448).includes(lake!), at(1537, -2448).includes(walk!)]).toEqual([true, false]);
	// Whoever goes to the one that is missing gets it there.
	for (const { name, at: spot } of leftOut({ x: 1149, z: -1388 }, 'pocket'))
		expect([name, at(...spot).includes(name)]).toEqual([name, true]);
});

test('every place that is left out says where it is, farther away than its own reach', () => {
	const out = leftOut(MIDDLE, 'pocket');
	expect(names(out)).toContain('Stadium on Grünwalder Straße');
	for (const { name, at } of out)
		expect(Math.hypot(at[0] - MIDDLE.x, at[1] - MIDDLE.z)).toBeGreaterThanOrEqual(reachOf(name));
	for (const { name, at } of out) {
		const there = names(needed(EVERY, { x: at[0], z: at[1] }, 'pocket'));
		expect([name, there.includes(name)]).toEqual([name, true]);
	}
});

test('the smallest city is still land, houses, sky and trees, wherever it opens', () => {
	for (const eye of [MIDDLE, { x: STADIUM[0], z: STADIUM[1] }]) {
		const all = names(needed(PARTS, eye, 'bare'));
		for (const name of ['sky', 'faces of the houses', 'trees']) expect(all).toContain(name);
		for (const name of ['people', 'traffic', 'stops', 'games']) expect(all).not.toContain(name);
	}
});

test('plain houses stand wherever nothing else is built in their place', async () => {
	const files = onDisk();
	const baked = await readMap(files);
	const { meta, arrays } = await load<HeightMeta>(files.terrain);
	const height = landOf(heightField(meta, arrays.cm as Int16Array), false);
	const trees = () => baked.props.arrays.trees!.length;
	const before = trees();
	const props = baked.props.arrays;
	const drawn = (left: ReadonlySet<PartName>) =>
		(
			plainHouses(
				{ baked, height, left } as Kit,
				readOutlines(baked.buildings.arrays),
				false
			) as unknown as {
				houses: unknown[];
			}
		).houses.length;
	const { left } = split(PARTS, MIDDLE, 'pocket');
	const outlines = readOutlines(baked.buildings.arrays);
	expect(staying(outlines, NONE).size).toBe(0);
	const back = staying(outlines, left);
	expect(back.size).toBeGreaterThan(5);
	expect(drawn(left)).toBeGreaterThan(drawn(NONE));
	makeRoom(baked, false, NONE);
	const whole = trees();
	expect(whole).toBeLessThan(before);
	baked.props.arrays = props;
	makeRoom(baked, false, left);
	expect(trees()).toBeGreaterThan(whole);
	// Nobody bumps into what is not there.
	const ground = { height, list: outlines, baked };
	const of = new Set(bodiesOf(ground, false, left).map((body) => body.of));
	for (const name of left) expect(of.has(name)).toBe(false);
	expect(of.has('houses')).toBe(true);
}, 120_000);

test('the river near the eye is the same river, and the rest of it is gone', async () => {
	const fresh = () => load<WaterMeta>(onDisk().water!);
	const [whole, near] = [await fresh(), await fresh()];
	// At the Reichenbachbrücke, where the walk in the south begins as well.
	const eye = { x: 40, z: 1090 };
	cutWater(near, eye, 1300);
	const [before, after] = [whole.arrays.tiles!.length, near.arrays.tiles!.length];
	expect(after).toBeLessThan(before * 0.7);
	for (const field of Object.values(readFields(near.arrays)))
		expect(field.every(Number.isFinite)).toBe(true);
	const [a, b] = [whole, near].map(({ meta, arrays }) => new Sheet(meta, arrays, () => 0));
	let wet = 0;
	for (let x = -400; x <= 600; x += 7)
		for (let z = 700; z <= 1500; z += 7) {
			const [one, other] = [a!, b!].map((sheet) => (sheet.read(x, z) ? { ...sheet.here } : null));
			if (one) wet++;
			expect(other).toEqual(one!);
		}
	expect(wet).toBeGreaterThan(500);
}, 60_000);

test('kerbs lie only where one can walk to, and nowhere is a hole in the ground', async () => {
	const { arrays } = await load(onDisk().ground);
	const stone = new MeshBasicMaterial();
	const small = { rung: 'pocket', ...MIDDLE } as const;
	const [whole, near] = [undefined, flat(small)].map((far) => meshes(arrays, () => 0, stone, far));
	const kerbed = (ground: Object3D) => ground.children.filter((o) => o instanceof LOD);
	expect(kerbed(near!).length).toBeGreaterThan(4);
	expect(kerbed(near!).length).toBeLessThan(kerbed(whole!).length * 0.7);
	for (const { position } of kerbed(near!)) expect(flat(small)(position.x, position.z)).toBe(false);
	// Every block is still there, and where it is flat it is what a computer shows from afar.
	expect(near!.children.map(({ position }) => position)).toEqual(
		whole!.children.map(({ position }) => position)
	);
	const corners = (o: Object3D) => (o as Mesh).geometry.getAttribute('position').count;
	for (const [i, block] of near!.children.entries()) {
		const own = whole!.children[i]!;
		if (own instanceof LOD && !(block instanceof LOD))
			expect(corners(block)).toBe(corners(own.levels[1]!.object));
	}
}, 120_000);

test('a small city has the people a weak card draws, wherever they are, and a computer all', () => {
	const box = { minX: 900, maxX: 1400, minZ: 0, maxZ: 80 };
	const people = [
		someone(1, { x: 20, z: 60, rank: 0.1 }),
		someone(2, { x: 20, z: 60, rank: THIRD }),
		// One goes to them without the page opening anew, so they are at home from the beginning.
		someone(3, { x: 1500, z: 60, rank: 0.1 }),
		someone(4, { rank: 0.1, loop: box as Person['loop'] }),
		someone(5, { rank: 0.1, loop: { ...box, minX: 1200 } as Person['loop'] })
	];
	expect(outIn(people)).toEqual(people);
	expect(outIn(people, { rung: 'pocket', ...MIDDLE }).map(({ seed }) => seed)).toEqual([
		1, 3, 4, 5
	]);
});

test('a small city keeps the beds and hedges that grow in it, whole and unchanged, and no others', async () => {
	const { arrays } = await load(onDisk().props);
	const gone = tooFar({ rung: 'pocket', ...MIDDLE });
	const all = readPlots(arrays);
	const few = readPlots(clearedBeds(arrays, gone));
	expect(few).toEqual(all.filter(({ rings }) => !gone(...rings[0]![0]!)));
	expect(few.length).toBeGreaterThan(50);
	expect(few.length).toBeLessThan(all.length / 2);
	expect(readPlots(clearedBeds(arrays, () => false))).toEqual(all);
});

test('once a small city stands the roofs of the map are let go, and a computer keeps them', async () => {
	const { arrays } = await load(onDisk().buildings);
	const roofs = (small?: object) => {
		const kit = { baked: { buildings: { arrays: { ...arrays } }, ground: { arrays: {} } }, small };
		forget(kit as unknown as Kit);
		return Object.keys(kit.baked.buildings.arrays);
	};
	const all = Object.keys(arrays);
	expect(roofs()).toEqual(all);
	expect(roofs({ rung: 'pocket', ...MIDDLE })).toEqual(all.filter((key) => !/^roof/.test(key)));
	expect(all.filter((key) => /^roof/.test(key))).toHaveLength(4);
});
